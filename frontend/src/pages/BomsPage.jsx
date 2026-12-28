import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Edit, Trash2, Search, Workflow, Eye, X } from 'lucide-react';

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

import { useBoms, useDeleteBom } from '../features/boms/useBoms';
import { useAuthStore } from '../store/authStore';

const statusVariant = {
    draft: 'default', active: 'success', inactive: 'warning', archived: 'default',
};

export default function BomsPage() {
    const navigate = useNavigate();
    const { user } = useAuthStore();
    const canManage = ['admin', 'manager', 'production_staff'].includes(user?.role);

    const [filters, setFilters] = useState({ search: '', status: '', page: 1, limit: 15 });
    const [deleting, setDeleting] = useState(null);

    const { data, isLoading } = useBoms(filters);
    const deleteMutation = useDeleteBom();

    const boms = data?.data || [];
    const total = data?.total || 0;
    const totalPages = data?.totalPages || 1;

    const fmt = (n) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(n || 0);

    const columns = [
        { key: 'bomCode', label: 'BOM #', width: '110px', render: (r) => <span className="text-xs font-medium text-gray-800 tabular-nums whitespace-nowrap">{r.bomCode}</span> },
        {
            key: 'name', label: 'Recipe Name',
            render: (r) => (
                <div>
                    <p className="font-medium">{r.name}</p>
                    <p className="text-xs text-gray-500">v{r.version}</p>
                </div>
            ),
        },
        {
            key: 'finishedProduct', label: 'Produces',
            render: (r) => (
                <div>
                    <p className="text-sm font-medium">{r.finishedProductName}</p>
                    <p className="text-xs text-gray-500">
                        {r.outputQuantity} {r.outputUnitOfMeasure}
                    </p>
                </div>
            ),
        },
        {
            key: 'components', label: 'Components',
            render: (r) => <span className="text-sm">{r.components?.length || 0}</span>,
        },
        { key: 'costPerUnit', label: 'Cost/Unit', render: (r) => fmt(r.costPerUnit) },
        {
            key: 'isDefault', label: 'Default',
            render: (r) => r.isDefault
                ? <Badge variant="info">Default</Badge>
                : <span className="text-gray-400">—</span>,
        },
        { key: 'status', label: 'Status', render: (r) => <Badge variant={statusVariant[r.status]}>{r.status}</Badge> },
        {
            key: 'actions', label: 'Actions', width: '120px',
            render: (r) => (
                <div className="flex gap-1">
                    <button type="button" onClick={(e) => { e.stopPropagation(); navigate(`/boms/${r._id}`); }}
                        className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded transition" title="View">
                        <Eye size={16} />
                    </button>
                    {canManage && (
                        <>
                            <button type="button" onClick={(e) => { e.stopPropagation(); navigate(`/boms/${r._id}/edit`); }}
                                className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition" title="Edit">
                                <Edit size={16} />
                            </button>
                            <button type="button" onClick={(e) => { e.stopPropagation(); setDeleting(r); }}
                                className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition" title="Archive">
                                <Trash2 size={16} />
                            </button>
                        </>
                    )}
                </div>
            ),
        },
    ];

    const exportSummary = [
        { label: 'Total BOMs', value: total },
        { label: 'Active (shown)', value: boms.filter((b) => b.status === 'active').length },
        { label: 'Default Recipes', value: boms.filter((b) => b.isDefault).length },
        { label: 'Avg. Cost / Unit', value: fmt(boms.length > 0 ? boms.reduce((s, b) => s + (Number(b.costPerUnit) || 0), 0) / boms.length : 0) },
    ];
    const exportSections = [{
        title: 'Bills of Materials',
        headers: ['BOM #', 'Recipe Name', 'Version', 'Produces', 'Output Qty', 'Components', 'Cost/Unit (LKR)', 'Default', 'Status'],
        rows: boms.map((b) => [
            b.bomCode || '',
            b.name || '',
            `v${b.version || '1.0'}`,
            b.finishedProductName || '',
            `${b.outputQuantity || 0} ${b.outputUnitOfMeasure || ''}`.trim(),
            b.components?.length || 0,
            Number(b.costPerUnit || 0).toFixed(2),
            b.isDefault ? 'Yes' : 'No',
            b.status || '',
        ]),
    }];

    return (
        <div>
            <PageHeader title="Bills of Materials (BOM)"
                description="Recipes that define how finished products are made from raw materials"
                actions={
                    <>
                        <ReportExportButtons
                            title="Bills of Materials (BOM) Report"
                            subtitle={filters.status ? `Status: ${filters.status}` : 'All Recipes'}
                            filename="boms-report"
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={boms.length === 0}
                        />
                        {canManage && (
                            <Button variant="primary" onClick={() => navigate('/boms/new')}>
                                <Plus size={16} className="mr-1.5" /> New BOM
                            </Button>
                        )}
                    </>
                }
            />

            {/* Overview boxes */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total BOMs</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{total}</p>
                    <p className="text-xs opacity-75 mt-0.5">All recipes</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Active</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">
                        {boms.filter((b) => b.status === 'active').length}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">On this page</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                    <p className="text-xs font-medium">Default Recipes</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">
                        {boms.filter((b) => b.isDefault).length}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">Primary BOMs</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 min-w-0">
                    <p className="text-xs font-medium">Avg. Cost / Unit</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">
                        {fmt(boms.length > 0 ? boms.reduce((s, b) => s + (Number(b.costPerUnit) || 0), 0) / boms.length : 0)}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">Shown recipes</p>
                </div>
            </div>

            <Card>
                <div className="p-4 border-b flex flex-wrap gap-3">
                    <div className="relative flex-1 min-w-[200px]">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input type="text" placeholder="Search BOM or product..."
                            className="w-full pl-9 pr-3 py-2 border rounded-lg text-sm"
                            value={filters.search}
                            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))} />
                    </div>
                    <div className="w-48">
                        <Select placeholder="All Statuses"
                            options={[
                                { value: 'active', label: 'Active' },
                                { value: 'draft', label: 'Draft' },
                                { value: 'inactive', label: 'Inactive' },
                                { value: 'archived', label: 'Archived' },
                            ]}
                            value={filters.status}
                            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))} />
                    </div>
                    {(filters.search || filters.status) && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setFilters({ search: '', status: '', page: 1, limit: 15 })}
                            className="h-[38px]"
                        >
                            <X size={14} className="mr-1" /> Clear
                        </Button>
                    )}
                </div>

                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading...</div>
                ) : boms.length === 0 ? (
                    <EmptyState icon={Workflow} title="No BOMs yet"
                        description="Create your first recipe to manufacture products"
                        action={canManage && <Button variant="primary" onClick={() => navigate('/boms/new')}>
                            <Plus size={16} className="mr-1.5" /> New BOM
                        </Button>} />
                ) : (
                    <>
                        <Table columns={columns} data={boms} onRowClick={(r) => navigate(`/boms/${r._id}`)} />
                        <Pagination page={filters.page} totalPages={totalPages} total={total}
                            onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))} />
                    </>
                )}
            </Card>

            <ConfirmDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                onConfirm={async () => { await deleteMutation.mutateAsync(deleting._id); setDeleting(null); }}
                title="Archive BOM"
                message={`Archive "${deleting?.name}"? Production orders using this BOM will still work.`}
                loading={deleteMutation.isPending}
            />
        </div>
    );
}