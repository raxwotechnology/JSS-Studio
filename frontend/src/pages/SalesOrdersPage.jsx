import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Eye, ShoppingCart, Trash2, Edit, X } from 'lucide-react';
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
import { useSalesOrders, useDeleteSalesOrder } from '../features/salesOrders/useSalesOrders';
import { useUsers } from '../features/users/useUsers';
import { useAuthStore } from '../store/authStore';

const statusVariant = {
    draft: 'default',
    pending_approval: 'warning',
    approved: 'info',
    partially_dispatched: 'info',
    dispatched: 'info',
    partially_delivered: 'info',
    delivered: 'success',
    invoiced: 'success',
    completed: 'success',
    on_hold: 'warning',
    cancelled: 'danger',
};

export default function SalesOrdersPage() {
    const navigate = useNavigate();
    const { user } = useAuthStore();
    const canCreate = ['admin', 'manager', 'sales_manager', 'sales_rep'].includes(user?.role);
    const canDelete = ['admin', 'manager', 'sales_manager'].includes(user?.role);
    const canFilterByRep = user?.role !== 'sales_rep';
    const [deleting, setDeleting] = useState(null);

    const [filters, setFilters] = useState({
        search: '', status: '', salesRepId: '',
        page: 1, limit: 10,
    });

    const { data, isLoading } = useSalesOrders(filters);
    const { data: usersData } = useUsers({ limit: 500 });
    const salesRepOptions = (usersData?.data || []).map((u) => ({
        value: u._id,
        label: `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email,
    }));
    const deleteMutation = useDeleteSalesOrder();
    const orders = data?.data || [];
    const total = data?.total || 0;
    const totalPages = data?.totalPages || 1;

    const fmt = (n) => new Intl.NumberFormat('en-LK', {
        style: 'currency', currency: 'LKR', minimumFractionDigits: 2,
    }).format(n || 0);

    const columns = [
        {
            key: 'orderNumber', label: 'Order #', width: '120px',
            render: (r) => <span className="font-mono text-xs">{r.orderNumber}</span>,
        },
        {
            key: 'orderDate', label: 'Date',
            render: (r) => new Date(r.orderDate).toLocaleDateString('en-LK'),
        },
        {
            key: 'customer', label: 'Customer',
            render: (r) => (
                <div>
                    <p className="font-medium text-gray-900">{r.customerSnapshot?.name}</p>
                    <p className="text-xs text-gray-500">{r.customerSnapshot?.code}</p>
                </div>
            ),
        },
        {
            key: 'itemsCount', label: 'Items',
            render: (r) => <span className="text-sm">{r.items?.length || 0}</span>,
        },
        {
            key: 'grandTotal', label: 'Total',
            render: (r) => <span className="font-medium">{fmt(r.grandTotal)}</span>,
        },
        {
            key: 'salesRep', label: 'Sales Rep',
            render: (r) => r.salesRepId ? `${r.salesRepId.firstName} ${r.salesRepId.lastName}` : '—',
        },
        {
            key: 'status', label: 'Status',
            render: (r) => <Badge variant={statusVariant[r.status]}>{r.status.replace('_', ' ')}</Badge>,
        },
        {
            key: 'actions', label: 'Actions', width: '130px',
            render: (r) => (
                <div className="flex gap-1 justify-end">
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); navigate(`/sales-orders/${r._id}`); }}
                        className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded"
                        title="View"
                    >
                        <Eye size={16} />
                    </button>
                    {canCreate && (
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); navigate(`/sales-orders/${r._id}/edit`); }}
                            className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded"
                            title="Edit"
                        >
                            <Edit size={16} />
                        </button>
                    )}
                    {canDelete && (
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setDeleting(r); }}
                            className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                            title="Delete"
                            disabled={deleteMutation.isPending}
                        >
                            <Trash2 size={16} />
                        </button>
                    )}
                </div>
            ),
        },
    ];

    const selectedRepLabel = salesRepOptions.find((o) => o.value === filters.salesRepId)?.label;
    const subtitleParts = [
        selectedRepLabel ? `Sales Rep: ${selectedRepLabel}` : 'All Sales Reps',
        filters.status ? `Status: ${filters.status.replace('_', ' ')}` : 'All Statuses',
    ];
    const exportSummary = [
        { label: 'Showing Orders', value: orders.length },
        { label: 'Total Orders', value: total },
        {
            label: 'Total Value (shown)',
            value: fmt(orders.reduce((sum, o) => sum + (Number(o.grandTotal) || 0), 0)),
        },
    ];
    const exportSections = [{
        title: 'Sales Orders',
        headers: ['Order #', 'Date', 'Customer', 'Customer Code', 'Items', 'Sales Rep', 'Total (LKR)', 'Status'],
        rows: orders.map((r) => [
            r.orderNumber || '',
            r.orderDate ? new Date(r.orderDate).toLocaleDateString('en-LK') : '',
            r.customerSnapshot?.name || '',
            r.customerSnapshot?.code || '',
            r.items?.length || 0,
            r.salesRepId ? `${r.salesRepId.firstName || ''} ${r.salesRepId.lastName || ''}`.trim() : '',
            Number(r.grandTotal || 0).toFixed(2),
            (r.status || '').replace('_', ' '),
        ]),
    }];

    return (
        <div>
            <PageHeader
                title="Sales Orders"
                description="Manage customer orders"
                actions={
                    <>
                        <ReportExportButtons
                            title="Sales Orders Report"
                            subtitle={subtitleParts.join(' | ')}
                            filename="sales-orders-report"
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={orders.length === 0}
                        />
                        {canCreate && (
                            <>
                                <Button variant="outline" onClick={() => navigate('/pos')}>
                                    <ShoppingCart size={16} className="mr-1.5" /> POS Mode
                                </Button>
                                <Button variant="primary" onClick={() => navigate('/sales-orders/new')}>
                                    <Plus size={16} className="mr-1.5" /> Detailed Order
                                </Button>
                            </>
                        )}
                    </>
                }
            />

            <Card>
                <div className="p-4 border-b border-gray-200 flex flex-wrap gap-3">
                    <div className="relative flex-1 min-w-[200px]">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search by order number, customer or phone..."
                            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 text-sm"
                            value={filters.search}
                            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                        />
                    </div>
                    {canFilterByRep && (
                        <div className="w-48">
                            <Select
                                placeholder="All Sales Reps"
                                options={salesRepOptions}
                                value={filters.salesRepId}
                                onChange={(e) => setFilters((f) => ({ ...f, salesRepId: e.target.value, page: 1 }))}
                            />
                        </div>
                    )}
                    <div className="w-48">
                        <Select
                            placeholder="All Statuses"
                            options={[
                                { value: 'draft', label: 'Draft' },
                                { value: 'pending_approval', label: 'Pending Approval' },
                                { value: 'approved', label: 'Approved' },
                                { value: 'dispatched', label: 'Dispatched' },
                                { value: 'delivered', label: 'Delivered' },
                                { value: 'completed', label: 'Completed' },
                                { value: 'on_hold', label: 'On Hold' },
                                { value: 'cancelled', label: 'Cancelled' },
                            ]}
                            value={filters.status}
                            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
                        />
                    </div>
                    {(filters.search || filters.status || filters.salesRepId) && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setFilters({ search: '', status: '', salesRepId: '', page: 1, limit: 10 })}
                            className="h-[38px]"
                        >
                            <X size={14} className="mr-1" /> Clear
                        </Button>
                    )}
                </div>

                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading orders...</div>
                ) : orders.length === 0 ? (
                    <EmptyState
                        icon={ShoppingCart}
                        title="No orders yet"
                        description="Create your first sales order"
                        action={canCreate && (
                            <Button variant="primary" onClick={() => navigate('/sales-orders/new')}>
                                <Plus size={16} className="mr-1.5" /> New Order
                            </Button>
                        )}
                    />
                ) : (
                    <>
                        <Table columns={columns} data={orders} onRowClick={(r) => navigate(`/sales-orders/${r._id}`)} />
                        <Pagination
                            page={filters.page}
                            totalPages={totalPages}
                            total={total}
                            onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))}
                        />
                    </>
                )}
            </Card>

            <ConfirmDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                onConfirm={async () => {
                    await deleteMutation.mutateAsync(deleting._id);
                    setDeleting(null);
                }}
                title="Delete Sales Order"
                message={
                    deleting && !['draft', 'pending_approval'].includes(deleting.status)
                        ? `Delete sales order ${deleting.orderNumber}? Note: This order is currently '${deleting.status.replace('_', ' ')}'. Linked invoices or stock movements will remain intact.`
                        : `Delete sales order ${deleting?.orderNumber}?`
                }
                variant="danger"
                loading={deleteMutation.isPending}
            />
        </div>
    );
}