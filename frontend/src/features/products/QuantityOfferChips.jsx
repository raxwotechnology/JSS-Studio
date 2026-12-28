import { quantityOffers } from './quantityPricing';

// Tappable quantity prices for the POS, e.g. "2 pc · Rs 500"
export default function QuantityOfferChips({ tiers, unit = '', available = Infinity, activeQty, onSelect, className = '' }) {
    const offers = quantityOffers(tiers);
    if (offers.length === 0) return null;
    return (
        <div className={`flex flex-wrap gap-1.5 ${className}`}>
            {offers.map(({ quantity, total }) => (
                <button
                    key={quantity}
                    type="button"
                    disabled={quantity > available}
                    onClick={() => onSelect(quantity)}
                    title={quantity > available ? 'Not enough stock' : `Sell ${quantity} ${unit} for Rs ${total}`}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold tabular-nums whitespace-nowrap transition disabled:opacity-40 disabled:cursor-not-allowed ${
                        activeQty === quantity
                            ? 'bg-primary-600 border-primary-600 text-white'
                            : 'bg-primary-50 border-primary-100 text-primary-700 hover:border-primary-500'
                    }`}
                >
                    {quantity} {unit} · Rs {total.toLocaleString('en-LK', { maximumFractionDigits: 2 })}
                </button>
            ))}
        </div>
    );
}
