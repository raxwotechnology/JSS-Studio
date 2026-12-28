import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Eye, Edit, Trash2, TruckIcon, X } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Select from '../components/ui/Select';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Input from '../components/ui/Input';
import Pagination from '../components/ui/Pagination';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import Textarea from '../components/ui/Textarea';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import {
    useSupplierReturns,
    useCreateSupplierReturn,
    useUpdateSupplierReturn,
    useDeleteSupplierReturn,
} from '../features/returns/useReturns';
import { suppliersApi } from '../features/suppliers/suppliersApi';
import { productsApi } from '../features/products/productsApi';
import { useWarehouses } from '../features/warehouses/useWarehouses';

const statusVariant = {
    draft: 'default',
    approved: 'info',
    sent: 'warning',
    credit_received: 'success',
    cancelled: 'danger',
};

export default function SupplierReturnsPage() {
    const navigate = useNavigate();
    const [filters, setFilters] = useState({
        search: '',
        supplierId: '',
        warehouseId: '',
        status: '',
        startDate: '',
        endDate: '',
        page: 1,
        limit: 15,
    });
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingReturn, setEditingReturn] = useState(null);
    const [deletingReturn, setDeletingReturn] = useState(null);

    const [supplierId, setSupplierId] = useState('');
    const [warehouseId, setWarehouseId] = useState('');
    const [items, setItems] = useState([{ productId: '', quantity: 1, unitPrice: 0, reason: 'damaged' }]);
    const [notes, setNotes] = useState('');

    const isClientFiltering = Boolean(filters.search.trim() || filters.startDate || filters.endDate);
    const queryParams = useMemo(() => {
        const p = {
            page: isClientFiltering ? 1 : filters.page,
            limit: isClientFiltering ? 1000 : filters.limit,
        };
        if (filters.supplierId) p.supplierId = filters.supplierId;
        if (filters.warehouseId) p.warehouseId = filters.warehouseId;
        if (filters.status) p.status = filters.status;
        return p;
    }, [filters, isClientFiltering]);

    const { data, isLoading } = useSupplierReturns(queryParams);
    const { data: suppliersData } = useQuery({ queryKey: ['suppliers', 'active'], queryFn: () => suppliersApi.list({ status: 'active', limit: 200 }) });
    const { data: productsData } = useQuery({ queryKey: ['products', 'raw'], queryFn: () => productsApi.list({ limit: 500 }) });
    const { data: warehousesData } = useWarehouses({ isActive: true });
    const createMutation = useCreateSupplierReturn();
    const updateMutation = useUpdateSupplierReturn();
    const deleteMutation = useDeleteSupplierReturn();

    const rawReturns = data?.data || [];
    const total = data?.total || 0;
    const totalPages = data?.totalPages || 1;

    const returns = useMemo(() => {
        const q = filters.search.trim().toLowerCase();
        return rawReturns.filter((r) => {
            if (filters.startDate) {
                if (new Date(r.returnDate) < new Date(`${filters.startDate}T00:00:00`)) return false;
            }
            if (filters.endDate) {
                if (new Date(r.returnDate) > new Date(`${filters.endDate}T23:59:59.999`)) return false;
            }
            if (q) {
                const match =
                    r.returnNumber?.toLowerCase().includes(q) ||
                    r.supplierSnapshot?.name?.toLowerCase().includes(q) ||
                    r.supplierId?.displayName?.toLowerCase().includes(q) ||
                    r.warehouseId?.name?.toLowerCase().includes(q);
                if (!match) return false;
            }
            return true;
        });
    }, [rawReturns, filters.search, filters.startDate, filters.endDate]);

    const supplierOptions = (suppliersData?.data || []).map((s) => ({
        value: s._id,
        label: s.displayName || s.companyName || 'Unnamed',
    }));
    const warehouseOptions = (warehousesData?.data || []).map((w) => ({
        value: w._id,
        label: `${w.name} (${w.warehouseCode})`,
    }));

    const hasActiveFilters = Boolean(
        filters.search || filters.supplierId || filters.warehouseId || filters.status || filters.startDate || filters.endDate
    );

    const resetFilters = () =>
        setFilters((f) => ({
            ...f,
            search: '',
            supplierId: '',
            warehouseId: '',
            status: '',
            startDate: '',
            endDate: '',
            page: 1,
        }));

    const draftOrSentCount = returns.filter((r) => ['draft', 'approved', 'sent'].includes(r.status)).length;
    const creditReceivedCount = returns.filter((r) => r.status === 'credit_received').length;
    const totalReturnVal = returns.reduce((s, r) => s + (Number(r.totalReturnValue) || 0), 0);

    const fmt = (n) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(n || 0);
    const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-LK') : '—');

    const totalValue = useMemo(() => items.reduce((s, i) => s + (+i.quantity || 0) * (+i.unitPrice || 0), 0), [items]);

    const openCreateModal = () => {
        setEditingReturn(null);
        setSupplierId('');
        setWarehouseId('');
        setItems([{ productId: '', quantity: 1, unitPrice: 0, reason: 'damaged' }]);
        setNotes('');
        setIsFormOpen(true);
    };

    const openEditModal = (r) => {
        setEditingReturn(r);
        setSupplierId(r.supplierId?._id || r.supplierId || '');
        setWarehouseId(r.warehouseId?._id || r.warehouseId || '');
        setItems(
            (r.items || []).length > 0
                ? r.items.map((i) => ({
                      productId: i.productId?._id || i.productId || '',
                      quantity: i.quantity ?? 1,
                      unitPrice: i.unitPrice ?? 0,
                      reason: i.reason || 'damaged',
                      reasonDescription: i.reasonDescription || '',
                  }))
                : [{ productId: '', quantity: 1, unitPrice: 0, reason: 'damaged' }]
        );
        setNotes(r.notes || '');
        setIsFormOpen(true);
    };

    const columns = [
        { key: 'returnNumber', label: 'Ref #', render: (r) => <span className="text-xs font-medium text-gray-800 tabular-nums whitespace-nowrap">{r.returnNumber}</span> },
        { key: 'returnDate', label: 'Date', render: (r) => <span className="text-sm text-gray-700 tabular-nums whitespace-nowrap">{fmtDate(r.returnDate)}</span> },
        { key: 'supplier', label: 'Supplier', render: (r) => <span className="text-sm text-gray-900 whitespace-nowrap">{r.supplierSnapshot?.name || r.supplierId?.displayName || '—'}</span> },
        { key: 'items', label: 'Items', render: (r) => <span className="tabular-nums">{r.items?.length || 0}</span> },
        { key: 'value', label: 'Return Value', render: (r) => <span className="font-semibold tabular-nums whitespace-nowrap">{fmt(r.totalReturnValue)}</span> },
        { key: 'credit', label: 'Credit', render: (r) => r.actualCreditReceived > 0 ? <span className="text-green-600 font-medium tabular-nums whitespace-nowrap">{fmt(r.actualCreditReceived)}</span> : <span className="text-gray-400">—</span> },
        { key: 'status', label: 'Status', render: (r) => <Badge variant={statusVariant[r.status] || 'default'}>{r.status.replace(/_/g, ' ')}</Badge> },
        {
            key: 'actions', label: 'Actions', width: '120px',
            render: (r) => {
                const canEdit = ['draft', 'approved'].includes(r.status);
                const canDelete = !['sent', 'credit_received'].includes(r.status);
                return (
                    <div className="flex gap-1 justify-end">
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); navigate(`/supplier-returns/${r._id}`); }}
                            className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded transition"
                            title="View"
                        >
                            <Eye size={16} />
                        </button>
                        {canEdit && (
                            <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); openEditModal(r); }}
                                className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition"
                                title="Edit"
                            >
                                <Edit size={16} />
                            </button>
                        )}
                        {canDelete && (
                            <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setDeletingReturn(r); }}
                                className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition"
                                title="Delete"
                                disabled={deleteMutation.isPending}
                            >
                                <Trash2 size={16} />
                            </button>
                        )}
                    </div>
                );
            },
        },
    ];

    const addLine = () => setItems([...items, { productId: '', quantity: 1, unitPrice: 0, reason: 'damaged' }]);
    const removeLine = (idx) => setItems(items.filter((_, i) => i !== idx));
    const updateLine = (idx, f, v) => {
        const newItems = [...items];
        newItems[idx] = { ...newItems[idx], [f]: v };
        if (f === 'productId' && v) {
            const p = productsData?.data?.find((x) => x._id === v);
            if (p) newItems[idx].unitPrice = p.costs?.lastPurchaseCost || p.costs?.averageCost || 0;
        }
        setItems(newItems);
    };

    const submit = async () => {
        if (!supplierId || !warehouseId) { toast.error('Select supplier and warehouse'); return; }
        if (items.some((i) => !i.productId || !i.quantity)) { toast.error('All items need product and qty'); return; }
        const payload = {
            supplierId,
            warehouseId,
            items: items.map((i) => ({
                productId: i.productId,
                quantity: +i.quantity,
                unitPrice: +i.unitPrice,
                reason: i.reason,
                reasonDescription: i.reasonDescription,
            })),
            notes: notes || undefined,
        };
        try {
            if (editingReturn) {
                await updateMutation.mutateAsync({ id: editingReturn._id, data: payload });
                setIsFormOpen(false);
                setEditingReturn(null);
            } else {
                const result = await createMutation.mutateAsync(payload);
                setIsFormOpen(false);
                navigate(`/supplier-returns/${result.data._id}`);
            }
        } catch { }
    };

    const exportSubtitleParts = [
        filters.supplierId ? `Supplier: ${supplierOptions.find((s) => s.value === filters.supplierId)?.label || ''}` : null,
        filters.warehouseId ? `Warehouse: ${warehouseOptions.find((w) => w.value === filters.warehouseId)?.label || ''}` : null,
        filters.status ? `Status: ${filters.status.replace(/_/g, ' ')}` : 'All Statuses',
        filters.startDate || filters.endDate ? `Period: ${filters.startDate || '...'} to ${filters.endDate || '...'}` : null,
        filters.search ? `Search: "${filters.search}"` : null,
    ].filter(Boolean);

    const exportSummary = [
        { label: 'Total Returns', value: isClientFiltering ? returns.length : total },
        { label: 'Draft / Sent (shown)', value: draftOrSentCount },
        { label: 'Credit Received (shown)', value: creditReceivedCount },
        { label: 'Return Value (shown)', value: fmt(totalReturnVal) },
    ];

    const exportSections = [{
        title: 'Supplier Returns',
        headers: ['Ref #', 'Date', 'Supplier', 'Warehouse', 'Items', 'Return Value (LKR)', 'Credit Received (LKR)', 'Status'],
        rows: returns.map((r) => [
            r.returnNumber || '',
            fmtDate(r.returnDate),
            r.supplierSnapshot?.name || r.supplierId?.displayName || '—',
            r.warehouseId?.name || '—',
            r.items?.length || 0,
            Number(r.totalReturnValue || 0).toFixed(2),
            Number(r.actualCreditReceived || 0).toFixed(2),
            String(r.status || '').replace(/_/g, ' '),
        ]),
    }];

    return (
        <div>
            <PageHeader
                title="Supplier Returns"
                description="Send defective goods back to suppliers"
                actions={
                    <>
                        <ReportExportButtons
                            title="Supplier Returns Report"
                            subtitle={exportSubtitleParts.join(' | ')}
                            filename="supplier-returns-report"
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={returns.length === 0}
                        />
                        <Button variant="primary" onClick={openCreateModal}>
                            <Plus size={16} className="mr-1.5" /> New Supplier Return
                        </Button>
                    </>
                }
            />

            {/* Overview boxes */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total Returns</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">
                        {isClientFiltering ? returns.length : total}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">All records</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 min-w-0">
                    <p className="text-xs font-medium">Draft / Pending</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{draftOrSentCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">Awaiting credit</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Credit Received</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{creditReceivedCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">Completed returns</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                    <p className="text-xs font-medium">Total Return Value</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate" title={fmt(totalReturnVal)}>
                        {fmt(totalReturnVal)}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">Shown returns</p>
                </div>
            </div>

            <Card>
                <div className="p-4 border-b border-gray-200 flex flex-wrap gap-3 items-end">
                    <div className="flex-1 min-w-[200px]">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Search
                        </label>
                        <div className="relative">
                            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Search ref #, supplier, warehouse..."
                                className="w-full h-[40px] pl-9 pr-3 border border-gray-300 rounded-lg text-[13px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                value={filters.search}
                                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                            />
                        </div>
                    </div>
                    <div className="w-44">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Supplier
                        </label>
                        <Select
                            placeholder="All Suppliers"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={supplierOptions}
                            value={filters.supplierId}
                            onChange={(e) => setFilters((f) => ({ ...f, supplierId: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-48">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Warehouse
                        </label>
                        <Select
                            placeholder="All Warehouses"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={warehouseOptions}
                            value={filters.warehouseId}
                            onChange={(e) => setFilters((f) => ({ ...f, warehouseId: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-40">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Status
                        </label>
                        <Select
                            placeholder="All Statuses"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={[
                                { value: 'draft', label: 'Draft' },
                                { value: 'sent', label: 'Sent' },
                                { value: 'credit_received', label: 'Credit Received' },
                                { value: 'cancelled', label: 'Cancelled' },
                            ]}
                            value={filters.status}
                            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-36">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            From Date
                        </label>
                        <input
                            type="date"
                            className="w-full h-[40px] px-2.5 border border-gray-300 rounded-lg text-[13px] text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                            value={filters.startDate}
                            onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-36">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            To Date
                        </label>
                        <input
                            type="date"
                            className="w-full h-[40px] px-2.5 border border-gray-300 rounded-lg text-[13px] text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                            value={filters.endDate}
                            onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value, page: 1 }))}
                        />
                    </div>
                    {hasActiveFilters && (
                        <Button variant="outline" className="h-[40px] text-[13px] shrink-0" onClick={resetFilters}>
                            <X size={14} className="mr-1" /> Reset
                        </Button>
                    )}
                </div>
                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading...</div>
                ) : returns.length === 0 ? (
                    <EmptyState
                        icon={TruckIcon}
                        title={hasActiveFilters ? 'No matching supplier returns' : 'No supplier returns'}
                        description={hasActiveFilters ? 'Try adjusting or resetting your filters' : 'Create one when returning goods to supplier'}
                        action={
                            hasActiveFilters ? (
                                <Button variant="outline" onClick={resetFilters}>Reset Filters</Button>
                            ) : (
                                <Button variant="primary" onClick={openCreateModal}>
                                    <Plus size={16} className="mr-1.5" /> New Supplier Return
                                </Button>
                            )
                        }
                    />
                ) : (
                    <>
                        <Table columns={columns} data={returns} onRowClick={(r) => navigate(`/supplier-returns/${r._id}`)} />
                        {!isClientFiltering && (
                            <Pagination
                                page={filters.page}
                                totalPages={totalPages}
                                total={total}
                                onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))}
                            />
                        )}
                    </>
                )}
            </Card>

            <ConfirmDialog
                isOpen={!!deletingReturn}
                onClose={() => setDeletingReturn(null)}
                onConfirm={async () => {
                    await deleteMutation.mutateAsync(deletingReturn._id);
                    setDeletingReturn(null);
                }}
                title="Delete Supplier Return"
                message={`Delete supplier return "${deletingReturn?.returnNumber}"?`}
                confirmText="Delete"
                variant="danger"
                loading={deleteMutation.isPending}
            />

            <Modal
                isOpen={isFormOpen}
                onClose={() => { setIsFormOpen(false); setEditingReturn(null); }}
                title={editingReturn ? `Edit Supplier Return — ${editingReturn.returnNumber}` : 'New Supplier Return'}
                size="lg"
            >
                <div className="p-6 space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <Select label="Supplier" required placeholder="Select..."
                            options={(suppliersData?.data || []).map((s) => ({ value: s._id, label: `${s.displayName} (${s.supplierCode})` }))}
                            value={supplierId} onChange={(e) => setSupplierId(e.target.value)} />
                        <Select label="From Warehouse" required placeholder="Select..."
                            options={(warehousesData?.data || []).map((w) => ({ value: w._id, label: `${w.name} (${w.warehouseCode})` }))}
                            value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} />
                    </div>
                    <div>
                        <div className="flex justify-between mb-2">
                            <h4 className="text-sm font-semibold">Items</h4>
                            <Button type="button" variant="outline" size="sm" onClick={addLine}>Add Line</Button>
                        </div>
                        <div className="space-y-2">
                            {items.map((item, idx) => (
                                <div key={idx} className="grid grid-cols-12 gap-2 border rounded p-2 items-center">
                                    <div className="col-span-4">
                                        <Select placeholder="Product..."
                                            options={(productsData?.data || []).map((p) => ({ value: p._id, label: `${p.name}` }))}
                                            value={item.productId} onChange={(e) => updateLine(idx, 'productId', e.target.value)} />
                                    </div>
                                    <div className="col-span-2">
                                        <Input type="number" step="0.01" min="0.01" placeholder="Qty" value={item.quantity}
                                            onChange={(e) => updateLine(idx, 'quantity', e.target.value)} />
                                    </div>
                                    <div className="col-span-2">
                                        <Input type="number" step="0.01" min="0" placeholder="Unit Price" value={item.unitPrice}
                                            onChange={(e) => updateLine(idx, 'unitPrice', e.target.value)} />
                                    </div>
                                    <div className="col-span-3">
                                        <Select options={[
                                            { value: 'damaged', label: 'Damaged' },
                                            { value: 'defective', label: 'Defective' },
                                            { value: 'wrong_item', label: 'Wrong item' },
                                            { value: 'expired', label: 'Expired' },
                                            { value: 'quality_issue', label: 'Quality issue' },
                                            { value: 'other', label: 'Other' },
                                        ]}
                                            value={item.reason} onChange={(e) => updateLine(idx, 'reason', e.target.value)} />
                                    </div>
                                    <div className="col-span-1 flex justify-center">
                                        {items.length > 1 && (
                                            <button type="button" onClick={() => removeLine(idx)} className="p-1 text-red-500 hover:bg-red-50 rounded" title="Remove line">
                                                <Trash2 size={15} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                    <Textarea label="Notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
                    <div className="flex justify-between pt-3 border-t">
                        <span className="font-semibold">Total Return Value</span>
                        <span className="font-bold tabular-nums">{fmt(totalValue)}</span>
                    </div>
                </div>
                <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                    <Button variant="outline" onClick={() => { setIsFormOpen(false); setEditingReturn(null); }}>Cancel</Button>
                    <Button variant="primary" onClick={submit} loading={createMutation.isPending || updateMutation.isPending}>
                        {editingReturn ? 'Save Changes' : 'Create Return'}
                    </Button>
                </div>
            </Modal>
        </div>
    );
}