import { useState } from 'react';
import { useProducts, useUpdateProduct } from '../features/products/useProducts';
import { Search, Plus, Trash2, Save, Calculator, X } from 'lucide-react';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';

export default function WholesalePricesPage() {
    const [search, setSearch] = useState('');
    const { data: productsData, isLoading } = useProducts({ search });
    const products = productsData?.data || [];
    const updateProduct = useUpdateProduct();

    const [editingId, setEditingId] = useState(null);
    const [tempTiers, setTempTiers] = useState([]);

    const handleStartEdit = (product) => {
        setEditingId(product._id);
        setTempTiers((product.tierPricing || []).map((t) => ({ ...t })));
    };

    const handleAddTier = () => {
        setTempTiers([...tempTiers, { tierName: '', minQuantity: 1, maxQuantity: '', price: 0 }]);
    };

    const handleRemoveTier = (index) => {
        setTempTiers(tempTiers.filter((_, i) => i !== index));
    };

    const handleTierChange = (index, field, value) => {
        const newTiers = [...tempTiers];
        newTiers[index] = { ...newTiers[index], [field]: value };
        setTempTiers(newTiers);
    };

    const handleSave = async (product) => {
        try {
            await updateProduct.mutateAsync({
                id: product._id,
                data: {
                    tierPricing: tempTiers.map((t) => ({
                        ...t,
                        minQuantity: Number(t.minQuantity) || 1,
                        maxQuantity: t.maxQuantity === '' || t.maxQuantity == null ? null : Number(t.maxQuantity),
                        price: Number(t.price) || 0,
                    })),
                },
            });
            setEditingId(null);
        } catch {
            // Error handled by hook
        }
    };

    return (
        <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900">Wholesale Price Management</h1>
                    <p className="text-sm text-slate-600 mt-0.5">
                        Manage tiered wholesale pricing tables for all products in one place.
                    </p>
                </div>
            </div>

            <Card className="p-3.5">
                <div className="flex items-center gap-2.5">
                    <div className="relative flex-1">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4" />
                        <input
                            type="text"
                            placeholder="Search products by name or code..."
                            className="w-full pl-10 pr-4 py-2.5 border border-slate-300 rounded-lg text-sm font-medium text-slate-900 placeholder:text-slate-500 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 outline-none transition"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>
                    {search && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setSearch('')}
                            className="h-[42px] shrink-0"
                        >
                            <X size={14} className="mr-1" /> Clear
                        </Button>
                    )}
                </div>
            </Card>

            <div className="grid gap-4">
                {isLoading ? (
                    <div className="text-center py-12">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 mx-auto" />
                    </div>
                ) : products.length === 0 ? (
                    <Card className="p-10 text-center text-sm font-medium text-slate-600">
                        No products found matching your search.
                    </Card>
                ) : (
                    products.map((product) => (
                        <Card key={product._id} className="overflow-hidden border border-slate-200">
                            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap justify-between items-center gap-3">
                                <div>
                                    <h3 className="text-base font-bold text-slate-900">{product.name}</h3>
                                    <div className="flex flex-wrap items-center gap-2 mt-1">
                                        <span className="text-xs font-mono font-semibold text-slate-700 bg-white border border-slate-200 px-2 py-0.5 rounded">
                                            {product.productCode}
                                        </span>
                                        <span className="text-xs font-semibold text-slate-700">
                                            Buying Price:{' '}
                                            <span className="font-bold text-slate-900">
                                                LKR {(product.costs?.standardCost || 0).toLocaleString('en-LK')}
                                            </span>
                                        </span>
                                    </div>
                                </div>
                                {editingId === product._id ? (
                                    <div className="flex gap-2">
                                        <Button variant="outline" size="sm" onClick={() => setEditingId(null)}>
                                            Cancel
                                        </Button>
                                        <Button
                                            variant="primary"
                                            size="sm"
                                            onClick={() => handleSave(product)}
                                            loading={updateProduct.isPending}
                                        >
                                            <Save className="w-4 h-4 mr-1.5" /> Save Prices
                                        </Button>
                                    </div>
                                ) : (
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        onClick={() => handleStartEdit(product)}
                                        className="border-slate-300 text-slate-800 font-semibold hover:bg-slate-100"
                                    >
                                        <Calculator className="w-4 h-4 mr-1.5 text-slate-700" /> Manage Prices
                                    </Button>
                                )}
                            </div>

                            <div className="p-5">
                                {editingId === product._id ? (
                                    <div className="space-y-4">
                                        <div className="overflow-x-auto">
                                            <table className="min-w-full divide-y divide-slate-200">
                                                <thead>
                                                    <tr className="text-left text-xs font-bold text-slate-700 uppercase tracking-wide bg-slate-50">
                                                        <th className="px-3 py-2.5">Tier Name</th>
                                                        <th className="px-3 py-2.5">Min Qty</th>
                                                        <th className="px-3 py-2.5">Max Qty</th>
                                                        <th className="px-3 py-2.5">Price (LKR)</th>
                                                        <th className="px-3 py-2.5">Profit %</th>
                                                        <th className="px-3 py-2.5 text-right">Action</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-200">
                                                    {tempTiers.map((tier, idx) => {
                                                        const buyingPrice = product.costs?.standardCost || 0;
                                                        const profit =
                                                            buyingPrice > 0
                                                                ? (((Number(tier.price) || 0) - buyingPrice) / buyingPrice) * 100
                                                                : 0;

                                                        return (
                                                            <tr key={idx}>
                                                                <td className="px-2 py-2.5">
                                                                    <input
                                                                        className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-300 outline-none"
                                                                        placeholder="e.g. Wholesale 10+"
                                                                        value={tier.tierName}
                                                                        onChange={(e) => handleTierChange(idx, 'tierName', e.target.value)}
                                                                    />
                                                                </td>
                                                                <td className="px-2 py-2.5">
                                                                    <input
                                                                        type="number"
                                                                        className="w-24 px-2.5 py-1.5 border border-slate-300 rounded-md text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-300 outline-none"
                                                                        value={tier.minQuantity}
                                                                        onChange={(e) => handleTierChange(idx, 'minQuantity', e.target.value)}
                                                                    />
                                                                </td>
                                                                <td className="px-2 py-2.5">
                                                                    <input
                                                                        type="number"
                                                                        className="w-24 px-2.5 py-1.5 border border-slate-300 rounded-md text-sm font-semibold text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-300 outline-none"
                                                                        value={tier.maxQuantity ?? ''}
                                                                        placeholder="No limit"
                                                                        onChange={(e) => handleTierChange(idx, 'maxQuantity', e.target.value)}
                                                                    />
                                                                </td>
                                                                <td className="px-2 py-2.5">
                                                                    <input
                                                                        type="number"
                                                                        className="w-36 px-2.5 py-1.5 border border-slate-300 rounded-md text-sm font-bold text-indigo-800 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-300 outline-none"
                                                                        value={tier.price}
                                                                        onChange={(e) => handleTierChange(idx, 'price', e.target.value)}
                                                                    />
                                                                </td>
                                                                <td className="px-3 py-2.5">
                                                                    <span
                                                                        className={`text-sm font-bold ${
                                                                            profit > 0
                                                                                ? 'text-emerald-700'
                                                                                : profit < 0
                                                                                ? 'text-red-700'
                                                                                : 'text-slate-700'
                                                                        }`}
                                                                    >
                                                                        {profit.toFixed(2)}%
                                                                    </span>
                                                                </td>
                                                                <td className="px-2 py-2.5 text-right">
                                                                    <button
                                                                        onClick={() => handleRemoveTier(idx)}
                                                                        className="p-1.5 text-red-600 hover:bg-red-50 rounded-md"
                                                                        title="Remove Tier"
                                                                    >
                                                                        <Trash2 className="w-4 h-4" />
                                                                    </button>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={handleAddTier}
                                            className="w-full border-slate-300 text-slate-800 font-semibold"
                                        >
                                            <Plus className="w-4 h-4 mr-1.5" /> Add New Price Tier
                                        </Button>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                                        {/* Default Price */}
                                        <div className="p-3.5 bg-indigo-50 text-indigo-700 rounded-lg border border-indigo-200 min-w-0">
                                            <p className="text-xs font-medium">Retail / Base</p>
                                            <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">
                                                LKR {(product.basePrice || 0).toLocaleString('en-LK')}
                                            </p>
                                            <p className="text-xs opacity-75 mt-0.5">Standard unit price</p>
                                        </div>

                                        {/* Existing Tiers Summary */}
                                        {product.tierPricing?.map((tier, idx) => (
                                            <div key={idx} className="p-3.5 bg-slate-50 text-slate-700 rounded-lg border border-slate-200 min-w-0">
                                                <p className="text-xs font-medium">
                                                    {tier.tierName || `Qty ${tier.minQuantity}+`}
                                                </p>
                                                <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">
                                                    LKR {(tier.price || 0).toLocaleString('en-LK')}
                                                </p>
                                                <p className="text-xs opacity-75 mt-0.5">
                                                    Min: {tier.minQuantity}
                                                    {tier.maxQuantity ? ` – ${tier.maxQuantity}` : '+'} units
                                                </p>
                                            </div>
                                        ))}

                                        {(!product.tierPricing || product.tierPricing.length === 0) && (
                                            <div className="sm:col-span-1 lg:col-span-3 flex items-center px-4 py-3 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-sm font-medium text-slate-600">
                                                No additional wholesale tiers defined. Click &ldquo;Manage Prices&rdquo; to add tiers.
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </Card>
                    ))
                )}
            </div>
        </div>
    );
}
