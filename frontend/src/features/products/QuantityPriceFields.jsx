import { Layers, Minus, Plus, Trash2 } from 'lucide-react';
import { newQuantityRow } from './quantityPricing';

const money = (n) => n.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function QuantityPriceFields({ rows, onChange, errors = {}, sellPrice = 0, unit, wholeOnly = false }) {
    const update = (key, patch) => onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

    return (
        <div className="md:col-span-2 rounded-xl border border-primary-100 bg-primary-50/50 p-4 space-y-3">
            <div>
                <p className="flex items-center gap-1.5 text-sm font-semibold text-gray-800">
                    <Layers size={15} className="text-primary-600" /> Quantity Prices
                    <span className="font-normal text-gray-500">(optional)</span>
                </p>
                <p className="text-xs text-gray-500 mt-0.5">
                    Type the quantity and its total price, e.g. 2 {unit} for Rs 500.
                </p>
            </div>

            {rows.map((row) => {
                const qty = Number(row.quantity) || 0;
                const total = Number(row.total) || 0;
                const saving = sellPrice * qty - total;
                const error = errors[row.key];
                return (
                    <div key={row.key} className="rounded-lg border border-gray-200 bg-white p-3">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                            <div className="flex items-center rounded-lg border border-gray-300 overflow-hidden">
                                <button
                                    type="button"
                                    aria-label="Decrease quantity"
                                    disabled={qty <= 1}
                                    onClick={() => update(row.key, { quantity: +(qty - 1).toFixed(3) })}
                                    className="p-2.5 text-gray-600 hover:bg-gray-100 disabled:opacity-40"
                                >
                                    <Minus size={14} />
                                </button>
                                <input
                                    type="number"
                                    min="0"
                                    step={wholeOnly ? 1 : 'any'}
                                    aria-label="Quantity"
                                    value={row.quantity}
                                    onChange={(e) => update(row.key, { quantity: e.target.value })}
                                    className="w-16 py-2 text-center text-sm font-semibold focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                                />
                                <button
                                    type="button"
                                    aria-label="Increase quantity"
                                    onClick={() => update(row.key, { quantity: +(qty + 1).toFixed(3) })}
                                    className="p-2.5 text-gray-600 hover:bg-gray-100"
                                >
                                    <Plus size={14} />
                                </button>
                            </div>
                            <span className="text-sm text-gray-600">{unit} for</span>
                            <div className="flex flex-1 min-w-[140px] items-center rounded-lg border border-gray-300 focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-200">
                                <span className="pl-3 text-sm text-gray-500">Rs</span>
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    aria-label={`Total price for ${qty} ${unit}`}
                                    placeholder="500.00"
                                    value={row.total}
                                    onChange={(e) => update(row.key, { total: e.target.value })}
                                    className="w-full bg-transparent px-2 py-2 text-sm font-semibold focus:outline-none"
                                />
                            </div>
                            <button
                                type="button"
                                aria-label="Remove quantity price"
                                onClick={() => onChange(rows.filter((r) => r.key !== row.key))}
                                className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"
                            >
                                <Trash2 size={16} />
                            </button>
                        </div>
                        {error ? (
                            <p className="mt-2 text-xs text-red-600">{error}</p>
                        ) : (
                            qty > 0 && total > 0 && (
                                <p className="mt-2 text-xs text-gray-500">
                                    Rs {money(total / qty)} per {unit}
                                    {sellPrice > 0 && saving > 0 && (
                                        <span className="text-green-700 font-medium"> · Customer saves Rs {money(saving)}</span>
                                    )}
                                    {sellPrice > 0 && saving < 0 && (
                                        <span className="text-amber-700 font-medium"> · Higher than the normal sell price</span>
                                    )}
                                </p>
                            )
                        )}
                    </div>
                );
            })}

            <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                    type="button"
                    onClick={() => onChange([...rows, newQuantityRow(Math.floor(Math.max(1, ...rows.map((r) => Number(r.quantity) || 0))) + 1)])}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-dashed border-primary-500 text-xs font-medium text-primary-700 hover:bg-white transition"
                >
                    <Plus size={13} /> Add another quantity
                </button>
                <p className="text-xs text-gray-500">In the POS, the per-{unit} price applies from that quantity upwards.</p>
            </div>
        </div>
    );
}
