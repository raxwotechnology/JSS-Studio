import { useState, useRef, useEffect } from 'react';
import {
    Download,
    Upload,
    FileSpreadsheet,
    Trash2,
    CheckCircle2,
    AlertCircle,
    Edit3,
} from 'lucide-react';
import toast from 'react-hot-toast';

import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import { downloadProductImportTemplate, parseProductImportExcel } from './productExcel';
import { useCategories, useBrands, useUoms, useBulkImportProducts } from './useProducts';
import { useSuppliers } from '../suppliers/useSuppliers';

const validateRow = (row) => {
    const errs = [];
    if (!String(row.name || '').trim()) errs.push('Name required');
    if (!String(row.categoryName || '').trim()) errs.push('Category required');
    if (row.basePrice === '' || Number.isNaN(Number(row.basePrice)) || Number(row.basePrice) < 0) {
        errs.push('Sell Price required');
    }
    return errs;
};

export default function ProductImportModal({ isOpen, onClose, onImportedBulkEdit }) {
    const fileInputRef = useRef(null);
    const [fileName, setFileName] = useState('');
    const [rows, setRows] = useState([]);
    const [isParsing, setIsParsing] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);
    const [importResult, setImportResult] = useState(null);

    const { data: categoriesData } = useCategories();
    const { data: brandsData } = useBrands();
    const { data: suppliersData } = useSuppliers({ limit: 500 });
    const { data: uomsData } = useUoms();
    const bulkImport = useBulkImportProducts();

    const categories = categoriesData?.data || [];
    const brands = brandsData?.data || [];
    const suppliers = suppliersData?.data || [];
    const uoms = uomsData?.data || [];

    useEffect(() => {
        if (!isOpen) {
            setFileName('');
            setRows([]);
            setImportResult(null);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    }, [isOpen]);

    const handleDownloadTemplate = async () => {
        setIsDownloading(true);
        try {
            await downloadProductImportTemplate({ categories, brands, suppliers, uoms });
            toast.success('Excel template downloaded');
        } catch (err) {
            toast.error(err.message || 'Failed to generate template');
        } finally {
            setIsDownloading(false);
        }
    };

    const handleFileSelected = async (file) => {
        if (!file) return;
        if (!/\.xlsx$/i.test(file.name)) {
            toast.error('Please upload an .xlsx Excel file');
            return;
        }
        setIsParsing(true);
        setImportResult(null);
        try {
            const parsed = await parseProductImportExcel(file);
            if (parsed.length === 0) {
                toast.error('No product rows found in the Excel file');
                setRows([]);
                setFileName('');
                return;
            }
            setFileName(file.name);
            setRows(parsed);
            toast.success(`Loaded ${parsed.length} product row(s)`);
        } catch (err) {
            toast.error(err.message || 'Failed to read Excel file');
            setRows([]);
            setFileName('');
        } finally {
            setIsParsing(false);
        }
    };

    const updateRowField = (key, field, value) => {
        setRows((prev) => prev.map((r) => (r._rowKey === key ? { ...r, [field]: value } : r)));
    };

    const removeRow = (key) => {
        setRows((prev) => prev.filter((r) => r._rowKey !== key));
    };

    const validRows = rows.filter((r) => validateRow(r).length === 0);
    const invalidCount = rows.length - validRows.length;

    const handleImport = async () => {
        if (validRows.length === 0) {
            toast.error('Fix row errors before importing');
            return;
        }
        try {
            const res = await bulkImport.mutateAsync(validRows);
            setImportResult(res);
            toast.success(`Imported ${res.importedCount} product(s)`);
        } catch {
            // Toasted in hook
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Import Products from Excel"
            size="2xl"
        >
            <div className="p-6 space-y-5">
                {/* Result View */}
                {importResult ? (
                    <div className="space-y-4">
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 flex flex-wrap items-center justify-between gap-4">
                            <div className="flex items-start gap-3">
                                <CheckCircle2 size={24} className="text-emerald-600 shrink-0 mt-0.5" />
                                <div>
                                    <h4 className="text-base font-bold text-emerald-950">
                                        {importResult.importedCount} Product(s) Imported Successfully
                                    </h4>
                                    <p className="text-xs text-emerald-800 mt-1">
                                        {importResult.failedCount > 0
                                            ? `${importResult.failedCount} row(s) skipped due to errors.`
                                            : 'All products are now live in the Products table.'}
                                    </p>
                                </div>
                            </div>
                            {importResult.data?.length > 0 && onImportedBulkEdit && (
                                <Button
                                    variant="primary"
                                    onClick={() => {
                                        const created = importResult.data;
                                        onClose();
                                        onImportedBulkEdit(created);
                                    }}
                                    className="bg-[#0F2744] hover:bg-[#16365e] text-white"
                                >
                                    <Edit3 size={15} className="mr-1.5" /> Bulk Edit Imported ({importResult.data.length})
                                </Button>
                            )}
                        </div>

                        {importResult.errors?.length > 0 && (
                            <div className="rounded-xl border border-red-200 bg-red-50/60 p-4 space-y-2">
                                <p className="text-xs font-bold text-red-800 uppercase tracking-wide flex items-center gap-1.5">
                                    <AlertCircle size={14} /> Skipped Rows ({importResult.errors.length})
                                </p>
                                <div className="max-h-40 overflow-y-auto space-y-1 text-xs text-red-700">
                                    {importResult.errors.map((e, i) => (
                                        <p key={i}>
                                            Row {e.row} ({e.name}): {e.message}
                                        </p>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="flex justify-end pt-2">
                            <Button variant="primary" onClick={onClose}>
                                Done
                            </Button>
                        </div>
                    </div>
                ) : (
                    <>
                        {/* Step 1 & 2 Toolbar */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-4 flex flex-col justify-between gap-3">
                                <div>
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#0F2744] text-white text-[10px] font-bold uppercase tracking-wide mb-2">
                                        Step 1
                                    </span>
                                    <h4 className="text-sm font-bold text-gray-900">Download Excel Template</h4>
                                    <p className="text-xs text-gray-500 mt-1">
                                        Download the ready-to-fill `.xlsx` template with dropdown lists for your Categories, Brands, Suppliers &amp; Units.
                                    </p>
                                </div>
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={handleDownloadTemplate}
                                    loading={isDownloading}
                                    className="self-start border-[#0F2744]/30 text-[#0F2744] hover:bg-[#0F2744]/5"
                                >
                                    <Download size={15} className="mr-1.5" /> Download Template
                                </Button>
                            </div>

                            <div className="rounded-xl border border-dashed border-[#EA6A12]/60 bg-orange-50/40 p-4 flex flex-col justify-between gap-3">
                                <div>
                                    <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#EA6A12] text-white text-[10px] font-bold uppercase tracking-wide mb-2">
                                        Step 2
                                    </span>
                                    <h4 className="text-sm font-bold text-gray-900">Attach Filled Excel File</h4>
                                    <p className="text-xs text-gray-600 mt-1">
                                        {fileName
                                            ? `Selected: ${fileName}`
                                            : 'Upload your completed .xlsx file to preview and edit rows before importing.'}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept=".xlsx"
                                        className="hidden"
                                        onChange={(e) => handleFileSelected(e.target.files?.[0])}
                                    />
                                    <Button
                                        type="button"
                                        variant="primary"
                                        onClick={() => fileInputRef.current?.click()}
                                        loading={isParsing}
                                        className="bg-[#EA6A12] hover:bg-[#d35c0b] text-white"
                                    >
                                        <Upload size={15} className="mr-1.5" />
                                        {fileName ? 'Choose Different File' : 'Upload Excel (.xlsx)'}
                                    </Button>
                                    {rows.length > 0 && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => {
                                                setRows([]);
                                                setFileName('');
                                                if (fileInputRef.current) fileInputRef.current.value = '';
                                            }}
                                        >
                                            Clear
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Preview / Editable Table */}
                        {rows.length > 0 && (
                            <div className="space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <FileSpreadsheet size={16} className="text-emerald-600" />
                                        <span className="text-sm font-bold text-gray-900">
                                            Preview &amp; Edit Rows ({rows.length})
                                        </span>
                                        <Badge variant="success" size="sm">{validRows.length} Valid</Badge>
                                        {invalidCount > 0 && (
                                            <Badge variant="danger" size="sm">{invalidCount} Missing Fields</Badge>
                                        )}
                                    </div>
                                    <p className="text-[11px] text-gray-500">
                                        You can edit any cell directly before clicking Import.
                                    </p>
                                </div>

                                <div className="border border-gray-200 rounded-xl overflow-x-auto max-h-[340px]">
                                    <table className="min-w-[920px] w-full divide-y divide-gray-200 text-xs">
                                        <thead className="bg-[#0F2744] text-white sticky top-0 z-10">
                                            <tr>
                                                <th className="px-2.5 py-2.5 text-left font-semibold">#</th>
                                                <th className="px-2.5 py-2.5 text-left font-semibold min-w-[160px]">Product Name *</th>
                                                <th className="px-2.5 py-2.5 text-left font-semibold min-w-[125px]">Category *</th>
                                                <th className="px-2.5 py-2.5 text-left font-semibold min-w-[110px]">Brand</th>
                                                <th className="px-2.5 py-2.5 text-left font-semibold min-w-[115px]">Supplier</th>
                                                <th className="px-2.5 py-2.5 text-left font-semibold w-20">Unit *</th>
                                                <th className="px-2.5 py-2.5 text-right font-semibold w-24">Buy Price</th>
                                                <th className="px-2.5 py-2.5 text-right font-semibold w-24">Sell Price *</th>
                                                <th className="px-2.5 py-2.5 text-right font-semibold w-24">Call Price</th>
                                                <th className="px-2.5 py-2.5 text-left font-semibold w-24">SKU</th>
                                                <th className="px-2.5 py-2.5 text-left font-semibold w-24">Status</th>
                                                <th className="px-2.5 py-2.5 text-center font-semibold w-10"></th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 bg-white">
                                            {rows.map((r, idx) => {
                                                const rowErrors = validateRow(r);
                                                const hasErr = rowErrors.length > 0;
                                                return (
                                                    <tr key={r._rowKey} className={hasErr ? 'bg-red-50/50' : idx % 2 === 1 ? 'bg-gray-50/50' : 'bg-white'}>
                                                        <td className="px-2.5 py-2 text-gray-500 font-mono">
                                                            {idx + 1}
                                                            {hasErr && (
                                                                <span title={rowErrors.join(', ')} className="block text-[10px] text-red-600 font-sans">
                                                                    !
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-1.5 py-1.5">
                                                            <input
                                                                type="text"
                                                                value={r.name}
                                                                onChange={(e) => updateRowField(r._rowKey, 'name', e.target.value)}
                                                                className={`w-full px-2 py-1 border rounded text-xs ${!r.name ? 'border-red-400 bg-red-50' : 'border-gray-200'}`}
                                                            />
                                                        </td>
                                                        <td className="px-1.5 py-1.5">
                                                            <input
                                                                type="text"
                                                                list="import-cat-list"
                                                                value={r.categoryName}
                                                                onChange={(e) => updateRowField(r._rowKey, 'categoryName', e.target.value)}
                                                                className={`w-full px-2 py-1 border rounded text-xs ${!r.categoryName ? 'border-red-400 bg-red-50' : 'border-gray-200'}`}
                                                            />
                                                        </td>
                                                        <td className="px-1.5 py-1.5">
                                                            <input
                                                                type="text"
                                                                list="import-brand-list"
                                                                value={r.brandName}
                                                                onChange={(e) => updateRowField(r._rowKey, 'brandName', e.target.value)}
                                                                className="w-full px-2 py-1 border border-gray-200 rounded text-xs"
                                                            />
                                                        </td>
                                                        <td className="px-1.5 py-1.5">
                                                            <input
                                                                type="text"
                                                                list="import-sup-list"
                                                                value={r.supplierName}
                                                                onChange={(e) => updateRowField(r._rowKey, 'supplierName', e.target.value)}
                                                                className="w-full px-2 py-1 border border-gray-200 rounded text-xs"
                                                            />
                                                        </td>
                                                        <td className="px-1.5 py-1.5">
                                                            <input
                                                                type="text"
                                                                list="import-uom-list"
                                                                value={r.unitOfMeasure}
                                                                onChange={(e) => updateRowField(r._rowKey, 'unitOfMeasure', e.target.value)}
                                                                className="w-full px-2 py-1 border border-gray-200 rounded text-xs"
                                                            />
                                                        </td>
                                                        <td className="px-1.5 py-1.5">
                                                            <input
                                                                type="number"
                                                                step="0.01"
                                                                min="0"
                                                                value={r.purchasePrice}
                                                                onChange={(e) => updateRowField(r._rowKey, 'purchasePrice', e.target.value)}
                                                                className="w-full px-2 py-1 border border-gray-200 rounded text-xs text-right"
                                                            />
                                                        </td>
                                                        <td className="px-1.5 py-1.5">
                                                            <input
                                                                type="number"
                                                                step="0.01"
                                                                min="0"
                                                                value={r.basePrice}
                                                                onChange={(e) => updateRowField(r._rowKey, 'basePrice', e.target.value)}
                                                                className={`w-full px-2 py-1 border rounded text-xs text-right ${r.basePrice === '' ? 'border-red-400 bg-red-50' : 'border-gray-200'}`}
                                                            />
                                                        </td>
                                                        <td className="px-1.5 py-1.5">
                                                            <input
                                                                type="number"
                                                                step="0.01"
                                                                min="0"
                                                                value={r.callPrice}
                                                                onChange={(e) => updateRowField(r._rowKey, 'callPrice', e.target.value)}
                                                                className="w-full px-2 py-1 border border-gray-200 rounded text-xs text-right"
                                                            />
                                                        </td>
                                                        <td className="px-1.5 py-1.5">
                                                            <input
                                                                type="text"
                                                                value={r.sku}
                                                                onChange={(e) => updateRowField(r._rowKey, 'sku', e.target.value)}
                                                                className="w-full px-2 py-1 border border-gray-200 rounded text-xs"
                                                            />
                                                        </td>
                                                        <td className="px-1.5 py-1.5">
                                                            <select
                                                                value={r.status}
                                                                onChange={(e) => updateRowField(r._rowKey, 'status', e.target.value)}
                                                                className="w-full px-1.5 py-1 border border-gray-200 rounded text-xs bg-white"
                                                            >
                                                                <option value="active">Active</option>
                                                                <option value="inactive">Inactive</option>
                                                                <option value="draft">Draft</option>
                                                                <option value="discontinued">Discontinued</option>
                                                            </select>
                                                        </td>
                                                        <td className="px-1.5 py-1.5 text-center">
                                                            <button
                                                                type="button"
                                                                onClick={() => removeRow(r._rowKey)}
                                                                className="p-1 text-gray-400 hover:text-red-600 rounded"
                                                                title="Remove row"
                                                            >
                                                                <Trash2 size={14} />
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>

                                    <datalist id="import-cat-list">
                                        {categories.map((c) => <option key={c._id} value={c.name} />)}
                                    </datalist>
                                    <datalist id="import-brand-list">
                                        {brands.map((b) => <option key={b._id} value={b.name} />)}
                                    </datalist>
                                    <datalist id="import-sup-list">
                                        {suppliers.map((s) => <option key={s._id} value={s.displayName} />)}
                                    </datalist>
                                    <datalist id="import-uom-list">
                                        {uoms.map((u) => <option key={u._id} value={u.symbol} />)}
                                    </datalist>
                                </div>
                            </div>
                        )}

                        {/* Footer */}
                        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-gray-200">
                            <Button variant="outline" onClick={onClose} type="button" disabled={bulkImport.isPending}>
                                Cancel
                            </Button>
                            <Button
                                type="button"
                                variant="primary"
                                onClick={handleImport}
                                disabled={validRows.length === 0 || bulkImport.isPending}
                                loading={bulkImport.isPending}
                                className="bg-[#0F2744] hover:bg-[#16365e] text-white"
                            >
                                <Upload size={15} className="mr-1.5" />
                                Import {validRows.length > 0 ? `${validRows.length} ` : ''}Products
                            </Button>
                        </div>
                    </>
                )}
            </div>
        </Modal>
    );
}
