import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    Plus,
    Edit2,
    Trash2,
    ShieldCheck,
    RefreshCw,
    CheckCircle2,
    Users,
    Building2,
    UserCheck,
    CalendarDays,
} from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import EmptyState from '../components/ui/EmptyState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { useDepartments, useEmployees } from '../features/hr/useHr';
import { useAuthStore } from '../store/authStore';
import api from '../api/axios';

const EMPLOYMENT_TYPES = [
    { value: 'all', label: 'All Employment Types' },
    { value: 'permanent', label: 'Permanent' },
    { value: 'probation', label: 'Probation' },
    { value: 'contract', label: 'Contract' },
    { value: 'intern', label: 'Intern' },
    { value: 'part_time', label: 'Part Time' },
    { value: 'consultant', label: 'Consultant' },
];

const DEFAULT_FORM = {
    name: '',
    scope: 'all', // 'all' | 'employmentType' | 'department' | 'employee'
    employmentType: 'all',
    departmentId: '',
    employeeId: '',
    quotas: {
        annual: 14,
        sick: 7,
        casual: 7,
        half_day: 12,
        short_leave: 24,
        unpaid: 0,
        maternity: 84,
        paternity: 3,
    },
    excessLeaveDeduction: true,
    unusedLeaveEncashment: false,
    isDefault: false,
    isActive: true,
};

const getPolicyScopeLabel = (p) => {
    if (p.employeeId) {
        const name =
            typeof p.employeeId === 'object'
                ? `${p.employeeId.firstName || ''} ${p.employeeId.lastName || ''}`.trim()
                : 'Employee';
        return { label: `Employee: ${name}`, icon: UserCheck };
    }
    if (p.departmentId) {
        const deptName = typeof p.departmentId === 'object' ? p.departmentId.name : 'Department';
        const suffix = p.employmentType && p.employmentType !== 'all' ? ` (${p.employmentType})` : '';
        return { label: `Dept: ${deptName}${suffix}`, icon: Building2 };
    }
    if (p.employmentType && p.employmentType !== 'all') {
        const found = EMPLOYMENT_TYPES.find((t) => t.value === p.employmentType);
        return { label: found?.label || p.employmentType, icon: Users };
    }
    return { label: 'All Employees', icon: Users };
};

