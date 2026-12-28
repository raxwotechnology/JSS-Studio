import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Eye, ShoppingBag, Trash2, Edit, X } from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Select from '../components/ui/Select';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Pagination from '../components/ui/Pagination';
import EmptyState from '../components/ui/EmptyState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import { usePurchaseOrders, useDeletePurchaseOrder } from '../features/purchaseOrders/usePurchaseOrders';
import { useSuppliers } from '../features/suppliers/useSuppliers';
import { useWarehouses } from '../features/warehouses/useWarehouses';
import { useAuthStore } from '../store/authStore';

const statusVariant = {
    draft: 'default',
    pending_approval: 'warning',
    approved: 'info',
    sent: 'info',
    partially_received: 'warning',
    fully_received: 'success',
    closed: 'success',
    cancelled: 'danger',
};

export default function PurchaseOrdersPage() {
    const navigate = useNavigate();
    const { user } = useAuthStore();
    const canCreate = ['admin', 'manager', 'accountant'].includes(user?.role);

    const [filters, setFilters] = useState({
        search: '',
        supplierId: '',
        warehouseId: '',
        status: '',
        startDate: '',
        endDate: '',
        page: 1,
        limit: 10,
    });
    const [deletingPo, setDeletingPo] = useState(null);

    const queryParams = useMemo(() => {
        const p = { page: filters.page, limit: filters.limit };
        if (filters.search.trim()) p.search = filters.search.trim();
        if (filters.supplierId) p.supplierId = filters.supplierId;
        if (filters.warehouseId) p.warehouseId = filters.warehouseId;
        if (filters.status) p.status = filters.status;
        if (filters.startDate) p.startDate = filters.startDate;
        if (filters.endDate) p.endDate = `${filters.endDate}T23:59:59.999Z`;
        return p;
    }, [filters]);

    const { data, isLoading } = usePurchaseOrders(queryParams);
    const { data: suppliersData } = useSuppliers({ limit: 500 });
    const { data: warehousesData } = useWarehouses();
    const deleteMutation = useDeletePurchaseOrder();

    const orders = data?.data || [];
    const total = data?.total || 0;
    const totalPages = data?.totalPages || 1;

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

    const fmt = (n) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(n || 0);
    const fmtDate = (d) => new Date(d).toLocaleDateString('en-LK');

    const columns = [
        { key: 'poNumber', label: 'PO #', width: '110px', render: (r) => <span className="text-xs font-medium text-gray-800 tabular-nums whitespace-nowrap">{r.poNumber}</span> },
        { key: 'poDate', label: 'Date', render: (r) => fmtDate(r.poDate) },
        {
            key: 'supplier', label: 'Supplier',
            render: (r) => (
                <div>
                    <p className="font-medium">{r.supplierSnapshot?.name}</p>
                    <p className="text-xs text-gray-500">{r.supplierSnapshot?.code}</p>
                </div>
            ),
        },
        { key: 'warehouse', label: 'Deliver To', render: (r) => r.deliverTo?.warehouseName || '—' },
        { key: 'items', label: 'Items', render: (r) => r.items?.length || 0 },
        { key: 'grandTotal', label: 'Total', render: (r) => <span className="font-medium">{fmt(r.grandTotal)}</span> },
        {
            key: 'receipt', label: 'Received',
            render: (r) => (
                <div className="flex items-center gap-1.5">
                    <div className="w-16 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                        <div className="h-full bg-primary-500" style={{ width: `${r.receiptCompletionPercent || 0}%` }} />
                    </div>
                    <span className="text-xs">{Math.round(r.receiptCompletionPercent || 0)}%</span>
                </div>
            ),
        },
        { key: 'status', label: 'Status', render: (r) => <Badge variant={statusVariant[r.status]}>{r.status.replace('_', ' ')}</Badge> },
        {
            key: 'actions', label: 'Actions', width: '120px',
            render: (r) => {
                const canEdit = ['draft', 'pending_approval', 'approved', 'sent'].includes(r.status);
                const canDelete = !['partially_received', 'fully_received', 'closed'].includes(r.status) && (r.receiptCompletionPercent || 0) === 0;
                return (
                    <div className="flex gap-1 justify-end">
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); navigate(`/purchase-orders/${r._id}`); }}
                            className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded transition"
                            title="View"
                        >
                            <Eye size={16} />
                        </button>
                        {canEdit && (
                            <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); navigate(`/purchase-orders/${r._id}/edit`); }}
                                className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition"
                                title="Edit"
                            >
                                <Edit size={16} />
                            </button>
                        )}
                        {canDelete && (
                            <button
                                type="button"
                                onClick={(e) => { e.stopPropagation(); setDeletingPo(r); }}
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

    const exportSubtitleParts = [
        filters.supplierId ? `Supplier: ${supplierOptions.find((s) => s.value === filters.supplierId)?.label || ''}` : null,
        filters.warehouseId ? `Warehouse: ${warehouseOptions.find((w) => w.value === filters.warehouseId)?.label || ''}` : null,
        filters.status ? `Status: ${filters.status.replace('_', ' ')}` : 'All Statuses',
        filters.startDate || filters.endDate ? `Period: ${filters.startDate || '...'} to ${filters.endDate || '...'}` : null,
        filters.search ? `Search: "${filters.search}"` : null,
    ].filter(Boolean);

    const exportSummary = [
        { label: 'POs (shown)', value: orders.length },
        { label: 'Total POs', value: total },
        { label: 'Total Value (shown)', value: fmt(orders.reduce((s, o) => s + (o.grandTotal || 0), 0)) },
    ];
    const exportSections = [{
        title: 'Purchase Orders',
        headers: ['PO #', 'Date', 'Supplier', 'Deliver To', 'Items', 'Total (LKR)', 'Received (%)', 'Status'],
        rows: orders.map((r) => [
            r.poNumber || '',
            r.poDate ? fmtDate(r.poDate) : '',
            r.supplierSnapshot?.name || '',
            r.deliverTo?.warehouseName || '—',
            r.items?.length || 0,
            Number(r.grandTotal || 0).toFixed(2),
            Math.round(r.receiptCompletionPercent || 0),
            (r.status || '').replace('_', ' '),
        ]),
    }];

    return (
        <div>
            <PageHeader title="Purchase Orders" description="Buy stock from suppliers"
                actions={
                    <>
                        <ReportExportButtons
                            title="Purchase Orders Report"
                            subtitle={exportSubtitleParts.join(' | ')}
                            filename="purchase-orders-report"
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={orders.length === 0}
                        />
                        {canCreate && (
                            <Button variant="primary" onClick={() => navigate('/purchase-orders/new')}>
                                <Plus size={16} className="mr-1.5" /> New PO
                            </Button>
                        )}
                    </>
                } />

            {/* Overview boxes */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total POs</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{total}</p>
                    <p className="text-xs opacity-75 mt-0.5">Matching filter</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 min-w-0">
                    <p className="text-xs font-medium">Approved / Sent</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">
                        {orders.filter((o) => ['approved', 'sent'].includes(o.status)).length}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">On this page</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Received / Closed</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">
                        {orders.filter((o) => ['partially_received', 'fully_received', 'closed'].includes(o.status)).length}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">On this page</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                    <p className="text-xs font-medium">Total PO Value</p>
                    <p
                        className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate"
                        title={fmt(orders.reduce((s, o) => s + (o.grandTotal || 0), 0))}
                    >
                        {fmt(orders.reduce((s, o) => s + (o.grandTotal || 0), 0))}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">Shown orders</p>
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
                                placeholder="Search by PO number or supplier..."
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
                            Deliver To
                        </label>
                        <Select
                            placeholder="All Warehouses"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={warehouseOptions}
                            value={filters.warehouseId}
                            onChange={(e) => setFilters((f) => ({ ...f, warehouseId: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-44">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Status
                        </label>
                        <Select
                            placeholder="All Statuses"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={[
                                { value: 'draft', label: 'Draft' },
                                { value: 'pending_approval', label: 'Pending Approval' },
                                { value: 'approved', label: 'Approved' },
                                { value: 'sent', label: 'Sent to Supplier' },
                                { value: 'partially_received', label: 'Partially Received' },
                                { value: 'fully_received', label: 'Fully Received' },
                                { value: 'closed', label: 'Closed' },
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
                ) : orders.length === 0 ? (
                    <EmptyState
                        icon={ShoppingBag}
                        title={hasActiveFilters ? 'No matching purchase orders' : 'No purchase orders'}
                        description={hasActiveFilters ? 'Try adjusting or resetting your filters' : 'Create your first PO'}
                        action={
                            hasActiveFilters ? (
                                <Button variant="outline" onClick={resetFilters}>
                                    Reset Filters
                                </Button>
                            ) : (
                                canCreate && (
                                    <Button variant="primary" onClick={() => navigate('/purchase-orders/new')}>
                                        <Plus size={16} className="mr-1.5" /> New PO
                                    </Button>
                                )
                            )
                        }
                    />
                ) : (
                    <>
                        <Table columns={columns} data={orders} onRowClick={(r) => navigate(`/purchase-orders/${r._id}`)} />
                        <Pagination page={filters.page} totalPages={totalPages} total={total}
                            onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))} />
                    </>
                )}
            </Card>

            <ConfirmDialog
                isOpen={!!deletingPo}
                onClose={() => setDeletingPo(null)}
                onConfirm={async () => {
                    await deleteMutation.mutateAsync(deletingPo._id);
                    setDeletingPo(null);
                }}
                title="Delete Purchase Order"
                message={`Delete purchase order "${deletingPo?.poNumber}"?`}
                confirmText="Delete"
                variant="danger"
                loading={deleteMutation.isPending}
            />
        </div>
    );
}