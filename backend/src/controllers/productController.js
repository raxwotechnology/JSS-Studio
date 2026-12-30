import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import Product from '../models/Product.js';
import Category from '../models/Category.js';
import Brand from '../models/Brand.js';
import Supplier from '../models/Supplier.js';
import { isPackage, preparePackage } from '../services/packageService.js';

const escapeRegex = (s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const generateCategoryCode = async (name) => {
    const base = String(name || 'CAT')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 6) || 'CAT';
    for (let i = 0; i < 10; i += 1) {
        const suffix = i === 0 ? '' : `${Math.floor(10 + Math.random() * 89)}`;
        const candidate = `${base}${suffix}`.slice(0, 12);
        const exists = await Category.findOne({ code: candidate }).setOptions({ includeDeleted: true });
        if (!exists) return candidate;
    }
    return `CAT${Date.now().toString().slice(-6)}`;
};

const packagesCategoryId = async (userId) => {
    const found = await Category.findOne({ name: { $regex: '^packages$', $options: 'i' } });
    if (found) return found._id;
    const created = await Category.create({
        name: 'Packages',
        code: await generateCategoryCode('Packages'),
        createdBy: userId,
    });
    return created._id;
};

// Fields every package must have, whatever the browser sends
const packageFields = async (res, body, currentCosts = {}) => {
    try {
        const { comboItems, cost } = await preparePackage(body.comboItems);
        return {
            comboItems,
            productNature: 'combo',
            type: 'bundle',
            canBePurchased: false,
            canBeManufactured: false,
            purchasePrice: cost,
            costs: { ...currentCosts, standardCost: cost },
        };
    } catch (err) {
        res.status(err.statusCode || 500);
        throw err;
    }
};

export const createProduct = asyncHandler(async (req, res) => {
    const payload = { ...req.body, createdBy: req.user._id };
    const creatingPackage = isPackage(payload);
    if (creatingPackage) {
        Object.assign(payload, await packageFields(res, payload));
        payload.unitOfMeasure ||= 'pkg';
        payload.tax ||= { taxable: false, taxRate: 0 };
        payload.categoryId ||= await packagesCategoryId(req.user._id);
    } else {
        delete payload.comboItems;
    }
    if (!payload.brandId) delete payload.brandId;
    if (!payload.supplierId) delete payload.supplierId;

    const product = await Product.create(payload);

    // Automatically create a StockItem entry for the default warehouse (or first warehouse)
    // so it shows up in the Stock Overview even with 0 stock.
    try {
        const Warehouse = mongoose.model('Warehouse');
        const StockItem = mongoose.model('StockItem');
        const defaultWh = await Warehouse.findOne({ isDefault: true }) || await Warehouse.findOne();
        
        // A package has no stock of its own
        if (defaultWh && !creatingPackage) {
            await StockItem.create({
                productId: product._id,
                warehouseId: defaultWh._id,
                productCode: product.productCode,
                productName: product.name,
                unitOfMeasure: product.unitOfMeasure,
                quantities: { onHand: 0, reserved: 0 },
                totalValue: 0
            });
        }
    } catch (err) {
        console.error('Initial stock record creation failed:', err);
    }

    const populated = await Product.findById(product._id)
        .populate('categoryId', 'name code')
        .populate('brandId', 'name')
        .populate('supplierId', 'displayName companyName');

    res.status(201).json({ success: true, data: populated });
});