export default function LeavePoliciesPage({ embedded = false }) {
    const qc = useQueryClient();
    const { user } = useAuthStore();
    const canManage = ['admin', 'manager'].includes(user?.role);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingPolicy, setEditingPolicy] = useState(null);
    const [deletingPolicy, setDeletingPolicy] = useState(null);
    const [applyingPolicy, setApplyingPolicy] = useState(null);
    const [form, setForm] = useState(DEFAULT_FORM);

    const { data: policiesRes, isLoading } = useQuery({
        queryKey: ['hr-leave-policies'],
        queryFn: async () => (await api.get('/hr/leave-policies')).data,
    });
    const { data: deptRes } = useDepartments();
    const { data: empRes } = useEmployees({ status: 'active', limit: 500 });

    const policies = policiesRes?.data || [];
    const deptOptions = (deptRes?.data || []).map((d) => ({ value: d._id, label: d.name }));
    const empOptions = (empRes?.data || []).map((e) => ({
        value: e._id,
        label: `${e.firstName} ${e.lastName} (${e.employeeCode})`,
    }));

    const saveMutation = useMutation({
        mutationFn: async ({ id, payload }) =>
            id
                ? (await api.put(`/hr/leave-policies/${id}`, payload)).data
                : (await api.post('/hr/leave-policies', payload)).data,
        onSuccess: (_, vars) => {
            qc.invalidateQueries({ queryKey: ['hr-leave-policies'] });
            toast.success(vars.id ? 'Leave policy updated' : 'Leave policy created');
            closeModal();
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to save leave policy'),
    });

    const deleteMutation = useMutation({
        mutationFn: async (id) => (await api.delete(`/hr/leave-policies/${id}`)).data,
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['hr-leave-policies'] });
            toast.success('Leave policy deleted');
            setDeletingPolicy(null);
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to delete policy'),
    });

    const applyMutation = useMutation({
        mutationFn: async (policyId) =>
            (await api.post('/hr/leave-policies/apply-balances', { policyId })).data,
        onSuccess: (res) => {
            qc.invalidateQueries({ queryKey: ['employees'] });
            toast.success(res.message || 'Leave balances updated');
            setApplyingPolicy(null);
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to apply policy'),
    });

    const openCreate = () => {
        setEditingPolicy(null);
        setForm({
            ...DEFAULT_FORM,
            quotas: { ...DEFAULT_FORM.quotas },
            isDefault: policies.length === 0,
        });
        setIsModalOpen(true);
    };

    const openEdit = (p) => {
        let scope = 'all';
        if (p.employeeId) scope = 'employee';
        else if (p.departmentId) scope = 'department';
        else if (p.employmentType && p.employmentType !== 'all') scope = 'employmentType';

        setEditingPolicy(p);
        setForm({
            name: p.name || '',
            scope,
            employmentType: p.employmentType || 'all',
            departmentId: p.departmentId?._id || p.departmentId || '',
            employeeId: p.employeeId?._id || p.employeeId || '',
            quotas: {
                annual: p.quotas?.annual ?? 14,
                sick: p.quotas?.sick ?? 7,
                casual: p.quotas?.casual ?? 7,
                half_day: p.quotas?.half_day ?? 12,
                short_leave: p.quotas?.short_leave ?? 24,
                unpaid: p.quotas?.unpaid ?? 0,
                maternity: p.quotas?.maternity ?? 84,
                paternity: p.quotas?.paternity ?? 3,
            },
            excessLeaveDeduction: p.excessLeaveDeduction ?? true,
            unusedLeaveEncashment: p.unusedLeaveEncashment ?? false,
            isDefault: p.isDefault ?? false,
            isActive: p.isActive ?? true,
        });
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setEditingPolicy(null);
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (!form.name.trim()) {
            toast.error('Policy name is required');
            return;
        }
        if (form.scope === 'department' && !form.departmentId) {
            toast.error('Select a department');
            return;
        }
        if (form.scope === 'employee' && !form.employeeId) {
            toast.error('Select an employee');
            return;
        }

        const payload = {
            name: form.name.trim(),
            employmentType:
                form.scope === 'employmentType' || form.scope === 'department'
                    ? form.employmentType
                    : 'all',
            departmentId: form.scope === 'department' ? form.departmentId : null,
            employeeId: form.scope === 'employee' ? form.employeeId : null,
            quotas: {
                annual: Math.max(0, Number(form.quotas.annual) || 0),
                sick: Math.max(0, Number(form.quotas.sick) || 0),
                casual: Math.max(0, Number(form.quotas.casual) || 0),
                half_day: Math.max(0, Number(form.quotas.half_day) || 0),
                short_leave: Math.max(0, Number(form.quotas.short_leave) || 0),
                unpaid: Math.max(0, Number(form.quotas.unpaid) || 0),
                maternity: Math.max(0, Number(form.quotas.maternity) || 0),
                paternity: Math.max(0, Number(form.quotas.paternity) || 0),
            },
            excessLeaveDeduction: form.excessLeaveDeduction,
            unusedLeaveEncashment: form.unusedLeaveEncashment,
            isDefault: form.isDefault,
            isActive: form.isActive,
        };

        saveMutation.mutate({ id: editingPolicy?._id, payload });
    };

    const updateQuota = (key, value) => {
        setForm((f) => ({
            ...f,
            quotas: { ...f.quotas, [key]: value },
        }));
    };

    const defaultPolicy = policies.find((p) => p.isDefault && p.isActive) || policies.find((p) => p.isDefault);
    const deductionEnabledCount = policies.filter((p) => p.excessLeaveDeduction && p.isActive).length;

    return (
        <div className="space-y-6">
            {!embedded ? (
                <PageHeader
                    title="Leave Policies"
                    description="Configure annual leave quotas, payroll deduction rules, and employee/department policies"
                    actions={
                        canManage && (
                            <Button variant="primary" onClick={openCreate}>
                                <Plus size={16} className="mr-1.5" /> New Leave Policy
                            </Button>
                        )
                    }
                />
            ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 className="text-base font-bold text-gray-900">Leave Policies</h3>
                        <p className="text-xs text-gray-500">
                            Configure annual quotas &amp; excess leave payroll deductions.
                        </p>
                    </div>
                    {canManage && (
                        <Button variant="primary" size="sm" onClick={openCreate}>
                            <Plus size={15} className="mr-1.5" /> New Leave Policy
                        </Button>
                    )}
                </div>
            )}

            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card className="p-4 sm:p-5 relative overflow-hidden">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                        Total Policies
                    </p>
                    <p className="text-2xl font-black text-gray-900 mt-1">{policies.length}</p>
                    <p className="text-xs text-gray-500 mt-1">
                        {policies.filter((p) => p.isActive).length} active
                    </p>
                </Card>

                <Card className="p-4 sm:p-5 relative overflow-hidden">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                        Default Policy
                    </p>
                    <p className="text-lg font-extrabold text-[#0F2744] mt-1 truncate">
                        {defaultPolicy ? defaultPolicy.name : 'Not set'}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                        {defaultPolicy
                            ? `Annual: ${defaultPolicy.quotas?.annual ?? 0}d • Sick: ${defaultPolicy.quotas?.sick ?? 0}d • Casual: ${defaultPolicy.quotas?.casual ?? 0}d`
                            : 'Create a default policy for all staff'}
                    </p>
                </Card>

                <Card className="p-4 sm:p-5 relative overflow-hidden">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                        Auto Payroll Deduction
                    </p>
                    <p className="text-2xl font-black text-[#EA6A12] mt-1">{deductionEnabledCount}</p>
                    <p className="text-xs text-gray-500 mt-1">
                        policies deduct excess unpaid leave
                    </p>
                </Card>
            </div>

            {/* Policy Cards */}
            {isLoading ? (
                <Card className="py-14 text-center text-gray-500">Loading leave policies...</Card>
            ) : policies.length === 0 ? (
                <Card>
                    <EmptyState
                        icon={CalendarDays}
                        title="No leave policies yet"
                        description="Create your first leave policy to define annual, sick, and casual leave quotas and payroll deduction rules."
                        action={
                            canManage && (
                                <Button variant="primary" onClick={openCreate}>
                                    <Plus size={16} className="mr-1.5" /> New Leave Policy
                                </Button>
                            )
                        }
                    />
                </Card>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {policies.map((p) => {
                        const scopeInfo = getPolicyScopeLabel(p);
                        const ScopeIcon = scopeInfo.icon;
                        const q = p.quotas || {};
                        return (
                            <Card key={p._id} className="p-5 space-y-4 border border-gray-200 hover:border-primary-300 transition">
                                {/* Header */}
                                <div className="flex items-start justify-between gap-3">
                                    <div className="space-y-1.5 min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h4 className="text-base font-bold text-gray-900 truncate">{p.name}</h4>
                                            {p.isDefault && <Badge variant="info" size="sm">Default</Badge>}
                                            <Badge variant={p.isActive ? 'success' : 'default'} size="sm">
                                                {p.isActive ? 'Active' : 'Inactive'}
                                            </Badge>
                                        </div>
                                        <p className="text-xs text-gray-500 flex items-center gap-1.5">
                                            <ScopeIcon size={13} className="text-[#EA6A12]" />
                                            {scopeInfo.label}
                                        </p>
                                    </div>

                                    {canManage && (
                                        <div className="flex items-center gap-1 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => setApplyingPolicy(p)}
                                                className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                                                title="Apply quotas to matching employees"
                                            >
                                                <RefreshCw size={15} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openEdit(p)}
                                                className="p-1.5 text-primary-600 hover:bg-primary-50 rounded-lg transition"
                                                title="Edit Policy"
                                            >
                                                <Edit2 size={15} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setDeletingPolicy(p)}
                                                className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition"
                                                title="Delete Policy"
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* Quota Grid */}
                                <div className="grid grid-cols-4 gap-2">
                                    {[
                                        { label: 'Annual', val: q.annual ?? 0 },
                                        { label: 'Sick', val: q.sick ?? 0 },
                                        { label: 'Casual', val: q.casual ?? 0 },
                                        { label: 'Half Day', val: q.half_day ?? 0 },
                                        { label: 'Short Leave', val: q.short_leave ?? 0 },
                                        { label: 'Maternity', val: q.maternity ?? 0 },
                                        { label: 'Paternity', val: q.paternity ?? 0 },
                                        { label: 'Unpaid', val: q.unpaid ?? 0 },
                                    ].map((item) => (
                                        <div
                                            key={item.label}
                                            className="rounded-lg bg-gray-50 border border-gray-100 px-2.5 py-2 text-center"
                                        >
                                            <p className="text-[10px] font-medium text-gray-500 uppercase">
                                                {item.label}
                                            </p>
                                            <p className="text-sm font-bold text-[#0F2744] mt-0.5">
                                                {item.val}d
                                            </p>
                                        </div>
                                    ))}
                                </div>

                                {/* Rule Flags */}
                                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100 text-xs">
                                    <div className="flex flex-wrap gap-2">
                                        <span
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium ${
                                                p.excessLeaveDeduction
                                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                                    : 'bg-gray-100 text-gray-500'
                                            }`}
                                        >
                                            <ShieldCheck size={12} />
                                            Excess Deduction: {p.excessLeaveDeduction ? 'On' : 'Off'}
                                        </span>
                                        <span
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium ${
                                                p.unusedLeaveEncashment
                                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                    : 'bg-gray-100 text-gray-500'
                                            }`}
                                        >
                                            <CheckCircle2 size={12} />
                                            Encashment: {p.unusedLeaveEncashment ? 'On' : 'Off'}
                                        </span>
                                    </div>
                                    {canManage && (
                                        <button
                                            type="button"
                                            onClick={() => setApplyingPolicy(p)}
                                            className="text-xs font-semibold text-emerald-700 hover:underline"
                                        >
                                            Apply to staff
                                        </button>
                                    )}
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}

            {/* Create / Edit Modal */}
            <Modal
                isOpen={isModalOpen}
                onClose={closeModal}
                title={editingPolicy ? 'Edit Leave Policy' : 'New Leave Policy'}
                size="lg"
            >
                <form onSubmit={handleSubmit}>
                    <div className="p-6 space-y-5">
                        {/* Basic & Scope */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input
                                label="Policy Name"
                                required
                                placeholder="e.g. Permanent Staff Policy 2026"
                                value={form.name}
                                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                            />
                            <Select
                                label="Applies To"
                                options={[
                                    { value: 'all', label: 'All Employees' },
                                    { value: 'employmentType', label: 'By Employment Type' },
                                    { value: 'department', label: 'Specific Department' },
                                    { value: 'employee', label: 'Specific Employee' },
                                ]}
                                value={form.scope}
                                onChange={(e) => setForm((f) => ({ ...f, scope: e.target.value }))}
                            />
                        </div>

                        {(form.scope === 'employmentType' || form.scope === 'department') && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {form.scope === 'department' && (
                                    <Select
                                        label="Department"
                                        required
                                        placeholder="Select department..."
                                        options={deptOptions}
                                        value={form.departmentId}
                                        onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value }))}
                                    />
                                )}
                                <Select
                                    label="Employment Type"
                                    options={EMPLOYMENT_TYPES}
                                    value={form.employmentType}
                                    onChange={(e) => setForm((f) => ({ ...f, employmentType: e.target.value }))}
                                />
                            </div>
                        )}

                        {form.scope === 'employee' && (
                            <Select
                                label="Employee"
                                required
                                placeholder="Select employee..."
                                options={empOptions}
                                value={form.employeeId}
                                onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))}
                            />
                        )}

                        {/* Quotas */}
                        <div className="space-y-3">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 border-b border-gray-100 pb-1.5">
                                Leave Quotas (Days per Year)
                            </h4>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <Input label="Annual" type="number" min="0" value={form.quotas.annual} onChange={(e) => updateQuota('annual', e.target.value)} />
                                <Input label="Sick" type="number" min="0" value={form.quotas.sick} onChange={(e) => updateQuota('sick', e.target.value)} />
                                <Input label="Casual" type="number" min="0" value={form.quotas.casual} onChange={(e) => updateQuota('casual', e.target.value)} />
                                <Input label="Half Day" type="number" min="0" value={form.quotas.half_day} onChange={(e) => updateQuota('half_day', e.target.value)} />
                                <Input label="Short Leave" type="number" min="0" value={form.quotas.short_leave} onChange={(e) => updateQuota('short_leave', e.target.value)} />
                                <Input label="Maternity" type="number" min="0" value={form.quotas.maternity} onChange={(e) => updateQuota('maternity', e.target.value)} />
                                <Input label="Paternity" type="number" min="0" value={form.quotas.paternity} onChange={(e) => updateQuota('paternity', e.target.value)} />
                                <Input label="Unpaid Limit" type="number" min="0" value={form.quotas.unpaid} onChange={(e) => updateQuota('unpaid', e.target.value)} />
                            </div>
                        </div>

                        {/* Payroll Rules */}
                        <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                            <label className="flex items-start gap-2.5 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={form.excessLeaveDeduction}
                                    onChange={(e) => setForm((f) => ({ ...f, excessLeaveDeduction: e.target.checked }))}
                                    className="mt-0.5 rounded border-gray-300 text-[#0F2744]"
                                />
                                <span>
                                    <span className="font-semibold text-gray-800 block">Excess Leave Deduction</span>
                                    <span className="text-[11px] text-gray-500">Auto-deduct in payroll if paid quota exceeded</span>
                                </span>
                            </label>
                            <label className="flex items-start gap-2.5 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={form.unusedLeaveEncashment}
                                    onChange={(e) => setForm((f) => ({ ...f, unusedLeaveEncashment: e.target.checked }))}
                                    className="mt-0.5 rounded border-gray-300 text-[#0F2744]"
                                />
                                <span>
                                    <span className="font-semibold text-gray-800 block">Unused Leave Encashment</span>
                                    <span className="text-[11px] text-gray-500">Allow encashing unused annual leaves</span>
                                </span>
                            </label>
                            <label className="flex items-center gap-2.5 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={form.isDefault}
                                    onChange={(e) => setForm((f) => ({ ...f, isDefault: e.target.checked }))}
                                    className="rounded border-gray-300 text-[#0F2744]"
                                />
                                <span className="font-medium text-gray-800">Set as Default Policy</span>
                            </label>
                            <label className="flex items-center gap-2.5 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={form.isActive}
                                    onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                                    className="rounded border-gray-300 text-[#0F2744]"
                                />
                                <span className="font-medium text-gray-800">Active</span>
                            </label>
                        </div>
                    </div>

                    <div className="sticky bottom-0 flex justify-end gap-2.5 px-6 py-4 border-t border-gray-200 bg-gray-50 rounded-b-xl">
                        <Button type="button" variant="outline" onClick={closeModal}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            loading={saveMutation.isPending}
                            className="bg-[#0F2744] hover:bg-[#16365e] text-white"
                        >
                            {editingPolicy ? 'Update Policy' : 'Create Policy'}
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Apply Policy Confirm */}
            <ConfirmDialog
                isOpen={!!applyingPolicy}
                onClose={() => setApplyingPolicy(null)}
                onConfirm={() => applyMutation.mutate(applyingPolicy._id)}
                title="Apply Policy to Employees"
                message={`Recalculate leave balances for all active employees matching "${applyingPolicy?.name}" based on this year's approved leaves?`}
                confirmText="Apply Quotas"
                variant="primary"
                loading={applyMutation.isPending}
            />

            {/* Delete Confirm */}
            <ConfirmDialog
                isOpen={!!deletingPolicy}
                onClose={() => setDeletingPolicy(null)}
                onConfirm={() => deleteMutation.mutate(deletingPolicy._id)}
                title="Delete Leave Policy"
                message={`Delete "${deletingPolicy?.name}"?`}
                confirmText="Delete"
                variant="danger"
                loading={deleteMutation.isPending}
            />
        </div>
    );
}
