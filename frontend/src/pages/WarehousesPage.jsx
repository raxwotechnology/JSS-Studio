import { useState, useMemo } from 'react';
import { Plus, Edit, Trash2, Warehouse, Star, Search, X } from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Select from '../components/ui/Select';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import WarehouseFormModal from '../features/warehouses/WarehouseFormModal';
import { useWarehouses, useDeleteWarehouse } from '../features/warehouses/useWarehouses';
import { useAuthStore } from '../store/authStore';

const typeVariant = {
    main: 'primary',
    branch: 'info',
    transit: 'warning',
    virtual: 'default',
    quarantine: 'warning',
    scrap: 'danger',
};

const typeLabels = {
    main: 'Main',
    branch: 'Branch',
    transit: 'Transit',
    virtual: 'Virtual',
    quarantine: 'Quarantine',
    scrap: 'Scrap',
};

export default function WarehousesPage() {
    const { user } = useAuthStore();
    const canManage = ['admin', 'manager'].includes(user?.role);

    const [filters, setFilters] = useState({
        search: '',
        warehouseId: '',
        type: '',
        status: '',
    });
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);

    const { data, isLoading } = useWarehouses();
    const deleteMutation = useDeleteWarehouse();

    const allWarehouses = data?.data || [];

    const warehouseSelectOptions = useMemo(
        () =>
            allWarehouses.map((w) => ({
                value: w._id,
                label: `${w.name} (${w.warehouseCode})`,
            })),
        [allWarehouses]
    );

    const warehouses = useMemo(() => {
        const q = filters.search.trim().toLowerCase();
        return allWarehouses.filter((w) => {
            if (filters.warehouseId && w._id !== filters.warehouseId) return false;
            if (filters.type && w.type !== filters.type) return false;
            if (filters.status === 'active' && !w.isActive) return false;
            if (filters.status === 'inactive' && w.isActive) return false;
            if (q) {
                const mgr = w.warehouseManager
                    ? `${w.warehouseManager.firstName || ''} ${w.warehouseManager.lastName || ''}`.toLowerCase()
                    : '';
                const match =
                    w.name?.toLowerCase().includes(q) ||
                    w.warehouseCode?.toLowerCase().includes(q) ||
                    w.address?.city?.toLowerCase().includes(q) ||
                    mgr.includes(q);
                if (!match) return false;
            }
            return true;
        });
    }, [allWarehouses, filters]);

    const hasActiveFilters = Boolean(
        filters.search || filters.warehouseId || filters.type || filters.status
    );

    const activeCount = allWarehouses.filter((w) => w.isActive).length;
    const mainAndBranchCount = allWarehouses.filter((w) => w.type === 'main' || w.type === 'branch').length;
    const totalZones = allWarehouses.reduce((sum, w) => sum + (w.zones?.length || 0), 0);

    const columns = [
        {
            key: 'warehouseCode', label: 'Code', width: '110px',
            render: (r) => (
                <div className="flex items-center gap-2">
                    {r.isDefault && <Star size={14} className="text-amber-500 fill-amber-500 shrink-0" title="Default" />}
                    <span className="text-xs font-medium text-gray-700 tabular-nums whitespace-nowrap">{r.warehouseCode}</span>
                </div>
            ),
        },
        {
            key: 'name', label: 'Name',
            render: (r) => (
                <div>
                    <p className="text-[15px] text-gray-900">{r.name}</p>
                    {r.address?.city && <p className="text-xs text-gray-500">{r.address.city}</p>}
                </div>
            ),
        },
        {
            key: 'type', label: 'Type',
            render: (r) => <Badge variant={typeVariant[r.type] || 'default'}>{typeLabels[r.type] || r.type}</Badge>,
        },
        {
            key: 'manager', label: 'Manager',
            render: (r) => r.warehouseManager
                ? `${r.warehouseManager.firstName} ${r.warehouseManager.lastName}`
                : <span className="text-gray-400">—</span>,
        },
        {
            key: 'zones', label: 'Zones',
            render: (r) => <span className="text-sm tabular-nums">{r.zones?.length || 0}</span>,
        },
        {
            key: 'isActive', label: 'Status',
            render: (r) => <Badge variant={r.isActive ? 'success' : 'default'}>{r.isActive ? 'Active' : 'Inactive'}</Badge>,
        },
        {
            key: 'actions', label: 'Actions', width: '100px',
            render: (r) => canManage && (
                <div className="flex gap-1">
                    <button type="button" onClick={() => { setEditing(r); setIsFormOpen(true); }}
                        className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded transition"
                        title="Edit"><Edit size={16} /></button>
                    <button
                        type="button"
                        onClick={() => {
                            if (r.isDefault && allWarehouses.length <= 1) {
                                toast.error('Cannot delete the only remaining warehouse. Create another warehouse first.');
                                return;
                            }
                            setDeleting(r);
                        }}
                        className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition"
                        title="Delete"
                    >
                        <Trash2 size={16} />
                    </button>
                </div>
            ),
        },
    ];

    const handleDelete = async () => {
        await deleteMutation.mutateAsync(deleting._id);
        setDeleting(null);
    };

    const exportSubtitleParts = [
        filters.warehouseId
            ? `Warehouse: ${warehouseSelectOptions.find((o) => o.value === filters.warehouseId)?.label || ''}`
            : 'All Warehouses',
        filters.type ? `Type: ${typeLabels[filters.type] || filters.type}` : 'All Types',
        filters.status ? `Status: ${filters.status}` : 'All Statuses',
        filters.search ? `Search: "${filters.search}"` : null,
    ].filter(Boolean);

    const exportSummary = [
        { label: 'Total Warehouses', value: allWarehouses.length },
        { label: 'Showing Warehouses', value: warehouses.length },
        { label: 'Active', value: warehouses.filter((w) => w.isActive).length },
        { label: 'Total Zones', value: warehouses.reduce((s, w) => s + (w.zones?.length || 0), 0) },
    ];

    const exportSections = [{
        title: 'Warehouses',
        headers: ['Code', 'Name', 'City', 'Type', 'Manager', 'Zones', 'Default', 'Status'],
        rows: warehouses.map((r) => [
            r.warehouseCode || '',
            r.name || '',
            r.address?.city || '—',
            typeLabels[r.type] || r.type || '',
            r.warehouseManager ? `${r.warehouseManager.firstName || ''} ${r.warehouseManager.lastName || ''}`.trim() : '—',
            r.zones?.length || 0,
            r.isDefault ? 'Yes' : 'No',
            r.isActive ? 'Active' : 'Inactive',
        ]),
    }];

    return (
        <div>
            <PageHeader
                title="Warehouses"
                description="Manage your storage locations"
                actions={
                    <>
                        <ReportExportButtons
                            title="Warehouses Report"
                            subtitle={exportSubtitleParts.join(' | ')}
                            filename="warehouses-report"
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={warehouses.length === 0}
                        />
                        {canManage && (
                            <Button variant="primary" onClick={() => { setEditing(null); setIsFormOpen(true); }}>
                                <Plus size={16} className="mr-1.5" /> Add Warehouse
                            </Button>
                        )}
                    </>
                }
            />

            {/* Overview boxes */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total Warehouses</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{allWarehouses.length}</p>
                    <p className="text-xs opacity-75 mt-0.5">All locations</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Active</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{activeCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">{allWarehouses.length - activeCount} inactive</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                    <p className="text-xs font-medium">Main &amp; Branches</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{mainAndBranchCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">Primary sites</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 min-w-0">
                    <p className="text-xs font-medium">Total Zones</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{totalZones}</p>
                    <p className="text-xs opacity-75 mt-0.5">Storage areas</p>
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
                                placeholder="Search by name, code, city, or manager..."
                                className="w-full h-[40px] pl-9 pr-3 border border-gray-300 rounded-lg text-[13px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                value={filters.search}
                                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                            />
                        </div>
                    </div>
                    <div className="w-52">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Warehouse
                        </label>
                        <Select
                            placeholder="All Warehouses"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={warehouseSelectOptions}
                            value={filters.warehouseId}
                            onChange={(e) => setFilters((f) => ({ ...f, warehouseId: e.target.value }))}
                        />
                    </div>
                    <div className="w-40">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Type
                        </label>
                        <Select
                            placeholder="All Types"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={[
                                { value: 'main', label: 'Main' },
                                { value: 'branch', label: 'Branch' },
                                { value: 'transit', label: 'Transit' },
                                { value: 'virtual', label: 'Virtual' },
                                { value: 'quarantine', label: 'Quarantine' },
                                { value: 'scrap', label: 'Scrap' },
                            ]}
                            value={filters.type}
                            onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value }))}
                        />
                    </div>
                    <div className="w-36">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Status
                        </label>
                        <Select
                            placeholder="All Statuses"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={[
                                { value: 'active', label: 'Active' },
                                { value: 'inactive', label: 'Inactive' },
                            ]}
                            value={filters.status}
                            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
                        />
                    </div>
                    {hasActiveFilters && (
                        <Button
                            variant="outline"
                            className="h-[40px] text-[13px] shrink-0"
                            onClick={() => setFilters({ search: '', warehouseId: '', type: '', status: '' })}
                        >
                            <X size={14} className="mr-1" /> Reset
                        </Button>
                    )}
                </div>

                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading...</div>
                ) : warehouses.length === 0 ? (
                    <EmptyState
                        icon={Warehouse}
                        title={hasActiveFilters ? 'No matching warehouses' : 'No warehouses'}
                        description={hasActiveFilters ? 'Try adjusting or resetting your filters' : 'Add warehouses to track stock across locations'}
                        action={
                            hasActiveFilters ? (
                                <Button variant="outline" onClick={() => setFilters({ search: '', warehouseId: '', type: '', status: '' })}>
                                    Reset Filters
                                </Button>
                            ) : (
                                canManage && (
                                    <Button variant="primary" onClick={() => setIsFormOpen(true)}>
                                        <Plus size={16} className="mr-1.5" /> Add Warehouse
                                    </Button>
                                )
                            )
                        }
                    />
                ) : (
                    <Table columns={columns} data={warehouses} />
                )}
            </Card>

            <WarehouseFormModal
                isOpen={isFormOpen}
                onClose={() => { setIsFormOpen(false); setEditing(null); }}
                warehouse={editing}
            />

            <ConfirmDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                onConfirm={handleDelete}
                title="Delete Warehouse"
                message={
                    deleting?.isDefault
                        ? `Delete default warehouse "${deleting?.name}"? Another warehouse will automatically be promoted to Default. Make sure there's no stock left in this warehouse.`
                        : `Delete "${deleting?.name}"? Make sure there's no stock in this warehouse.`
                }
                loading={deleteMutation.isPending}
            />
        </div>
    );
}