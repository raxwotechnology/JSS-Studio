import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Gift, Minus, Plus, Save, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';

import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import SearchableSelect from '../../components/ui/SearchableSelect';
import { productsApi } from './productsApi';
import { useCreateProduct, useUpdateProduct } from './useProducts';
import { isPackage } from './packages';

const fmt = (n) => `LKR ${(Number(n) || 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function PackageFormModal({ isOpen, onClose, onSaved, product, initialIds = [], readOnly = false }) {
    const { data, isLoading, isError } = useQuery({
        queryKey: ['products', 'package-form'],
        queryFn: () => productsApi.list({ limit: 5000, sortBy: 'name', sortOrder: 'asc' }),
        enabled: isOpen,
    });

    const title = readOnly ? 'Package Details' : product ? `Edit Package — ${product.productCode}` : 'Create Package';
    return (
        <Modal isOpen={isOpen} onClose={onClose} title={title} size="lg">
            {isLoading || isError ? (
                <p className="p-10 text-center text-sm text-gray-500">
                    {isError ? 'Could not load products. Close this and try again.' : 'Loading products...'}
                </p>
            ) : (
                <PackageForm
                    key={product?._id || initialIds.join()}
                    products={(data?.data || []).filter((p) => !isPackage(p))}
                    product={product}
                    initialIds={initialIds}
                    readOnly={readOnly}
                    onClose={onClose}
                    onSaved={onSaved}
                />
            )}
        </Modal>
    );
}

function PackageForm({ products, product, initialIds, readOnly, onClose, onSaved }) {
    const createProduct = useCreateProduct();
    const updateProduct = useUpdateProduct();
    const byId = useMemo(() => new Map(products.map((p) => [p._id, p])), [products]);

    const [name, setName] = useState(product?.name || '');
    const [status, setStatus] = useState(product?.status === 'active' || !product ? 'active' : 'inactive');
    // Empty until typed: the price then follows the total of the products
    const [price, setPrice] = useState(product ? String(product.basePrice) : '');
    const [items, setItems] = useState(() =>
        product
            ? product.comboItems
                .map((c) => ({ productId: c.productId?._id || c.productId, quantity: String(c.quantity) }))
                .filter((c) => byId.has(c.productId))
            : initialIds.filter((id) => byId.has(id)).map((productId) => ({ productId, quantity: '1' }))
    );

    const separate = items.reduce((s, i) => s + (byId.get(i.productId).basePrice || 0) * (+i.quantity || 0), 0);
    const cost = items.reduce((s, i) => {
        const p = byId.get(i.productId);
        return s + (p.costs?.standardCost || p.purchasePrice || 0) * (+i.quantity || 0);
    }, 0);
    const sellPrice = price === '' ? separate : +price || 0;
    const saving = separate - sellPrice;

    const options = products
        .filter((p) => p.status === 'active' && !items.some((i) => i.productId === p._id))
        .map((p) => ({ value: p._id, label: `${p.name} · ${p.productCode} · ${fmt(p.basePrice)}` }));

    const setQuantity = (id, quantity) =>
        setItems((prev) => prev.map((i) => (i.productId === id ? { ...i, quantity } : i)));

    const isSaving = createProduct.isPending || updateProduct.isPending;

    const submit = async (e) => {
        e.preventDefault();
        if (!name.trim()) return toast.error('Enter a package name');
        if (items.length === 0) return toast.error('Add at least one product to the package');
        const bad = items.find((i) => !(+i.quantity > 0));
        if (bad) return toast.error(`Enter a quantity for ${byId.get(bad.productId).name}`);
        if (!(sellPrice > 0)) return toast.error('Enter the package price');

        const payload = {
            name: name.trim(),
            productNature: 'combo',
            basePrice: +sellPrice.toFixed(2),
            status,
            comboItems: items.map((i) => ({ productId: i.productId, quantity: +i.quantity })),
        };
        try {
            if (product) await updateProduct.mutateAsync({ id: product._id, data: payload });
            else await createProduct.mutateAsync(payload);
            onSaved?.();
            onClose();
        } catch {
            // The hook already showed the error
        }
    };

    return (
        <form onSubmit={submit} noValidate>
            <fieldset disabled={readOnly || isSaving} className="p-6 space-y-5">
                <Input
                    label="Package Name"
                    required
                    autoFocus={!readOnly}
                    placeholder="e.g. Wedding Gold Package"
                    maxLength={200}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                />

                <div>
                    <p className="text-sm font-medium text-gray-700 mb-1.5">Products in this package ({items.length})</p>
                    {items.length === 0 ? (
                        <div className="border border-dashed rounded-lg p-6 text-center text-sm text-gray-500">
                            <Gift size={24} className="mx-auto mb-2 text-gray-300" />
                            Choose products below to put them in the package.
                        </div>
                    ) : (
                        <ul className="border rounded-lg divide-y">
                            {items.map((i) => {
                                const p = byId.get(i.productId);
                                const qty = +i.quantity || 0;
                                return (
                                    <li key={i.productId} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                                        <div className="flex-1 min-w-[140px]">
                                            <p className="text-sm font-medium text-gray-900">{p.name}</p>
                                            <p className="text-xs text-gray-500">{fmt(p.basePrice)} / {p.unitOfMeasure}</p>
                                        </div>
                                        <div className="flex items-center border rounded-lg">
                                            <button type="button" aria-label={`Less ${p.name}`} className="p-2 text-gray-600 hover:bg-gray-50"
                                                onClick={() => qty > 1 && setQuantity(i.productId, String(qty - 1))}>
                                                <Minus size={14} />
                                            </button>
                                            <input
                                                type="number" min="0" step="any" aria-label={`Quantity of ${p.name}`}
                                                className="w-14 text-center text-sm font-semibold py-1.5 focus:outline-none"
                                                value={i.quantity}
                                                onChange={(e) => setQuantity(i.productId, e.target.value)}
                                            />
                                            <button type="button" aria-label={`More ${p.name}`} className="p-2 text-gray-600 hover:bg-gray-50"
                                                onClick={() => setQuantity(i.productId, String(qty + 1))}>
                                                <Plus size={14} />
                                            </button>
                                        </div>
                                        <span className="w-28 text-right text-sm font-medium tabular-nums">{fmt(p.basePrice * qty)}</span>
                                        {!readOnly && (
                                            <button type="button" aria-label={`Remove ${p.name}`} className="p-1.5 text-gray-400 hover:text-red-600"
                                                onClick={() => setItems((prev) => prev.filter((x) => x.productId !== i.productId))}>
                                                <Trash2 size={16} />
                                            </button>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                    {!readOnly && (
                        <div className="mt-3">
                            <SearchableSelect
                                placeholder="+ Add a product..."
                                searchPlaceholder="Search products..."
                                options={options}
                                value=""
                                clearable={false}
                                onChange={(id) => id && setItems((prev) => [...prev, { productId: id, quantity: '1' }])}
                            />
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                        label="Package Price (LKR)"
                        type="number" min="0" step="0.01"
                        placeholder={separate.toFixed(2)}
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                    />
                    <Select
                        label="Status"
                        options={[
                            { value: 'active', label: 'Active (shown in POS)' },
                            { value: 'inactive', label: 'Inactive (hidden)' },
                        ]}
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                    />
                </div>

                <dl className="rounded-lg bg-gray-50 border p-4 text-sm space-y-1.5">
                    <div className="flex justify-between"><dt className="text-gray-600">Bought separately</dt><dd className="tabular-nums">{fmt(separate)}</dd></div>
                    <div className="flex justify-between font-bold"><dt>Package price</dt><dd className="tabular-nums">{fmt(sellPrice)}</dd></div>
                    <div className={`flex justify-between ${saving < 0 ? 'text-red-600' : 'text-green-700'}`}>
                        <dt>{saving < 0 ? 'Costs more than buying separately' : 'Customer saves'}</dt>
                        <dd className="tabular-nums font-semibold">{fmt(Math.abs(saving))}</dd>
                    </div>
                    {cost > 0 && (
                        <div className={`flex justify-between ${sellPrice < cost ? 'text-red-600' : 'text-gray-600'}`}>
                            <dt>Your profit (cost {fmt(cost)})</dt>
                            <dd className="tabular-nums">{sellPrice < cost ? '-' : ''}{fmt(Math.abs(sellPrice - cost))}</dd>
                        </div>
                    )}
                </dl>
            </fieldset>

            <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                <Button type="button" variant="outline" onClick={onClose}>{readOnly ? 'Close' : 'Cancel'}</Button>
                {!readOnly && (
                    <Button type="submit" variant="primary" loading={isSaving}>
                        <Save size={16} className="mr-1.5" /> {product ? 'Save Package' : 'Create Package'}
                    </Button>
                )}
            </div>
        </form>
    );
}
