import { useState, useEffect } from 'react';
import { Save, Wand2 } from 'lucide-react';
import toast from 'react-hot-toast';

import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import { useCategories, useBrands, useUoms, useBulkUpdateProducts } from './useProducts';
import { useSuppliers } from '../suppliers/useSuppliers';

const toEditableRow = (p) => ({
    _id: p._id,
    productCode: p.productCode || '',
    name: p.name || '',
    categoryId: p.categoryId?._id || p.categoryId || '',
    brandId: p.brandId?._id || p.brandId || '',
    supplierId: p.supplierId?._id || p.supplierId || '',
    unitOfMeasure: p.unitOfMeasure || 'pcs',
    purchasePrice: p.purchasePrice ?? p.costs?.standardCost ?? 0,
    basePrice: p.basePrice ?? 0,
    callPrice: p.callPrice ?? 0,
    sku: p.sku || '',
    status: p.status || 'active',
    _dirty: false,
});

export default function ProductBulkEditModal({ isOpen, onClose, products = [] }) {
    const [rows, setRows] = useState([]);
    const [batchCategoryId, setBatchCategoryId] = useState('');
    const [batchBrandId, setBatchBrandId] = useState('');
    const [batchSupplierId, setBatchSupplierId] = useState('');
    const [batchStatus, setBatchStatus] = useState('');
    const [batchMarkupPct, setBatchMarkupPct] = useState('');

    const { data: categoriesData } = useCategories();
    const { data: brandsData } = useBrands();
    const { data: suppliersData } = useSuppliers({ limit: 500 });
    const { data: uomsData } = useUoms();
    const bulkUpdate = useBulkUpdateProducts();

    const categories = categoriesData?.data || [];
    const brands = brandsData?.data || [];
    const suppliers = suppliersData?.data || [];
    const uoms = uomsData?.data || [];

    useEffect(() => {
        if (isOpen) {
            setRows(products.map(toEditableRow));
            setBatchCategoryId('');
            setBatchBrandId('');
            setBatchSupplierId('');
            setBatchStatus('');
            setBatchMarkupPct('');
        }
    }, [isOpen, products]);

    const updateField = (id, field, value) => {
        setRows((prev) =>
            prev.map((r) => (r._id === id ? { ...r, [field]: value, _dirty: true } : r))
        );
    };

    const applyToAll = () => {
        const hasMarkup = batchMarkupPct !== '' && !Number.isNaN(Number(batchMarkupPct));
        if (!batchCategoryId && !batchBrandId && !batchSupplierId && !batchStatus && !hasMarkup) {
            toast.error('Select a value to apply to all rows');
            return;
        }
        const markup = Number(batchMarkupPct);
        setRows((prev) =>
            prev.map((r) => {
                const next = { ...r, _dirty: true };
                if (batchCategoryId) next.categoryId = batchCategoryId;
                if (batchBrandId) next.brandId = batchBrandId === '__clear__' ? '' : batchBrandId;
                if (batchSupplierId) next.supplierId = batchSupplierId === '__clear__' ? '' : batchSupplierId;
                if (batchStatus) next.status = batchStatus;
                if (hasMarkup && Number(r.purchasePrice) > 0) {
                    next.basePrice = +((Number(r.purchasePrice) * (1 + markup / 100)).toFixed(2));
                }
                return next;
            })
        );
        toast.success('Applied changes to all rows (click Save to persist)');
    };

    const dirtyRows = rows.filter((r) => r._dirty);

    const handleSaveAll = async () => {
        const targets = dirtyRows.length > 0 ? dirtyRows : rows;
        const missingName = targets.find((r) => !String(r.name || '').trim());
        if (missingName) {
            toast.error(`Product ${missingName.productCode} requires a name`);
            return;
        }
        const missingCat = targets.find((r) => !r.categoryId);
        if (missingCat) {
            toast.error(`Product "${missingCat.name}" requires a category`);
            return;
        }

        const payload = targets.map(({ _dirty, productCode, ...rest }) => ({
            ...rest,
            purchasePrice: Number(rest.purchasePrice) || 0,
            basePrice: Number(rest.basePrice) || 0,
            callPrice: Number(rest.callPrice) || 0,
        }));

        try {
            const res = await bulkUpdate.mutateAsync(payload);
            toast.success(`Updated ${res.updatedCount} product(s)`);
            if (res.failedCount > 0) {
                toast.error(`${res.failedCount} product(s) failed to update`);
            }
            onClose();
        } catch {
            // Toasted in hook
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={`Bulk Edit Products (${rows.length})`}
            size="2xl"
        >
            <div className="p-5 space-y-4">
                {/* Quick Apply-to-All Toolbar */}
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5 space-y-2.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#0F2744] flex items-center gap-1.5">
                        <Wand2 size={13} className="text-[#EA6A12]" /> Quick Apply to All Rows
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 items-end">
                        <div>
                            <label className="block text-[11px] text-gray-600 mb-1">Category</label>
                            <select
                                value={batchCategoryId}
                                onChange={(e) => setBatchCategoryId(e.target.value)}
                                className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                            >
                                <option value="">— Skip —</option>
                                {categories.map((c) => (
                                    <option key={c._id} value={c._id}>{c.name}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-[11px] text-gray-600 mb-1">Brand</label>
                            <select
                                value={batchBrandId}
                                onChange={(e) => setBatchBrandId(e.target.value)}
                                className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                            >
                                <option value="">— Skip —</option>
                                <option value="__clear__">Clear Brand</option>
                                {brands.map((b) => (
                                    <option key={b._id} value={b._id}>{b.name}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-[11px] text-gray-600 mb-1">Supplier</label>
                            <select
                                value={batchSupplierId}
                                onChange={(e) => setBatchSupplierId(e.target.value)}
                                className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                            >
                                <option value="">— Skip —</option>
                                <option value="__clear__">Clear Supplier</option>
                                {suppliers.map((s) => (
                                    <option key={s._id} value={s._id}>{s.displayName}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-[11px] text-gray-600 mb-1">Status</label>
                            <select
                                value={batchStatus}
                                onChange={(e) => setBatchStatus(e.target.value)}
                                className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                            >
                                <option value="">— Skip —</option>
                                <option value="active">Active</option>
                                <option value="inactive">Inactive</option>
                                <option value="draft">Draft</option>
                                <option value="discontinued">Discontinued</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-[11px] text-gray-600 mb-1">Markup (% on Buy)</label>
                            <input
                                type="number"
                                step="0.1"
                                placeholder="e.g. 15"
                                value={batchMarkupPct}
                                onChange={(e) => setBatchMarkupPct(e.target.value)}
                                className="w-full px-2 py-1.5 border border-gray-300 rounded-lg text-xs bg-white"
                            />
                        </div>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={applyToAll}
                            className="border-[#EA6A12]/60 text-[#EA6A12] hover:bg-orange-50 h-[32px]"
                        >
                            Apply to All
                        </Button>
                    </div>
                </div>

                {/* Inline Editable Spreadsheet Table */}
                <div className="border border-gray-200 rounded-xl overflow-x-auto max-h-[380px]">
                    <table className="min-w-[1000px] w-full divide-y divide-gray-200 text-xs">
                        <thead className="bg-[#0F2744] text-white sticky top-0 z-10">
                            <tr>
                                <th className="px-2.5 py-2.5 text-left font-semibold w-20">Code</th>
                                <th className="px-2.5 py-2.5 text-left font-semibold min-w-[170px]">Product Name *</th>
                                <th className="px-2.5 py-2.5 text-left font-semibold min-w-[130px]">Category *</th>
                                <th className="px-2.5 py-2.5 text-left font-semibold min-w-[115px]">Brand</th>
                                <th className="px-2.5 py-2.5 text-left font-semibold min-w-[125px]">Supplier</th>
                                <th className="px-2.5 py-2.5 text-left font-semibold w-20">Unit *</th>
                                <th className="px-2.5 py-2.5 text-right font-semibold w-24">Buy Price</th>
                                <th className="px-2.5 py-2.5 text-right font-semibold w-24">Sell Price *</th>
                                <th className="px-2.5 py-2.5 text-right font-semibold w-24">Call Price</th>
                                <th className="px-2.5 py-2.5 text-left font-semibold w-24">SKU</th>
                                <th className="px-2.5 py-2.5 text-left font-semibold w-24">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 bg-white">
                            {rows.map((r, idx) => (
                                <tr
                                    key={r._id}
                                    className={
                                        r._dirty
                                            ? 'bg-blue-50/60'
                                            : idx % 2 === 1
                                            ? 'bg-gray-50/50'
                                            : 'bg-white'
                                    }
                                >
                                    <td className="px-2.5 py-2 font-mono text-[11px] text-gray-500 whitespace-nowrap">
                                        {r.productCode}
                                    </td>
                                    <td className="px-1.5 py-1.5">
                                        <input
                                            type="text"
                                            value={r.name}
                                            onChange={(e) => updateField(r._id, 'name', e.target.value)}
                                            className="w-full px-2 py-1 border border-gray-200 rounded text-xs focus:border-[#0F2744] focus:outline-none"
                                        />
                                    </td>
                                    <td className="px-1.5 py-1.5">
                                        <select
                                            value={r.categoryId}
                                            onChange={(e) => updateField(r._id, 'categoryId', e.target.value)}
                                            className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs bg-white focus:border-[#0F2744] focus:outline-none"
                                        >
                                            <option value="">Select...</option>
                                            {categories.map((c) => (
                                                <option key={c._id} value={c._id}>{c.name}</option>
                                            ))}
                                        </select>
                                    </td>
                                    <td className="px-1.5 py-1.5">
                                        <select
                                            value={r.brandId}
                                            onChange={(e) => updateField(r._id, 'brandId', e.target.value)}
                                            className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs bg-white focus:border-[#0F2744] focus:outline-none"
                                        >
                                            <option value="">—</option>
                                            {brands.map((b) => (
                                                <option key={b._id} value={b._id}>{b.name}</option>
                                            ))}
                                        </select>
                                    </td>
                                    <td className="px-1.5 py-1.5">
                                        <select
                                            value={r.supplierId}
                                            onChange={(e) => updateField(r._id, 'supplierId', e.target.value)}
                                            className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs bg-white focus:border-[#0F2744] focus:outline-none"
                                        >
                                            <option value="">—</option>
                                            {suppliers.map((s) => (
                                                <option key={s._id} value={s._id}>{s.displayName}</option>
                                            ))}
                                        </select>
                                    </td>
                                    <td className="px-1.5 py-1.5">
                                        <select
                                            value={r.unitOfMeasure}
                                            onChange={(e) => updateField(r._id, 'unitOfMeasure', e.target.value)}
                                            className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs bg-white focus:border-[#0F2744] focus:outline-none"
                                        >
                                            {!uoms.some((u) => u.symbol === r.unitOfMeasure) && r.unitOfMeasure && (
                                                <option value={r.unitOfMeasure}>{r.unitOfMeasure}</option>
                                            )}
                                            {uoms.map((u) => (
                                                <option key={u._id} value={u.symbol}>{u.symbol}</option>
                                            ))}
                                        </select>
                                    </td>
                                    <td className="px-1.5 py-1.5">
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            value={r.purchasePrice}
                                            onChange={(e) => updateField(r._id, 'purchasePrice', e.target.value)}
                                            className="w-full px-2 py-1 border border-gray-200 rounded text-xs text-right focus:border-[#0F2744] focus:outline-none"
                                        />
                                    </td>
                                    <td className="px-1.5 py-1.5">
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            value={r.basePrice}
                                            onChange={(e) => updateField(r._id, 'basePrice', e.target.value)}
                                            className="w-full px-2 py-1 border border-gray-200 rounded text-xs text-right font-semibold focus:border-[#0F2744] focus:outline-none"
                                        />
                                    </td>
                                    <td className="px-1.5 py-1.5">
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            value={r.callPrice}
                                            onChange={(e) => updateField(r._id, 'callPrice', e.target.value)}
                                            className="w-full px-2 py-1 border border-gray-200 rounded text-xs text-right focus:border-[#0F2744] focus:outline-none"
                                        />
                                    </td>
                                    <td className="px-1.5 py-1.5">
                                        <input
                                            type="text"
                                            value={r.sku}
                                            onChange={(e) => updateField(r._id, 'sku', e.target.value)}
                                            className="w-full px-2 py-1 border border-gray-200 rounded text-xs focus:border-[#0F2744] focus:outline-none"
                                        />
                                    </td>
                                    <td className="px-1.5 py-1.5">
                                        <select
                                            value={r.status}
                                            onChange={(e) => updateField(r._id, 'status', e.target.value)}
                                            className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs bg-white focus:border-[#0F2744] focus:outline-none"
                                        >
                                            <option value="active">Active</option>
                                            <option value="inactive">Inactive</option>
                                            <option value="draft">Draft</option>
                                            <option value="discontinued">Discontinued</option>
                                        </select>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-gray-200">
                    <p className="text-xs text-gray-500">
                        {dirtyRows.length > 0 ? (
                            <span className="font-semibold text-blue-700">
                                {dirtyRows.length} product(s) modified
                            </span>
                        ) : (
                            'Edit any cell above or use Quick Apply to update multiple products at once.'
                        )}
                    </p>
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={onClose} type="button" disabled={bulkUpdate.isPending}>
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant="primary"
                            onClick={handleSaveAll}
                            loading={bulkUpdate.isPending}
                            disabled={rows.length === 0}
                            className="bg-[#0F2744] hover:bg-[#16365e] text-white"
                        >
                            <Save size={15} className="mr-1.5" />
                            Save {dirtyRows.length > 0 ? `${dirtyRows.length} Change(s)` : 'All Changes'}
                        </Button>
                    </div>
                </div>
            </div>
        </Modal>
    );
}