export const getProducts = asyncHandler(async (req, res) => {
    const {
        search,
        categoryId,
        brandId,
        supplierId,
        status,
        type,
        minPrice,
        maxPrice,
        page = 1,
        limit = 20,
        sortBy = 'createdAt',
        sortOrder = 'desc',
    } = req.query;

    const filter = {};

    if (search) {
        filter.$or = [
            { name: { $regex: search, $options: 'i' } },
            { shortName: { $regex: search, $options: 'i' } },
            { productCode: { $regex: search, $options: 'i' } },
            { sku: { $regex: search, $options: 'i' } },
            { barcode: { $regex: search, $options: 'i' } },
        ];
    }

    if (categoryId) filter.categoryId = categoryId;
    if (brandId) filter.brandId = brandId;
    if (supplierId) filter.supplierId = supplierId;
    if (status) filter.status = status;
    if (type) filter.type = type;

    if (minPrice || maxPrice) {
        filter.basePrice = {};
        if (minPrice) filter.basePrice.$gte = Number(minPrice);
        if (maxPrice) filter.basePrice.$lte = Number(maxPrice);
    }

    const skip = (Number(page) - 1) * Number(limit);
    const sortObj = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

    const [products, total] = await Promise.all([
        Product.find(filter)
            .populate('categoryId', 'name code')
            .populate('brandId', 'name')
            .populate('supplierId', 'displayName companyName')
            .populate('comboItems.productId', 'name productCode unitOfMeasure basePrice')
            .sort(sortObj)
            .skip(skip)
            .limit(Number(limit)),
        Product.countDocuments(filter),
    ]);

    res.json({
        success: true,
        count: products.length,
        total,
        page: Number(page),
        totalPages: Math.ceil(total / Number(limit)),
        data: products,
    });
});

export const getProductById = asyncHandler(async (req, res) => {
    const product = await Product.findById(req.params.id)
        .populate('categoryId', 'name code')
        .populate('brandId', 'name')
        .populate('supplierId', 'displayName companyName')
        .populate('comboItems.productId', 'name productCode unitOfMeasure basePrice')
        .populate('createdBy', 'firstName lastName')
        .populate('updatedBy', 'firstName lastName');

    if (!product) {
        res.status(404);
        throw new Error('Product not found');
    }
    res.json({ success: true, data: product });
});

export const updateProduct = asyncHandler(async (req, res) => {
    const product = await Product.findById(req.params.id);

    if (!product) {
        res.status(404);
        throw new Error('Product not found');
    }

    // Update fields
    const payload = { ...req.body };
    if (payload.brandId === '') payload.brandId = null;
    if (payload.supplierId === '') payload.supplierId = null;

    // A package stays a package and a single product stays single
    if (isPackage(product)) {
        const comboItems = payload.comboItems
            || product.comboItems.map(({ productId, quantity }) => ({ productId, quantity }));
        const costs = product.costs?.toObject?.() || product.costs;
        Object.assign(payload, await packageFields(res, { comboItems }, costs));
    } else {
        delete payload.comboItems;
        if (isPackage(payload)) delete payload.productNature;
    }
    Object.assign(product, payload);
    product.updatedBy = req.user._id;

    await product.save();

    const populated = await Product.findById(product._id)
        .populate('categoryId', 'name code')
        .populate('brandId', 'name')
        .populate('supplierId', 'displayName companyName');

    // Sync denormalized fields in StockItems
    try {
        const StockItem = mongoose.model('StockItem');
        await StockItem.updateMany(
            { productId: populated._id },
            { 
                productName: populated.name,
                productCode: populated.productCode,
                unitOfMeasure: populated.unitOfMeasure
            }
        );
    } catch (err) {
        console.error('StockItem sync failed:', err);
    }

    res.json({ success: true, data: populated });
});

export const deleteProduct = asyncHandler(async (req, res) => {
    const product = await Product.findById(req.params.id);
    if (!product) {
        res.status(404);
        throw new Error('Product not found');
    }
    const usedIn = await Product.findOne({ productNature: 'combo', 'comboItems.productId': product._id });
    if (usedIn) {
        res.status(400);
        throw new Error(`"${product.name}" is inside the package "${usedIn.name}". Remove it from the package first`);
    }
    product.deletedAt = new Date();
    product.status = 'inactive';
    await product.save();
    res.json({ success: true, message: 'Product deleted' });
});

