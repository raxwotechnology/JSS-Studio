// Quantity prices ("2 pc for Rs 500", "5 kg for Rs 900") are stored in the product's existing `tierPricing`,
// where `price` is per unit. 6 decimals keep totals exact (e.g. 3 for 1000).
const AUTO_NAME = /^[\d.]+ .+ for Rs [\d.]+$/;

let nextKey = 0;
export const newQuantityRow = (quantity = 2, total = '') => ({ key: `q${++nextKey}`, quantity, total });

export const tiersToRows = (tiers) =>
    tiers?.length
        ? tiers.map((t) => ({
              ...newQuantityRow(t.minQuantity ?? '', +((t.price || 0) * (t.minQuantity || 0)).toFixed(2)),
              tierName: t.tierName,
              maxQuantity: t.maxQuantity,
          }))
        : [newQuantityRow()]; // start with one empty row, ready to type in

const isBlank = (row) => row.total === '' || row.total == null;

export const validateQuantityRows = (rows, { wholeOnly, unit }) => {
    const errors = {};
    const seen = new Set();
    rows.forEach((row) => {
        if (isBlank(row)) return; // rows without a price are not saved
        const qty = Number(row.quantity);
        if (!(qty > 0)) errors[row.key] = 'Enter a quantity above 0';
        else if (wholeOnly && !Number.isInteger(qty)) errors[row.key] = 'Enter a whole number';
        else if (seen.has(qty)) errors[row.key] = `${qty} ${unit} is already added`;
        else if (!(Number(row.total) > 0)) errors[row.key] = 'Enter a price above 0';
        seen.add(qty);
    });
    return errors;
};

export const rowsToTiers = (rows, unit) =>
    rows
        .filter((row) => !isBlank(row))
        .map((row) => {
            const qty = Number(row.quantity);
            const total = Number(row.total);
            const keepName = row.tierName && !AUTO_NAME.test(row.tierName);
            return {
                tierName: keepName ? row.tierName : `${qty} ${unit} for Rs ${total}`,
                minQuantity: qty,
                ...(row.maxQuantity ? { maxQuantity: row.maxQuantity } : {}),
                price: +(total / qty).toFixed(6),
            };
        })
        .sort((a, b) => a.minQuantity - b.minQuantity);

// Offers to show in the POS, smallest quantity first
export const quantityOffers = (tiers = []) =>
    tiers
        .filter((t) => t.minQuantity > 0 && t.price > 0)
        .map((t) => ({ quantity: t.minQuantity, total: +(t.price * t.minQuantity).toFixed(2) }))
        .sort((a, b) => a.quantity - b.quantity);
