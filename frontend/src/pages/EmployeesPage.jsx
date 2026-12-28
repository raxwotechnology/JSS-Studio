import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Eye, Edit, Trash2, Users, Mail, Phone, X } from 'lucide-react';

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
import { useEmployees, useDepartments, useDeleteEmployee } from '../features/hr/useHr';

const statusVariant = {
    active: 'success', on_leave: 'warning', probation: 'info',
    suspended: 'danger', terminated: 'default', resigned: 'default', retired: 'default',
};

export default function EmployeesPage() {
    const navigate = useNavigate();
    const [filters, setFilters] = useState({
        search: '',
        departmentId: '',
        status: 'active',
        startDate: '',
        endDate: '',
        page: 1,
        limit: 20,
    });
    const [deleting, setDeleting] = useState(null);

    const hasDateFilter = Boolean(filters.startDate || filters.endDate);
    const hasFilters = Boolean(filters.search || filters.departmentId || filters.status !== 'active' || hasDateFilter);

    const queryFilters = useMemo(
        () => ({
            search: filters.search || undefined,
            departmentId: filters.departmentId || undefined,
            status: filters.status || undefined,
            page: hasDateFilter ? 1 : filters.page,
            limit: hasDateFilter ? 1000 : filters.limit,
        }),
        [filters.search, filters.departmentId, filters.status, filters.page, filters.limit, hasDateFilter]
    );

    const { data, isLoading } = useEmployees(queryFilters);
    const { data: deptsData } = useDepartments();
    const deleteMutation = useDeleteEmployee();

    const rawEmployees = data?.data || [];
    const employees = useMemo(() => {
        if (!hasDateFilter) return rawEmployees;
        return rawEmployees.filter((e) => {
            if (!e.dateOfJoining) return false;
            const joined = new Date(e.dateOfJoining);
            if (filters.startDate && joined < new Date(`${filters.startDate}T00:00:00`)) return false;
            if (filters.endDate && joined > new Date(`${filters.endDate}T23:59:59.999`)) return false;
            return true;
        });
    }, [rawEmployees, filters.startDate, filters.endDate, hasDateFilter]);

    const total = hasDateFilter ? employees.length : (data?.total ?? employees.length);
    const depts = deptsData?.data || [];
    const deptOptions = depts.map((d) => ({ value: d._id, label: d.name }));

    const activeCount = employees.filter((e) => e.status === 'active').length;
    const leaveOrProbationCount = employees.filter((e) => ['on_leave', 'probation'].includes(e.status)).length;
    const permanentCount = employees.filter((e) => e.employmentType === 'permanent').length;

    const columns = [
        { key: 'employeeCode', label: 'ID', width: '100px', render: (r) => <span className="text-xs font-medium text-gray-800 tabular-nums whitespace-nowrap">{r.employeeCode}</span> },
        {
            key: 'name', label: 'Name',
            render: (r) => (
                <div>
                    <p className="font-medium">{r.firstName} {r.lastName}</p>
                    <p className="text-xs text-gray-500">
                        {r.email && <span className="inline-flex items-center gap-1 mr-2"><Mail size={10} />{r.email}</span>}
                        {r.phone && <span className="inline-flex items-center gap-1"><Phone size={10} />{r.phone}</span>}
                    </p>
                </div>
            ),
        },
        { key: 'department', label: 'Department', render: (r) => r.departmentId?.name || '—' },
        { key: 'designation', label: 'Designation', render: (r) => r.designationId?.name || '—' },
        { key: 'employmentType', label: 'Type', render: (r) => <Badge>{r.employmentType?.replace(/_/g, ' ')}</Badge> },
        { key: 'dateOfJoining', label: 'Joined', render: (r) => r.dateOfJoining ? new Date(r.dateOfJoining).toLocaleDateString('en-LK') : '—' },
        { key: 'status', label: 'Status', render: (r) => <Badge variant={statusVariant[r.status]}>{r.status?.replace(/_/g, ' ')}</Badge> },
        {
            key: 'actions', label: 'Actions', width: '120px', render: (r) => (
                <div className="flex gap-1 justify-end">
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); navigate(`/employees/${r._id}`); }}
                        className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded transition"
                        title="View"
                    >
                        <Eye size={16} />
                    </button>
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); navigate(`/employees/${r._id}/edit`); }}
                        className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition"
                        title="Edit"
                    >
                        <Edit size={16} />
                    </button>
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setDeleting(r); }}
                        className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition"
                        title="Delete"
                    >
                        <Trash2 size={16} />
                    </button>
                </div>
            )
        },
    ];

    const exportSummary = [
        { label: 'Total Employees (shown)', value: employees.length },
        { label: 'Total Records', value: data?.total ?? employees.length },
        { label: 'Active (shown)', value: employees.filter((e) => e.status === 'active').length },
    ];
    const exportSections = [{
        title: 'Employees',
        headers: ['Code', 'Name', 'Email', 'Phone', 'Department', 'Designation', 'Type', 'Joined', 'Status'],
        rows: employees.map((e) => [
            e.employeeCode || '',
            `${e.firstName || ''} ${e.lastName || ''}`.trim(),
            e.email || '',
            e.phone || '',
            e.departmentId?.name || '',
            e.designationId?.name || '',
            (e.employmentType || '').replace(/_/g, ' '),
            e.dateOfJoining ? new Date(e.dateOfJoining).toLocaleDateString('en-LK') : '',
            (e.status || '').replace(/_/g, ' '),
        ]),
    }];

    return (
        <div>
            <PageHeader title="Employees" description="All team members and their employment details"
                actions={
                    <>
                        <ReportExportButtons
                            title="Employee Directory Report"
                            subtitle={filters.status ? `Status: ${filters.status.replace(/_/g, ' ')}` : 'All Statuses'}
                            filename="employees-report"
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={employees.length === 0}
                        />
                        <Button variant="primary" onClick={() => navigate('/employees/new')}>
                            <Plus size={16} className="mr-1.5" /> Add Employee
                        </Button>
                    </>
                } />

            {/* Overview boxes */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total Employees</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{total}</p>
                    <p className="text-xs opacity-75 mt-0.5">Matching filter</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Active</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{activeCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">On this page</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 min-w-0">
                    <p className="text-xs font-medium">On Leave / Probation</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{leaveOrProbationCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">On this page</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                    <p className="text-xs font-medium">Permanent Staff</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{permanentCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">On this page</p>
                </div>
            </div>

            <Card>
                <div className="p-4 border-b border-gray-200 flex flex-wrap lg:flex-nowrap gap-2.5 items-end">
                    <div className="flex-1 min-w-[160px]">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">Search</label>
                        <div className="relative">
                            <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Search name, code, email..."
                                className="w-full h-[38px] pl-8 pr-2.5 border border-gray-300 rounded-lg text-[13px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                value={filters.search}
                                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                            />
                        </div>
                    </div>
                    <div className="w-[152px] shrink-0">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">Department</label>
                        <Select
                            placeholder="All Departments"
                            selectClassName="text-[12px] py-1.5 h-[38px]"
                            options={deptOptions}
                            value={filters.departmentId}
                            onChange={(e) => setFilters((f) => ({ ...f, departmentId: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-[132px] shrink-0">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">Status</label>
                        <Select
                            placeholder="All Statuses"
                            selectClassName="text-[12px] py-1.5 h-[38px]"
                            options={[
                                { value: 'active', label: 'Active' },
                                { value: 'on_leave', label: 'On Leave' },
                                { value: 'probation', label: 'Probation' },
                                { value: 'suspended', label: 'Suspended' },
                                { value: 'terminated', label: 'Terminated' },
                                { value: 'resigned', label: 'Resigned' },
                            ]}
                            value={filters.status}
                            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-[130px] shrink-0">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">Joined From</label>
                        <input
                            type="date"
                            className="w-full h-[38px] px-2 border border-gray-300 rounded-lg text-[12px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                            value={filters.startDate}
                            onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-[130px] shrink-0">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">Joined To</label>
                        <input
                            type="date"
                            className="w-full h-[38px] px-2 border border-gray-300 rounded-lg text-[12px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                            value={filters.endDate}
                            onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value, page: 1 }))}
                        />
                    </div>
                    {hasFilters && (
                        <Button
                            variant="outline"
                            size="sm"
                            title="Clear Filters"
                            onClick={() => setFilters({ search: '', departmentId: '', status: 'active', startDate: '', endDate: '', page: 1, limit: 20 })}
                            className="h-[38px] px-2.5 shrink-0 text-red-600 border-red-200 hover:bg-red-50"
                        >
                            <X size={14} />
                        </Button>
                    )}
                </div>

                {isLoading ? <div className="py-16 text-center text-gray-500">Loading...</div>
                    : employees.length === 0 ? <EmptyState icon={Users} title="No employees" description={hasFilters ? 'No employees match the selected filters' : 'Add your first employee'}
                        action={hasFilters
                            ? <Button variant="outline" onClick={() => setFilters({ search: '', departmentId: '', status: 'active', startDate: '', endDate: '', page: 1, limit: 20 })}>Reset Filters</Button>
                            : <Button variant="primary" onClick={() => navigate('/employees/new')}>Add Employee</Button>} />
                        : <>
                            <Table columns={columns} data={employees} onRowClick={(r) => navigate(`/employees/${r._id}`)} />
                            {!hasDateFilter && (
                                <Pagination page={filters.page} totalPages={data?.totalPages || 1} total={total}
                                    onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))} />
                            )}
                        </>}
            </Card>

            <ConfirmDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                onConfirm={async () => {
                    await deleteMutation.mutateAsync(deleting._id);
                    setDeleting(null);
                }}
                title="Delete / Terminate Employee"
                message={`Are you sure you want to remove "${deleting?.firstName || ''} ${deleting?.lastName || ''}" (${deleting?.employeeCode || ''})?`}
                confirmText="Delete"
                variant="danger"
                loading={deleteMutation.isPending}
            />
        </div>
    );
}