export const bulkImportProducts = asyncHandler(async (req, res) => {
    const rows = Array.isArray(req.body?.products) ? req.body.products : [];
    if (rows.length === 0) {
        res.status(400);
        throw new Error('No product rows provided for import');
    }
    if (rows.length > 1000) {
        res.status(400);
        throw new Error('Maximum 1000 products can be imported at a time');
    }

    const Warehouse = mongoose.model('Warehouse');
    const StockItem = mongoose.model('StockItem');
    const defaultWh = (await Warehouse.findOne({ isDefault: true })) || (await Warehouse.findOne());

    // Preload lookup caches (case-insensitive)
    const [existingCats, existingBrands, existingSuppliers] = await Promise.all([
        Category.find({}),
        Brand.find({}),
        Supplier.find({}),
    ]);

    const catCache = new Map(existingCats.map((c) => [c.name.trim().toLowerCase(), c]));
    const brandCache = new Map(existingBrands.map((b) => [b.name.trim().toLowerCase(), b]));
    const supplierCache = new Map();
    existingSuppliers.forEach((s) => {
        if (s.displayName) supplierCache.set(s.displayName.trim().toLowerCase(), s);
        if (s.companyName) supplierCache.set(s.companyName.trim().toLowerCase(), s);
    });

    const allowedStatuses = new Set(['active', 'inactive', 'draft', 'discontinued']);
    const createdProducts = [];
    const errors = [];

    for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i] || {};
        const rowNum = row.rowNumber || i + 1;
        const name = String(row.name || '').trim();
        const categoryName = String(row.categoryName || '').trim();
        const brandName = String(row.brandName || '').trim();
        const supplierName = String(row.supplierName || '').trim();
        const unitOfMeasure = String(row.unitOfMeasure || '').trim() || 'pcs';
        const sku = String(row.sku || '').trim();
        const barcode = String(row.barcode || '').trim();
        const rawStatus = String(row.status || 'active').trim().toLowerCase();
        const status = allowedStatuses.has(rawStatus) ? rawStatus : 'active';
        const purchasePrice = Number(row.purchasePrice) || 0;
        const basePrice = Number(row.basePrice);
        const callPrice = row.callPrice !== '' && row.callPrice !== null && row.callPrice !== undefined
            ? Number(row.callPrice)
            : 0;

        if (!name) {
            errors.push({ row: rowNum, name: '(empty)', message: 'Product name is required' });
            continue;
        }
        if (!categoryName && !row.categoryId) {
            errors.push({ row: rowNum, name, message: 'Category is required' });
            continue;
        }
        if (Number.isNaN(basePrice) || basePrice < 0) {
            errors.push({ row: rowNum, name, message: 'Valid Sell Price (>= 0) is required' });
            continue;
        }

        try {
            // Resolve or auto-create Category
            let categoryId = row.categoryId || null;
            if (!categoryId && categoryName) {
                const cKey = categoryName.toLowerCase();
                let cat = catCache.get(cKey);
                if (!cat) {
                    cat = await Category.findOne({ name: new RegExp(`^${escapeRegex(categoryName)}$`, 'i') });
                    if (!cat) {
                        const code = await generateCategoryCode(categoryName);
                        cat = await Category.create({
                            name: categoryName,
                            code,
                            type: 'product',
                            isActive: true,
                            createdBy: req.user._id,
                        });
                    }
                    catCache.set(cKey, cat);
                }
                categoryId = cat._id;
            }

            // Resolve or auto-create Brand
            let brandId = row.brandId || undefined;
            if (!brandId && brandName) {
                const bKey = brandName.toLowerCase();
                let brand = brandCache.get(bKey);
                if (!brand) {
                    brand = await Brand.findOne({ name: new RegExp(`^${escapeRegex(brandName)}$`, 'i') });
                    if (!brand) {
                        brand = await Brand.create({
                            name: brandName,
                            isActive: true,
                            createdBy: req.user._id,
                        });
                    }
                    brandCache.set(bKey, brand);
                }
                brandId = brand._id;
            }

            // Resolve Supplier (optional; don't auto-create supplier without contact info)
            let supplierId = row.supplierId || undefined;
            if (!supplierId && supplierName) {
                const sup = supplierCache.get(supplierName.toLowerCase());
                if (sup) supplierId = sup._id;
            }

            const payload = {
                name,
                categoryId,
                ...(brandId ? { brandId } : {}),
                ...(supplierId ? { supplierId } : {}),
                ...(sku ? { sku } : {}),
                ...(barcode ? { barcode } : {}),
                unitOfMeasure,
                type: 'trading',
                productType: 'finished_good',
                productNature: 'single',
                canBeSold: true,
                canBePurchased: true,
                canBeManufactured: false,
                purchasePrice: Math.max(0, purchasePrice),
                basePrice: Math.max(0, basePrice),
                ...(callPrice > 0 ? { callPrice } : {}),
                costs: {
                    standardCost: Math.max(0, purchasePrice),
                    averageCost: 0,
                    lastPurchaseCost: 0,
                },
                tax: { taxable: false, taxRate: 0 },
                status,
                createdBy: req.user._id,
            };

            const product = await Product.create(payload);

            if (defaultWh) {
                try {
                    await StockItem.create({
                        productId: product._id,
                        warehouseId: defaultWh._id,
                        productCode: product.productCode,
                        productName: product.name,
                        unitOfMeasure: product.unitOfMeasure,
                        quantities: { onHand: 0, reserved: 0 },
                        totalValue: 0,
                    });
                } catch (err) {
                    console.error('Initial stock record creation failed during import:', err);
                }
            }

            const populated = await Product.findById(product._id)
                .populate('categoryId', 'name code')
                .populate('brandId', 'name')
                .populate('supplierId', 'displayName companyName');

            createdProducts.push(populated);
        } catch (err) {
            const msg = err.code === 11000
                ? 'Duplicate SKU or Barcode already exists'
                : err.message || 'Failed to import row';
            errors.push({ row: rowNum, name, message: msg });
        }
    }

    res.status(201).json({
        success: true,
        importedCount: createdProducts.length,
        failedCount: errors.length,
        importedIds: createdProducts.map((p) => p._id),
        data: createdProducts,
        errors,
    });
});

