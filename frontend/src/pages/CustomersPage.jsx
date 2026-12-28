import { useState } from 'react';
import { Eye, Plus, Search, Edit, Trash2, Users, AlertTriangle, Ban, CheckCircle, X } from 'lucide-react';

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
import CustomerFormModal from '../features/customers/CustomerFormModal';
import CustomerViewModal from '../features/customers/CustomerViewModal';
import {
    useCustomers, useDeleteCustomer, useToggleCreditHold,
} from '../features/customers/useCustomers';
import { useWarehouses } from '../features/warehouses/useWarehouses';
import { useAuthStore } from '../store/authStore';

const statusVariant = {
    active: 'success',
    inactive: 'default',
    prospect: 'info',
    on_hold: 'warning',
    blacklisted: 'danger',
};

export default function CustomersPage() {
    const { user } = useAuthStore();
    const canManage = ['admin', 'manager', 'sales_manager', 'sales_rep'].includes(user?.role);
    const canDelete = ['admin', 'manager'].includes(user?.role);
    const canHoldCredit = ['admin', 'manager', 'accountant'].includes(user?.role);

    const defaultFilters = {
        search: '',
        branchId: '',
        status: '',
        customerType: '',
        paymentTermsType: '',
        page: 1,
        limit: 10,
    };
    const [filters, setFilters] = useState(defaultFilters);
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [viewingId, setViewingId] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [togglingHold, setTogglingHold] = useState(null);
    const [holdReason, setHoldReason] = useState('');

    const apiFilters = {
        search: filters.search || undefined,
        branchId: filters.branchId || undefined,
        status: filters.status || undefined,
        customerType: filters.customerType || undefined,
        paymentTermsType: filters.paymentTermsType || undefined,
        page: filters.page,
        limit: filters.limit,
    };

    const { data, isLoading } = useCustomers(apiFilters);
    const { data: warehousesData } = useWarehouses();
    const deleteMutation = useDeleteCustomer();
    const holdMutation = useToggleCreditHold();

    const branchOptions = (warehousesData?.data || []).map((w) => ({
        value: w._id,
        label: w.name,
    }));

    const hasActiveFilters = Boolean(
        filters.search ||
        filters.branchId ||
        filters.status ||
        filters.customerType ||
        filters.paymentTermsType
    );

    const customers = data?.data || [];
    const total = data?.total || 0;
    const totalPages = data?.totalPages || 1;

    const formatMoney = (n) => new Intl.NumberFormat('en-LK').format(n || 0);
    const formatDate = (d) =>
        d
            ? new Date(d).toLocaleDateString('en-LK', {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
              })
            : null;
    const getLastVisitDate = (r) => {
        if (r.lastVisit !== undefined) return r.lastVisit;
        const dates = [r.analytics?.lastOrderDate, r.analytics?.lastPaymentDate]
            .filter(Boolean)
            .map((d) => new Date(d))
            .filter((d) => !Number.isNaN(d.getTime()));
        if (dates.length === 0) return null;
        return new Date(Math.max(...dates.map((d) => d.getTime())));
    };

    const columns = [
        {
            key: 'displayName', label: 'Customer',
            render: (r) => (
                <p className="text-[15px] font-normal text-gray-900 flex items-center gap-2 whitespace-nowrap">
                    {r.displayName}
                    {r.creditStatus?.onCreditHold && (
                        <span title="On credit hold"><Ban size={15} className="text-red-500" /></span>
                    )}
                    {r.creditStatus?.isOverdue && (
                        <span title="Overdue"><AlertTriangle size={15} className="text-amber-500" /></span>
                    )}
                </p>
            ),
        },
        {
            key: 'contact', label: 'Contact',
            render: (r) => {
                const phone = r.primaryContact?.phone || r.primaryContact?.mobile;
                return phone
                    ? <span className="text-sm text-gray-800 whitespace-nowrap">{phone}</span>
                    : <span className="text-sm text-gray-400">—</span>;
            },
        },
        {
            key: 'email', label: 'Email',
            render: (r) => (
                r.primaryContact?.email
                    ? <span className="text-sm text-gray-800 whitespace-nowrap">{r.primaryContact.email}</span>
                    : <span className="text-sm text-gray-400">—</span>
            ),
        },
        {
            key: 'address', label: 'Address',
            render: (r) => {
                const addr = r.billingAddress;
                const hasStreetOrCity = addr?.line1 || addr?.line2 || addr?.city || addr?.postalCode;
                if (!hasStreetOrCity) return <span className="text-sm text-gray-400">—</span>;
                const line = [addr.line1, addr.line2, addr.city, addr.postalCode, addr.country]
                    .filter(Boolean)
                    .join(', ');
                return (
                    <span className="text-sm text-gray-800 block max-w-[220px] leading-snug" title={line}>
                        {line}
                    </span>
                );
            },
        },
        {
            key: 'branchId', label: 'Branch',
            render: (r) => (
                r.branchId?.name
                    ? <Badge variant="info">{r.branchId.name}</Badge>
                    : <span className="text-sm text-gray-400">—</span>
            ),
        },
        {
            key: 'createdAt', label: 'Registered',
            render: (r) => {
                const text = formatDate(r.createdAt);
                return text
                    ? <span className="text-sm text-gray-800 whitespace-nowrap">{text}</span>
                    : <span className="text-sm text-gray-400">—</span>;
            },
        },
        {
            key: 'lastVisit', label: 'Last Visit',
            render: (r) => {
                const text = formatDate(getLastVisitDate(r));
                return text
                    ? <span className="text-sm text-gray-800 whitespace-nowrap">{text}</span>
                    : <span className="text-sm text-gray-400 whitespace-nowrap">—</span>;
            },
        },
        {
            key: 'creditStatus', label: 'Outstanding',
            render: (r) => {
                const bal = r.creditStatus?.currentBalance || 0;
                if (bal === 0) return <span className="text-gray-400 text-sm">—</span>;
                return (
                    <span className={`text-sm font-semibold ${r.creditStatus.isOverdue ? 'text-red-600' : 'text-gray-900'}`}>
                        LKR {formatMoney(bal)}
                    </span>
                );
            },
        },
        {
            key: 'status', label: 'Status',
            render: (r) => <Badge variant={statusVariant[r.status]}>{r.status}</Badge>,
        },
        {
            key: 'actions', label: 'Actions', width: '165px',
            render: (r) => (
                <div className="flex gap-1">
                    <button
                        onClick={(e) => { e.stopPropagation(); setViewingId(r._id); }}
                        className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded"
                        title="View Details"
                    >
                        <Eye size={16} />
                    </button>
                    {canHoldCredit && (
                        <button
                            onClick={(e) => { e.stopPropagation(); setTogglingHold(r); setHoldReason(''); }}
                            className="p-1.5 text-gray-500 hover:bg-gray-100 rounded"
                            title={r.creditStatus?.onCreditHold ? 'Remove credit hold' : 'Place on credit hold'}
                        >
                            {r.creditStatus?.onCreditHold ? <CheckCircle size={16} className="text-green-600" /> : <Ban size={16} />}
                        </button>
                    )}
                    {canManage && (
                        <button
                            onClick={(e) => { e.stopPropagation(); setEditing(r); setIsFormOpen(true); }}
                            className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded"
                            title="Edit"
                        >
                            <Edit size={16} />
                        </button>
                    )}
                    {canDelete && (
                        <button
                            onClick={(e) => { e.stopPropagation(); setDeleting(r); }}
                            className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                            title="Delete"
                        >
                            <Trash2 size={16} />
                        </button>
                    )}
                </div>
            ),
        },
    ];

    const handleDelete = async () => {
        await deleteMutation.mutateAsync(deleting._id);
        setDeleting(null);
    };

    const handleToggleHold = async () => {
        await holdMutation.mutateAsync({ id: togglingHold._id, reason: holdReason });
        setTogglingHold(null);
    };

    const handleClose = () => {
        setIsFormOpen(false); setEditing(null);
    };

    const exportSummary = [
        { label: 'Showing Customers', value: customers.length },
        { label: 'Total Customers', value: total },
        {
            label: 'Total Outstanding (shown)',
            value: `LKR ${formatMoney(customers.reduce((s, c) => s + (c.creditStatus?.currentBalance || 0), 0))}`,
        },
    ];
    const exportSections = [{
        title: 'Customers',
        headers: ['Customer', 'Company', 'Phone', 'Email', 'Address', 'Branch', 'Registered', 'Last Visit', 'Outstanding (LKR)', 'Status'],
        rows: customers.map((r) => {
            const addr = r.billingAddress;
            const addrText = [addr?.line1, addr?.line2, addr?.city, addr?.postalCode].filter(Boolean).join(', ');
            return [
                r.displayName || '',
                r.companyName || '',
                r.primaryContact?.phone || r.primaryContact?.mobile || '',
                r.primaryContact?.email || '',
                addrText,
                r.branchId?.name || '',
                formatDate(r.createdAt) || '',
                formatDate(getLastVisitDate(r)) || '',
                Number(r.creditStatus?.currentBalance || 0).toFixed(2),
                r.status || '',
            ];
        }),
    }];

    return (
        <div>
            <PageHeader
                title="Customers"
                description="Manage your wholesale customers"
                actions={
                    <>
                        <ReportExportButtons
                            title="Customers Report"
                            subtitle={filters.status ? `Status: ${filters.status}` : 'All Customers'}
                            filename="customers-report"
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={customers.length === 0}
                        />
                        {canManage && (
                            <Button variant="primary" onClick={() => setIsFormOpen(true)}>
                                <Plus size={16} className="mr-1.5" /> Add Customer
                            </Button>
                        )}
                    </>
                }
            />

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total Customers</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{total}</p>
                    <p className="text-xs opacity-75 mt-0.5">All records</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Active</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">
                        {customers.filter((c) => c.status === 'active').length}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">On this page</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 min-w-0">
                    <p className="text-xs font-medium">On Hold / Overdue</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">
                        {customers.filter((c) => c.status === 'on_hold' || c.creditStatus?.onCreditHold || c.creditStatus?.isOverdue).length}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">Need attention</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-red-50 text-red-700 border-red-200 min-w-0">
                    <p className="text-xs font-medium">Total Outstanding</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">
                        LKR {formatMoney(customers.reduce((s, c) => s + (c.creditStatus?.currentBalance || 0), 0))}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">Balance due</p>
                </div>
            </div>

            <Card>
                <div className="p-4 border-b border-gray-200 space-y-3">
                    <div className="flex flex-wrap gap-3">
                        <div className="relative flex-1 min-w-[220px]">
                            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Search by name, company, phone, or email..."
                                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 text-sm"
                                value={filters.search}
                                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                            />
                        </div>
                        <div className="w-40">
                            <Select
                                placeholder="All Branches"
                                selectClassName="text-[13px] py-2"
                                options={branchOptions}
                                value={filters.branchId}
                                onChange={(e) => setFilters((f) => ({ ...f, branchId: e.target.value, page: 1 }))}
                            />
                        </div>
                        <div className="w-36">
                            <Select
                                placeholder="All Statuses"
                                selectClassName="text-[13px] py-2"
                                options={[
                                    { value: 'active', label: 'Active' },
                                    { value: 'prospect', label: 'Prospect' },
                                    { value: 'on_hold', label: 'On Hold' },
                                    { value: 'inactive', label: 'Inactive' },
                                    { value: 'blacklisted', label: 'Blacklisted' },
                                ]}
                                value={filters.status}
                                onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
                            />
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <div className="w-36">
                            <Select
                                placeholder="All Types"
                                selectClassName="text-[13px] py-2"
                                options={[
                                    { value: 'individual', label: 'Individual' },
                                    { value: 'company', label: 'Company' },
                                ]}
                                value={filters.customerType}
                                onChange={(e) => setFilters((f) => ({ ...f, customerType: e.target.value, page: 1 }))}
                            />
                        </div>
                        <div className="w-36">
                            <Select
                                placeholder="All Terms"
                                selectClassName="text-[13px] py-2"
                                options={[
                                    { value: 'cod', label: 'COD' },
                                    { value: 'advance', label: 'Advance' },
                                    { value: 'credit', label: 'Credit' },
                                ]}
                                value={filters.paymentTermsType}
                                onChange={(e) => setFilters((f) => ({ ...f, paymentTermsType: e.target.value, page: 1 }))}
                            />
                        </div>
                        {hasActiveFilters && (
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setFilters(defaultFilters)}
                            >
                                <X size={14} className="mr-1" /> Clear Filters
                            </Button>
                        )}
                    </div>
                </div>

                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading customers...</div>
                ) : customers.length === 0 ? (
                    <EmptyState
                        icon={Users}
                        title="No customers found"
                        description={filters.search || filters.status ? 'Try adjusting filters' : 'Add your first customer to get started'}
                        action={canManage && !filters.search && (
                            <Button variant="primary" onClick={() => setIsFormOpen(true)}>
                                <Plus size={16} className="mr-1.5" /> Add Customer
                            </Button>
                        )}
                    />
                ) : (
                    <>
                        <Table columns={columns} data={customers} />
                        <Pagination
                            page={filters.page}
                            totalPages={totalPages}
                            total={total}
                            onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))}
                        />
                    </>
                )}
            </Card>

            <CustomerFormModal isOpen={isFormOpen} onClose={handleClose} customer={editing} />

            <CustomerViewModal
                isOpen={!!viewingId}
                onClose={() => setViewingId(null)}
                customerId={viewingId}
                canManage={canManage}
                onEdit={(c) => {
                    setViewingId(null);
                    setEditing(c);
                    setIsFormOpen(true);
                }}
            />

            <ConfirmDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                onConfirm={handleDelete}
                title="Delete Customer"
                message={`Delete "${deleting?.displayName}"? This is a soft delete.`}
                confirmText="Delete"
                variant="danger"
                loading={deleteMutation.isPending}
            />

            <ConfirmDialog
                isOpen={!!togglingHold}
                onClose={() => setTogglingHold(null)}
                onConfirm={handleToggleHold}
                title={togglingHold?.creditStatus?.onCreditHold ? 'Remove Credit Hold' : 'Place on Credit Hold'}
                message={
                    togglingHold?.creditStatus?.onCreditHold
                        ? `Remove credit hold for "${togglingHold?.displayName}"? They will be able to place orders again.`
                        : (
                            <div>
                                <p className="mb-3">Place "{togglingHold?.displayName}" on credit hold?</p>
                                <input
                                    type="text"
                                    placeholder="Reason (required)"
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                                    value={holdReason}
                                    onChange={(e) => setHoldReason(e.target.value)}
                                />
                            </div>
                        )
                }
                confirmText={togglingHold?.creditStatus?.onCreditHold ? 'Remove Hold' : 'Place Hold'}
                variant={togglingHold?.creditStatus?.onCreditHold ? 'primary' : 'danger'}
                loading={holdMutation.isPending}
            />
        </div>
    );
}