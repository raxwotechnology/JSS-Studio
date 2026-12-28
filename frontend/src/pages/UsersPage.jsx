import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Edit, Trash2, Search, UserCog, ShieldCheck, ShieldOff, Shield, Mail, Phone, Users, X } from 'lucide-react';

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
import UserFormModal from '../features/users/UserFormModal';
import RolesPage from './RolesPage';
import { useUsers, useDeleteUser } from '../features/users/useUsers';
import { ROLES, getRoleConfig } from '../features/users/roleConfig';
import { useAuthStore } from '../store/authStore';
import AdminVerificationModal from '../features/auth/AdminVerificationModal';
import { useAdminVerify } from '../features/auth/useAdminVerify';

export default function UsersPage() {
    const { user: currentUser } = useAuthStore();
    const [searchParams, setSearchParams] = useSearchParams();
    const activeTab = searchParams.get('tab') === 'roles' ? 'roles' : 'users';
    const setActiveTab = (tab) => {
        if (tab === 'roles') setSearchParams({ tab: 'roles' });
        else setSearchParams({});
    };

    const [filters, setFilters] = useState({ search: '', role: '', isActive: '', page: 1, limit: 20 });
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [focusAccess, setFocusAccess] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deactivating, setDeactivating] = useState(null);

    const { data, isLoading } = useUsers(filters);
    const deleteMutation = useDeleteUser();
    const { isVerifyModalOpen, requestAdminVerify, handleVerified, closeVerifyModal } = useAdminVerify();

    const users = data?.data || [];
    const total = data?.total || 0;
    const totalPages = Math.ceil(total / filters.limit);

    const roleOptions = ROLES.map((r) => ({ value: r.value, label: r.label }));

    const columns = [
        {
            key: 'name', label: 'Name',
            render: (r) => (
                <div>
                    <p className="font-medium text-gray-900">
                        {r.firstName} {r.lastName}
                        {r._id === currentUser._id && (
                            <Badge className="ml-2" variant="info">You</Badge>
                        )}
                    </p>
                    <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                        <Mail size={10} /> {r.email}
                    </p>
                    {r.phone && (
                        <p className="text-xs text-gray-500 flex items-center gap-1">
                            <Phone size={10} /> {r.phone}
                        </p>
                    )}
                </div>
            ),
        },
        {
            key: 'role', label: 'Role',
            render: (r) => {
                const cfg = getRoleConfig(r.role);
                return (
                    <div className="flex flex-col items-start gap-1">
                        <span
                            className="inline-block px-2 py-0.5 rounded text-xs font-medium text-white"
                            style={{ backgroundColor: cfg.color }}>
                            {cfg.label}
                        </span>
                        {r.useCustomAccess && r.role !== 'admin' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">
                                <Shield size={10} /> Custom Access ({r.allowedModules?.length || 0})
                            </span>
                        )}
                    </div>
                );
            },
        },
        {
            key: 'isActive', label: 'Status',
            render: (r) => r.isActive
                ? <Badge variant="success"><ShieldCheck size={10} className="inline mr-1" />Active</Badge>
                : <Badge variant="default"><ShieldOff size={10} className="inline mr-1" />Inactive</Badge>,
        },
        {
            key: 'lastLogin', label: 'Last Login',
            render: (r) => r.lastLoginAt
                ? new Date(r.lastLoginAt).toLocaleDateString('en-LK')
                : <span className="text-gray-400 text-xs">Never</span>,
        },
        {
            key: 'createdAt', label: 'Added',
            render: (r) => new Date(r.createdAt).toLocaleDateString('en-LK'),
        },
        {
            key: 'actions', label: 'Actions', width: '140px',
            render: (r) => (
                <div className="flex gap-1">
                    {r.role !== 'admin' && (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                setEditing(r);
                                setFocusAccess(true);
                                setIsFormOpen(true);
                            }}
                            className="p-1.5 text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded"
                            title="Custom Access & Permissions">
                            <Shield size={16} />
                        </button>
                    )}
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            setEditing(r);
                            setFocusAccess(false);
                            setIsFormOpen(true);
                        }}
                        className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded"
                        title="Edit">
                        <Edit size={16} />
                    </button>
                    {r._id !== currentUser._id && (
                        <button
                            onClick={(e) => { e.stopPropagation(); setDeactivating(r); }}
                            className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                            title="Deactivate">
                            <Trash2 size={16} />
                        </button>
                    )}
                </div>
            ),
        },
    ];

    const handleDelete = async () => {
        await deleteMutation.mutateAsync(deactivating._id);
        setDeactivating(null);
    };

    // Summary counts
    const activeCount = users.filter((u) => u.isActive).length;
    const inactiveCount = users.length - activeCount;
    const roleCounts = ROLES.reduce((acc, r) => {
        acc[r.value] = users.filter((u) => u.role === r.value).length;
        return acc;
    }, {});

    const exportSummary = [
        { label: 'Total Staff', value: total },
        { label: 'Active (shown)', value: activeCount },
        { label: 'Inactive (shown)', value: inactiveCount },
        { label: 'Admins (shown)', value: roleCounts.admin || 0 },
    ];
    const exportSections = [{
        title: 'Staff Users',
        headers: ['Name', 'Email', 'Phone', 'Role', 'Access Type', 'Status', 'Last Login', 'Added Date'],
        rows: users.map((r) => [
            `${r.firstName || ''} ${r.lastName || ''}`.trim(),
            r.email || '',
            r.phone || '—',
            getRoleConfig(r.role).label,
            r.useCustomAccess && r.role !== 'admin'
                ? `Custom (${r.allowedModules?.length || 0} modules)`
                : 'Default Role',
            r.isActive ? 'Active' : 'Inactive',
            r.lastLoginAt ? new Date(r.lastLoginAt).toLocaleDateString('en-LK') : 'Never',
            r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-LK') : '—',
        ]),
    }];

    return (
        <div>
            <PageHeader
                title="Staff / Users"
                description="Manage team members, roles, and custom access permissions"
                actions={
                    activeTab === 'users' && (
                        <>
                            <ReportExportButtons
                                title="Staff & Users Report"
                                subtitle={
                                    filters.role
                                        ? `Role: ${getRoleConfig(filters.role).label}`
                                        : filters.isActive === 'true'
                                        ? 'Active Staff'
                                        : filters.isActive === 'false'
                                        ? 'Inactive Staff'
                                        : 'All Staff'
                                }
                                filename="staff-users-report"
                                summary={exportSummary}
                                sections={exportSections}
                                orientation="landscape"
                                disabled={users.length === 0}
                                emptyMessage="No staff records to export"
                            />
                            <Button variant="primary" onClick={() => { setEditing(null); setFocusAccess(false); setIsFormOpen(true); }}>
                                <Plus size={16} className="mr-1.5" /> Add User
                            </Button>
                        </>
                    )
                }
            />

            {/* Tabs: Staff / Users & User Roles */}
            <div className="flex items-center gap-2 border-b border-gray-200 mb-6">
                <button
                    type="button"
                    onClick={() => setActiveTab('users')}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition cursor-pointer ${
                        activeTab === 'users'
                            ? 'border-indigo-600 text-indigo-600'
                            : 'border-transparent text-gray-500 hover:text-gray-800 hover:border-gray-300'
                    }`}
                >
                    <Users size={16} /> Staff / Users
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('roles')}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition cursor-pointer ${
                        activeTab === 'roles'
                            ? 'border-indigo-600 text-indigo-600'
                            : 'border-transparent text-gray-500 hover:text-gray-800 hover:border-gray-300'
                    }`}
                >
                    <ShieldCheck size={16} /> User Roles
                </button>
            </div>

            {activeTab === 'roles' ? (
                <RolesPage embedded onConfigureUsers={() => setActiveTab('users')} />
            ) : (
                <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total Users</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{total}</p>
                    <p className="text-xs opacity-75 mt-0.5">All accounts</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Active</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{activeCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">Enabled users</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-slate-50 text-slate-700 border-slate-200 min-w-0">
                    <p className="text-xs font-medium">Inactive</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{inactiveCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">Disabled users</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-red-50 text-red-700 border-red-200 min-w-0">
                    <p className="text-xs font-medium">Admins</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{roleCounts.admin || 0}</p>
                    <p className="text-xs opacity-75 mt-0.5">Full access</p>
                </div>
            </div>

            <Card>
                <div className="p-4 border-b flex flex-wrap gap-3">
                    <div className="relative flex-1 min-w-[200px]">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input type="text" placeholder="Search by name or email..."
                            className="w-full pl-9 pr-3 py-2 border rounded-lg text-sm"
                            value={filters.search}
                            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))} />
                    </div>
                    <div className="w-48">
                        <Select placeholder="All Roles" options={roleOptions}
                            value={filters.role}
                            onChange={(e) => setFilters((f) => ({ ...f, role: e.target.value, page: 1 }))} />
                    </div>
                    <div className="w-40">
                        <Select placeholder="All"
                            options={[
                                { value: 'true', label: 'Active only' },
                                { value: 'false', label: 'Inactive only' },
                            ]}
                            value={filters.isActive}
                            onChange={(e) => setFilters((f) => ({ ...f, isActive: e.target.value, page: 1 }))} />
                    </div>
                    {(filters.search || filters.role || filters.isActive) && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setFilters({ search: '', role: '', isActive: '', page: 1, limit: 20 })}
                            className="h-[38px]"
                        >
                            <X size={14} className="mr-1" /> Clear
                        </Button>
                    )}
                </div>

                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading users...</div>
                ) : users.length === 0 ? (
                    <EmptyState icon={UserCog} title="No users"
                        description="Add your first team member"
                        action={<Button variant="primary" onClick={() => setIsFormOpen(true)}>
                            <Plus size={16} className="mr-1.5" /> Add User
                        </Button>} />
                ) : (
                    <>
                        <Table columns={columns} data={users} />
                        <Pagination page={filters.page} totalPages={totalPages} total={total}
                            onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))} />
                    </>
                )}
            </Card>
                </>
            )}

            <UserFormModal
                isOpen={isFormOpen}
                onClose={() => { setIsFormOpen(false); setEditing(null); setFocusAccess(false); }}
                user={editing}
                focusAccess={focusAccess}
            />

            <ConfirmDialog
                isOpen={!!deactivating}
                onClose={() => setDeactivating(null)}
                onConfirm={handleDelete}
                title="Deactivate User"
                message={
                    <div>
                        <p className="mb-2">
                            Deactivate <strong>{deactivating?.firstName} {deactivating?.lastName}</strong>?
                        </p>
                        <p className="text-sm text-gray-600">
                            They will no longer be able to log in. Their historical records (orders, approvals) remain intact.
                        </p>
                    </div>
                }
                confirmText="Deactivate"
                variant="danger"
                loading={deleteMutation.isPending}
            />

            <AdminVerificationModal
                isOpen={isVerifyModalOpen}
                onClose={closeVerifyModal}
                onVerified={handleVerified}
            />
        </div>
    );
}