export const bulkUpdateProducts = asyncHandler(async (req, res) => {
    const updates = Array.isArray(req.body?.updates) ? req.body.updates : [];
    if (updates.length === 0) {
        res.status(400);
        throw new Error('No products provided for bulk update');
    }

    const StockItem = mongoose.model('StockItem');
    const updatedProducts = [];
    const errors = [];

    for (const item of updates) {
        const id = item._id || item.id;
        if (!id || !mongoose.Types.ObjectId.isValid(id)) {
            errors.push({ id, name: item.name || '', message: 'Invalid product ID' });
            continue;
        }

        try {
            const product = await Product.findById(id);
            if (!product) {
                errors.push({ id, name: item.name || '', message: 'Product not found' });
                continue;
            }

            if (item.name !== undefined && String(item.name).trim()) {
                product.name = String(item.name).trim();
            }
            if (item.categoryId) product.categoryId = item.categoryId;
            if (item.brandId !== undefined) product.brandId = item.brandId || null;
            if (item.supplierId !== undefined) product.supplierId = item.supplierId || null;
            if (item.unitOfMeasure !== undefined && String(item.unitOfMeasure).trim()) {
                product.unitOfMeasure = String(item.unitOfMeasure).trim();
            }
            if (item.sku !== undefined) {
                product.sku = String(item.sku || '').trim() || undefined;
            }
            if (item.barcode !== undefined) {
                product.barcode = String(item.barcode || '').trim() || undefined;
            }
            if (item.purchasePrice !== undefined && !isPackage(product)) {
                const pp = Math.max(0, Number(item.purchasePrice) || 0);
                product.purchasePrice = pp;
                product.costs = { ...(product.costs?.toObject?.() || product.costs || {}), standardCost: pp };
            }
            if (item.basePrice !== undefined) {
                product.basePrice = Math.max(0, Number(item.basePrice) || 0);
            }
            if (item.callPrice !== undefined) {
                const cp = Number(item.callPrice) || 0;
                product.callPrice = cp > 0 ? cp : 0;
            }
            if (item.status && ['active', 'inactive', 'draft', 'discontinued'].includes(item.status)) {
                product.status = item.status;
            }

            product.updatedBy = req.user._id;
            await product.save();

            await StockItem.updateMany(
                { productId: product._id },
                {
                    productName: product.name,
                    productCode: product.productCode,
                    unitOfMeasure: product.unitOfMeasure,
                }
            );

            const populated = await Product.findById(product._id)
                .populate('categoryId', 'name code')
                .populate('brandId', 'name')
                .populate('supplierId', 'displayName companyName');

            updatedProducts.push(populated);
        } catch (err) {
            const msg = err.code === 11000
                ? 'Duplicate SKU or Barcode already exists'
                : err.message || 'Failed to update product';
            errors.push({ id, name: item.name || '', message: msg });
        }
    }

    res.json({
        success: true,
        updatedCount: updatedProducts.length,
        failedCount: errors.length,
        data: updatedProducts,
        errors,
    });
});