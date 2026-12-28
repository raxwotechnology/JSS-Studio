import { useState, useMemo } from 'react';
import { Eye, Plus, Edit, Trash2, Building2, Search, X } from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import Textarea from '../components/ui/Textarea';
import Select from '../components/ui/Select';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import {
    useDepartments, useCreateDepartment, useUpdateDepartment, useDeleteDepartment,
} from '../features/hr/useHr';

export default function DepartmentsPage() {
    const { data, isLoading } = useDepartments();
    const createMutation = useCreateDepartment();
    const updateMutation = useUpdateDepartment();
    const deleteMutation = useDeleteDepartment();

    const [isOpen, setIsOpen] = useState(false);
    const [isView, setIsView] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [form, setForm] = useState({ code: '', name: '', description: '', parentDepartmentId: '' });
    const [filters, setFilters] = useState({ search: '', parent: '', status: '' });

    const allDepartments = data?.data || [];
    const parentOptions = allDepartments.map((d) => ({ value: d._id, label: d.name }));
    const parentFilterOptions = [
        { value: 'top_level', label: 'Top Level Only' },
        ...parentOptions,
    ];

    const departments = useMemo(() => {
        const q = filters.search.trim().toLowerCase();
        return allDepartments.filter((d) => {
            if (filters.status === 'active' && !d.isActive) return false;
            if (filters.status === 'inactive' && d.isActive) return false;
            if (filters.parent === 'top_level' && d.parentDepartmentId) return false;
            if (
                filters.parent &&
                filters.parent !== 'top_level' &&
                (d.parentDepartmentId?._id || d.parentDepartmentId) !== filters.parent
            ) {
                return false;
            }
            if (q) {
                const mgr = d.managerId ? `${d.managerId.firstName || ''} ${d.managerId.lastName || ''}`.toLowerCase() : '';
                const match =
                    d.code?.toLowerCase().includes(q) ||
                    d.name?.toLowerCase().includes(q) ||
                    d.description?.toLowerCase().includes(q) ||
                    d.parentDepartmentId?.name?.toLowerCase().includes(q) ||
                    mgr.includes(q);
                if (!match) return false;
            }
            return true;
        });
    }, [allDepartments, filters]);

    const hasActiveFilters = Boolean(filters.search || filters.parent || filters.status);
    const activeCount = allDepartments.filter((d) => d.isActive).length;
    const withManagerCount = allDepartments.filter((d) => d.managerId).length;
    const subDeptCount = allDepartments.filter((d) => d.parentDepartmentId).length;

    const openNew = () => {
        setIsView(false);
        setEditing(null);
        setForm({ code: '', name: '', description: '', parentDepartmentId: '' });
        setIsOpen(true);
    };

    const openEdit = (d) => {
        setIsView(false);
        setEditing(d);
        setForm({
            code: d.code, name: d.name, description: d.description || '',
            parentDepartmentId: d.parentDepartmentId?._id || '',
        });
        setIsOpen(true);
    };

    const openView = (d) => {
        setIsView(true);
        setEditing(d);
        setForm({
            code: d.code, name: d.name, description: d.description || '',
            parentDepartmentId: d.parentDepartmentId?._id || '',
        });
        setIsOpen(true);
    };

    const submit = async () => {
        if (!form.code || !form.name) { toast.error('Code and name required'); return; }
        try {
            const payload = { ...form, parentDepartmentId: form.parentDepartmentId || undefined };
            if (editing) await updateMutation.mutateAsync({ id: editing._id, data: payload });
            else await createMutation.mutateAsync(payload);
            setIsOpen(false);
        } catch { }
    };

    const columns = [
        { key: 'code', label: 'Code', render: (r) => <span className="text-xs font-medium text-gray-800 tabular-nums whitespace-nowrap">{r.code}</span> },
        { key: 'name', label: 'Name', render: (r) => <span className="text-[15px] text-gray-900">{r.name}</span> },
        { key: 'parent', label: 'Parent', render: (r) => r.parentDepartmentId?.name || '—' },
        { key: 'manager', label: 'Manager', render: (r) => r.managerId ? `${r.managerId.firstName} ${r.managerId.lastName}` : '—' },
        { key: 'status', label: 'Status', render: (r) => <Badge variant={r.isActive ? 'success' : 'default'}>{r.isActive ? 'Active' : 'Inactive'}</Badge> },
        {
            key: 'actions', label: 'Actions', width: '120px', render: (r) => (
                <div className="flex gap-1">
                    <button type="button" onClick={() => openView(r)} className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded transition" title="View"><Eye size={16} /></button>
                    <button type="button" onClick={() => openEdit(r)} className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition" title="Edit"><Edit size={16} /></button>
                    <button type="button" onClick={() => setDeleting(r)} className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition" title="Delete"><Trash2 size={16} /></button>
                </div>
            )
        },
    ];

    const exportSubtitleParts = [
        filters.parent
            ? `Parent: ${parentFilterOptions.find((o) => o.value === filters.parent)?.label || ''}`
            : 'All Departments',
        filters.status ? `Status: ${filters.status}` : 'All Statuses',
        filters.search ? `Search: "${filters.search}"` : null,
    ].filter(Boolean);

    const exportSummary = [
        { label: 'Total Departments', value: allDepartments.length },
        { label: 'Showing Departments', value: departments.length },
        { label: 'Active', value: departments.filter((d) => d.isActive).length },
        { label: 'Inactive', value: departments.filter((d) => !d.isActive).length },
    ];

    const exportSections = [{
        title: 'Departments',
        headers: ['Code', 'Name', 'Parent', 'Manager', 'Description', 'Status'],
        rows: departments.map((r) => [
            r.code || '',
            r.name || '',
            r.parentDepartmentId?.name || '—',
            r.managerId ? `${r.managerId.firstName || ''} ${r.managerId.lastName || ''}`.trim() : '—',
            r.description || '',
            r.isActive ? 'Active' : 'Inactive',
        ]),
    }];

    return (
        <div>
            <PageHeader
                title="Departments"
                description="Organizational units"
                actions={
                    <>
                        <ReportExportButtons
                            title="Departments Report"
                            subtitle={exportSubtitleParts.join(' | ')}
                            filename="departments-report"
                            summary={exportSummary}
                            sections={exportSections}
                            disabled={departments.length === 0}
                        />
                        <Button variant="primary" onClick={openNew}>
                            <Plus size={16} className="mr-1.5" /> Add Department
                        </Button>
                    </>
                }
            />

            {/* Overview boxes */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total Departments</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{allDepartments.length}</p>
                    <p className="text-xs opacity-75 mt-0.5">All units</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Active</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{activeCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">{allDepartments.length - activeCount} inactive</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                    <p className="text-xs font-medium">With Manager</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{withManagerCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">Assigned head</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 min-w-0">
                    <p className="text-xs font-medium">Sub-Departments</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{subDeptCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">Under parent unit</p>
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
                                placeholder="Search by code, name, parent, or manager..."
                                className="w-full h-[40px] pl-9 pr-3 border border-gray-300 rounded-lg text-[13px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                value={filters.search}
                                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                            />
                        </div>
                    </div>
                    <div className="w-48">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Parent
                        </label>
                        <Select
                            placeholder="All Parents"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={parentFilterOptions}
                            value={filters.parent}
                            onChange={(e) => setFilters((f) => ({ ...f, parent: e.target.value }))}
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
                            onClick={() => setFilters({ search: '', parent: '', status: '' })}
                        >
                            <X size={14} className="mr-1" /> Reset
                        </Button>
                    )}
                </div>

                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading...</div>
                ) : departments.length === 0 ? (
                    <EmptyState
                        icon={Building2}
                        title={hasActiveFilters ? 'No matching departments' : 'No departments'}
                        description={hasActiveFilters ? 'Try adjusting or resetting your filters' : 'Add your first department'}
                        action={
                            hasActiveFilters ? (
                                <Button variant="outline" onClick={() => setFilters({ search: '', parent: '', status: '' })}>
                                    Reset Filters
                                </Button>
                            ) : (
                                <Button variant="primary" onClick={openNew}>Add Department</Button>
                            )
                        }
                    />
                ) : (
                    <Table columns={columns} data={departments} />
                )}
            </Card>

            <Modal isOpen={isOpen} onClose={() => { setIsOpen(false); setIsView(false); }}
                title={editing ? (isView ? 'View Department' : 'Edit Department') : 'New Department'} size="md">
                <div className="p-6 space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <Input disabled={isView} label="Code" required value={form.code}
                            onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} />
                        <Input disabled={isView} label="Name" required value={form.name}
                            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
                    </div>
                    <Select disabled={isView} label="Parent Department (optional)" placeholder="None"
                        options={parentOptions.filter((o) => !editing || o.value !== editing._id)}
                        value={form.parentDepartmentId}
                        onChange={(e) => setForm((f) => ({ ...f, parentDepartmentId: e.target.value }))} />
                    <Textarea disabled={isView} label="Description" rows={2} value={form.description}
                        onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
                </div>
                <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                    <Button variant={isView ? 'primary' : 'outline'} onClick={() => { setIsOpen(false); setIsView(false); }}>
                        {isView ? 'Close' : 'Cancel'}
                    </Button>
                    {!isView && (
                        <Button variant="primary" onClick={submit}
                            loading={createMutation.isPending || updateMutation.isPending}>
                            {editing ? 'Update' : 'Create'}
                        </Button>
                    )}
                </div>
            </Modal>

            <ConfirmDialog isOpen={!!deleting} onClose={() => setDeleting(null)}
                onConfirm={async () => { await deleteMutation.mutateAsync(deleting._id); setDeleting(null); }}
                title="Delete Department" message={`Delete "${deleting?.name}"?`} variant="danger"
                loading={deleteMutation.isPending} />
        </div>
    );
}