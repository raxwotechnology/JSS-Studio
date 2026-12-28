import { useState } from 'react';
import { Eye, Plus, Edit, Trash2, Search, Truck, Banknote, AlertTriangle, X } from 'lucide-react';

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
import SupplierFormModal from '../features/suppliers/SupplierFormModal';
import SupplierViewModal from '../features/suppliers/SupplierViewModal';
import SupplierPayModal from '../features/suppliers/SupplierPayModal';
import { useSuppliers, useDeleteSupplier } from '../features/suppliers/useSuppliers';
import { useAuthStore } from '../store/authStore';

const statusVariant = {
    active: 'success',
    inactive: 'default',
    on_hold: 'warning',
    blacklisted: 'danger',
};

const categoryLabels = {
    raw_material: 'Raw Material',
    packaging: 'Packaging',
    services: 'Services',
    equipment: 'Equipment',
    finished_goods: 'Finished Goods',
    multiple: 'Multiple',
};

const formatMoney = (n) =>
    new Intl.NumberFormat('en-LK', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(n || 0);

export default function SuppliersPage() {
    const { user } = useAuthStore();
    const canManage = ['admin', 'manager', 'accountant'].includes(user?.role);
    const canDelete = ['admin', 'manager'].includes(user?.role);

    const [filters, setFilters] = useState({
        search: '',
        category: '',
        status: '',
        page: 1,
        limit: 10,
    });
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [viewing, setViewing] = useState(null); // { id, tab }
    const [paying, setPaying] = useState(null);
    const [returnToViewAfterPay, setReturnToViewAfterPay] = useState(false);

    const { data, isLoading } = useSuppliers(filters);
    const deleteMutation = useDeleteSupplier();

    const suppliers = data?.data || [];
    const total = data?.total || 0;
    const totalPages = data?.totalPages || 1;

    const openView = (supplier, tab = 'outstanding') => {
        setViewing({ id: supplier._id, tab });
    };

    const openPay = (supplier, fromView = false) => {
        setReturnToViewAfterPay(fromView);
        if (fromView) setViewing(null);
        setPaying(supplier);
    };

    const openEdit = (supplier, fromView = false) => {
        if (fromView) setViewing(null);
        setEditing(supplier);
        setIsFormOpen(true);
    };

    const columns = [
        {
            key: 'displayName',
            label: 'Supplier',
            render: (r) => (
                <p className="text-[15px] font-normal text-gray-900 flex items-center gap-2 whitespace-nowrap">
                    {r.displayName}
                    {r.outstandingSummary?.isOverdue && (
                        <span title="Has overdue bills">
                            <AlertTriangle size={15} className="text-red-500" />
                        </span>
                    )}
                </p>
            ),
        },
        {
            key: 'companyName',
            label: 'Company',
            render: (r) =>
                r.companyName ? (
                    <span className="text-sm text-gray-800 whitespace-nowrap">{r.companyName}</span>
                ) : (
                    <span className="text-sm text-gray-400">—</span>
                ),
        },
        {
            key: 'category',
            label: 'Category',
            render: (r) => <Badge className="whitespace-nowrap">{categoryLabels[r.category] || r.category}</Badge>,
        },
        {
            key: 'contact',
            label: 'Contact',
            render: (r) => {
                const phone = r.primaryContact?.phone || r.primaryContact?.mobile;
                return phone
                    ? <span className="text-sm text-gray-800 whitespace-nowrap">{phone}</span>
                    : <span className="text-sm text-gray-400">—</span>;
            },
        },
        {
            key: 'email',
            label: 'Email',
            render: (r) =>
                r.primaryContact?.email ? (
                    <span className="text-sm text-gray-800 whitespace-nowrap">{r.primaryContact.email}</span>
                ) : (
                    <span className="text-sm text-gray-400">—</span>
                ),
        },
        {
            key: 'address',
            label: 'Address',
            render: (r) => {
                const addr = r.billingAddress;
                const shortLine = [addr?.line1, addr?.line2].filter(Boolean).join(', ');
                if (!shortLine) {
                    return <span className="text-sm text-gray-400">—</span>;
                }
                const fullLine = [addr?.line1, addr?.line2, addr?.city, addr?.postalCode, addr?.country]
                    .filter(Boolean)
                    .join(', ');
                return (
                    <span className="text-sm text-gray-800 block max-w-[220px] leading-snug" title={fullLine}>
                        {shortLine}
                    </span>
                );
            },
        },
        {
            key: 'outstanding',
            label: 'Outstanding',
            render: (r) => {
                const bal = r.outstanding ?? r.outstandingSummary?.outstanding ?? 0;
                const unpaidCount = r.outstandingSummary?.unpaidBillsCount || 0;
                const isOverdue = r.outstandingSummary?.isOverdue;

                if (bal <= 0) {
                    return <span className="text-sm text-green-600 font-semibold whitespace-nowrap">LKR 0.00</span>;
                }

                return (
                    <div className="whitespace-nowrap">
                        <p className={`text-sm font-semibold ${isOverdue ? 'text-red-600' : 'text-amber-700'}`}>
                            LKR {formatMoney(bal)}
                        </p>
                        {unpaidCount > 0 && (
                            <p className={`text-xs ${isOverdue ? 'text-red-500' : 'text-gray-600'}`}>
                                {unpaidCount} unpaid bill{unpaidCount === 1 ? '' : 's'}
                            </p>
                        )}
                    </div>
                );
            },
        },
        {
            key: 'status',
            label: 'Status',
            render: (r) => <Badge variant={statusVariant[r.status]}>{r.status}</Badge>,
        },
        {
            key: 'actions',
            label: 'Actions',
            width: '165px',
            render: (r) => {
                const hasOutstanding = (r.outstanding ?? r.outstandingSummary?.outstanding ?? 0) > 0;
                return (
                    <div className="flex items-center gap-1">
                        <button
                            onClick={() => openView(r)}
                            className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded"
                            title="View Details & Outstanding"
                        >
                            <Eye size={16} />
                        </button>
                        {canManage && hasOutstanding && (
                            <button
                                onClick={() => openPay(r)}
                                className="p-1.5 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded"
                                title="Pay Outstanding"
                            >
                                <Banknote size={16} />
                            </button>
                        )}
                        {canManage && (
                            <button
                                onClick={() => openEdit(r)}
                                className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded"
                                title="Edit Supplier"
                            >
                                <Edit size={16} />
                            </button>
                        )}
                        {canDelete && (
                            <button
                                onClick={() => setDeleting(r)}
                                className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                                title="Delete Supplier"
                            >
                                <Trash2 size={16} />
                            </button>
                        )}
                    </div>
                );
            },
        },
    ];

    const exportSummary = [
        { label: 'Showing Suppliers', value: suppliers.length },
        { label: 'Total Suppliers', value: total },
        {
            label: 'Total Outstanding (shown)',
            value: `LKR ${formatMoney(suppliers.reduce((s, r) => s + (r.outstanding ?? r.outstandingSummary?.outstanding ?? 0), 0))}`,
        },
    ];
    const exportSections = [{
        title: 'Suppliers',
        headers: ['Supplier', 'Company', 'Category', 'Phone', 'Email', 'Address', 'Outstanding (LKR)', 'Status'],
        rows: suppliers.map((r) => {
            const addr = r.billingAddress;
            const addrText = [addr?.line1, addr?.line2].filter(Boolean).join(', ');
            return [
                r.displayName || '',
                r.companyName || '',
                categoryLabels[r.category] || r.category || '',
                r.primaryContact?.phone || r.primaryContact?.mobile || '',
                r.primaryContact?.email || '',
                addrText,
                Number(r.outstanding ?? r.outstandingSummary?.outstanding ?? 0).toFixed(2),
                r.status || '',
            ];
        }),
    }];

    return (
        <div>
            <PageHeader
                title="Suppliers"
                description="Manage your suppliers and outstanding balances"
                actions={
                    <>
                        <ReportExportButtons
                            title="Suppliers & Outstanding Report"
                            subtitle={filters.status ? `Status: ${filters.status}` : 'All Suppliers'}
                            filename="suppliers-report"
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={suppliers.length === 0}
                        />
                        {canManage && (
                            <Button
                                variant="primary"
                                onClick={() => {
                                    setEditing(null);
                                    setIsFormOpen(true);
                                }}
                            >
                                <Plus size={16} className="mr-1.5" /> Add Supplier
                            </Button>
                        )}
                    </>
                }
            />

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total Suppliers</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{total}</p>
                    <p className="text-xs opacity-75 mt-0.5">All records</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Active</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">
                        {suppliers.filter((r) => r.status === 'active').length}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">On this page</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-orange-50 text-orange-700 border-orange-200 min-w-0">
                    <p className="text-xs font-medium">With Outstanding</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">
                        {suppliers.filter((r) => (r.outstanding ?? r.outstandingSummary?.outstanding ?? 0) > 0).length}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">Unpaid bills</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-red-50 text-red-700 border-red-200 min-w-0">
                    <p className="text-xs font-medium">Total Outstanding</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">
                        LKR {formatMoney(suppliers.reduce((s, r) => s + (r.outstanding ?? r.outstandingSummary?.outstanding ?? 0), 0))}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">Payable due</p>
                </div>
            </div>

            <Card>
                <div className="p-4 border-b border-gray-200 flex flex-wrap gap-3">
                    <div className="relative flex-1 min-w-[200px]">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search by name, company, phone, or email..."
                            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 text-sm"
                            value={filters.search}
                            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-44">
                        <Select
                            placeholder="All Categories"
                            selectClassName="text-[13px] py-2"
                            options={Object.entries(categoryLabels).map(([v, l]) => ({ value: v, label: l }))}
                            value={filters.category}
                            onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-36">
                        <Select
                            placeholder="All Statuses"
                            selectClassName="text-[13px] py-2"
                            options={[
                                { value: 'active', label: 'Active' },
                                { value: 'on_hold', label: 'On Hold' },
                                { value: 'inactive', label: 'Inactive' },
                                { value: 'blacklisted', label: 'Blacklisted' },
                            ]}
                            value={filters.status}
                            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
                        />
                    </div>
                    {(filters.search || filters.category || filters.status) && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setFilters({ search: '', category: '', status: '', page: 1, limit: 10 })}
                            className="h-[38px]"
                        >
                            <X size={14} className="mr-1" /> Clear
                        </Button>
                    )}
                </div>

                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading...</div>
                ) : suppliers.length === 0 ? (
                    <EmptyState
                        icon={Truck}
                        title="No suppliers"
                        description="Add suppliers to start purchasing"
                        action={
                            canManage && (
                                <Button variant="primary" onClick={() => setIsFormOpen(true)}>
                                    <Plus size={16} className="mr-1.5" /> Add Supplier
                                </Button>
                            )
                        }
                    />
                ) : (
                    <>
                        <Table columns={columns} data={suppliers} />
                        <Pagination
                            page={filters.page}
                            totalPages={totalPages}
                            total={total}
                            onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))}
                        />
                    </>
                )}
            </Card>

            <SupplierFormModal
                isOpen={isFormOpen}
                onClose={() => {
                    setIsFormOpen(false);
                    setEditing(null);
                }}
                supplier={editing}
            />

            <SupplierViewModal
                isOpen={!!viewing}
                onClose={() => setViewing(null)}
                supplierId={viewing?.id}
                initialTab={viewing?.tab || 'outstanding'}
                canManage={canManage}
                onEdit={(sup) => openEdit(sup, true)}
                onPay={(sup) => openPay(sup, true)}
            />

            <SupplierPayModal
                isOpen={!!paying}
                onClose={() => {
                    const prevSupplier = paying;
                    setPaying(null);
                    if (returnToViewAfterPay && prevSupplier) {
                        setReturnToViewAfterPay(false);
                        setViewing({ id: prevSupplier._id, tab: 'outstanding' });
                    }
                }}
                supplier={paying}
                onSuccess={() => {
                    const prevSupplier = paying;
                    setPaying(null);
                    setReturnToViewAfterPay(false);
                    if (prevSupplier) {
                        // Open View on Payment Records tab so user immediately sees their new payment record
                        setViewing({ id: prevSupplier._id, tab: 'payments' });
                    }
                }}
            />

            <ConfirmDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                onConfirm={async () => {
                    await deleteMutation.mutateAsync(deleting._id);
                    setDeleting(null);
                }}
                title="Delete Supplier"
                message={`Delete "${deleting?.displayName}"? This is a soft delete.`}
                loading={deleteMutation.isPending}
            />
        </div>
    );
}
