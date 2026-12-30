import Product from '../models/Product.js';
import SalesOrder from '../models/SalesOrder.js';
import Invoice from '../models/Invoice.js';
import { increaseStock } from './stockService.js';

/**
 * A package is a product with productNature 'combo'. It has no stock of its own:
 * selling one takes the products inside it out of stock.
 */
export const isPackage = (product) => product?.productNature === 'combo';

const round = (n) => +n.toFixed(3);

const fail = (message, status = 400) => {
    const err = new Error(message);
    err.statusCode = status;
    return err;
};

/** Check the chosen products and work out what the package costs. */
export const preparePackage = async (comboItems = []) => {
    const quantities = new Map();
    for (const { productId, quantity } of comboItems) {
        const id = String(productId);
        quantities.set(id, round((quantities.get(id) || 0) + Number(quantity)));
    }
    if (quantities.size === 0) throw fail('Add at least one product to the package');

    const products = await Product.find({ _id: { $in: [...quantities.keys()] } });
    if (products.length !== quantities.size) throw fail('A product in this package no longer exists');
    const nested = products.find(isPackage);
    if (nested) throw fail(`"${nested.name}" is a package. A package can only hold single products`);

    const cost = products.reduce(
        (sum, p) => sum + (p.costs?.standardCost || p.purchasePrice || 0) * quantities.get(p._id.toString()),
        0
    );
    return {
        comboItems: [...quantities].map(([productId, quantity]) => ({ productId, quantity })),
        cost: +cost.toFixed(2),
    };
};

/** Map of package id -> list of what is inside, for the packages among these products. */
export const packageContents = async (products, session = null) => {
    const packages = products.filter(isPackage);
    if (packages.length === 0) return new Map();

    const ids = packages.flatMap((p) => p.comboItems.map((c) => c.productId));
    const parts = await Product.find({ _id: { $in: ids } }).session(session);
    const byId = new Map(parts.map((p) => [p._id.toString(), p]));

    return new Map(
        packages.map((pkg) => {
            if (!pkg.comboItems.length) throw fail(`Package "${pkg.name}" has no products in it`);
            return [
                pkg._id.toString(),
                pkg.comboItems.map((c) => {
                    const part = byId.get(String(c.productId));
                    if (!part) throw fail(`A product inside package "${pkg.name}" no longer exists`);
                    return {
                        productId: part._id,
                        productCode: part.productCode,
                        productName: part.name,
                        unitOfMeasure: part.unitOfMeasure,
                        quantity: c.quantity,
                    };
                }),
            ];
        })
    );
};

/** The products that really leave or enter stock for one document line. */
export const stockLines = (item, quantity) =>
    item.packageItems?.length
        ? item.packageItems.map((part) => ({
            productId: part.productId,
            productName: `${part.productName}" in package "${item.productName}`,
            quantity: round(part.quantity * quantity),
        }))
        : [{ productId: item.productId, productName: item.productName, quantity }];

/**
 * Put a returned line back into stock. For a package this uses what was inside
 * when it was sold, or what is inside today when there is no bill.
 */
export const restockReturnedItem = async ({ item, product, salesOrderId, session, ...movement }) => {
    if (!isPackage(product)) {
        return increaseStock({
            ...movement,
            productId: item.productId,
            quantity: item.quantityReturned,
            costPerUnit: product?.costs?.averageCost || product?.costs?.lastPurchaseCost || item.unitPrice,
            session,
        });
    }

    const productId = String(item.productId);
    const soldIn = async (Model, id) => {
        if (!id) return undefined;
        const doc = await Model.findById(id).session(session || null);
        const line = doc?.items.find((i) => String(i.productId) === productId && i.packageItems?.length);
        return line?.packageItems;
    };
    const packageItems =
        (await soldIn(Invoice, item.invoiceId))
        || (await soldIn(SalesOrder, salesOrderId || item.salesOrderId))
        || (await packageContents([product], session || null)).get(productId);

    let result;
    for (const line of stockLines({ productName: item.productName, packageItems }, item.quantityReturned)) {
        const part = await Product.findById(line.productId).session(session || null);
        result = await increaseStock({
            ...movement,
            productId: line.productId,
            quantity: line.quantity,
            costPerUnit: part?.costs?.averageCost || part?.costs?.lastPurchaseCost || part?.costs?.standardCost || 0,
            session,
        });
    }
    return result;
};
