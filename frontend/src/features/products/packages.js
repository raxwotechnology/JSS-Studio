// A package is a product with productNature 'combo'. It has no stock of its own:
// how many can be sold depends on the stock of the products inside it.
export const isPackage = (product) => product?.productNature === 'combo';

const idOf = (part) => part.productId?._id || part.productId;

/** Products (and how many of each) that leave stock when ONE of this product is sold. */
export const stockParts = (product) =>
    isPackage(product)
        ? (product.comboItems || []).map((part) => ({ productId: idOf(part), quantity: part.quantity || 1 }))
        : [{ productId: product._id, quantity: 1 }];

/**
 * How many can still be sold.
 * getAvailable(productId) gives free stock; otherLines are the other cart lines,
 * which may use the same products.
 */
export const sellableQty = (parts, getAvailable, otherLines = []) => {
    if (parts.length === 0) return 0;
    const used = {};
    otherLines.forEach((line) => line.parts.forEach((part) => {
        used[part.productId] = (used[part.productId] || 0) + part.quantity * line.qty;
    }));
    return Math.min(...parts.map(({ productId, quantity }) => {
        const free = Math.max(0, getAvailable(productId) - (used[productId] || 0));
        return parts.length === 1 && quantity === 1 ? free : Math.floor(free / quantity + 1e-6);
    }));
};

/** Same list for a catalog package (comboItems) and a sold line (packageItems). */
export const packageParts = (source) =>
    source?.packageItems?.length
        ? source.packageItems.map((p) => ({ name: p.productName, quantity: p.quantity }))
        : (source?.comboItems || []).map((p) => ({ name: p.productId?.name || 'Removed product', quantity: p.quantity }));

/** What the products would cost if bought one by one. */
export const separatePrice = (product) =>
    (product.comboItems || []).reduce((sum, p) => sum + (p.productId?.basePrice || 0) * p.quantity, 0);
