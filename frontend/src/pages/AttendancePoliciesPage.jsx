import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
    Plus,
    Edit2,
    Trash2,
    Clock,
    Building2,
    Users,
    UserCheck,
    CheckCircle2,
    AlertTriangle,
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

const fmt = (n) =>
    new Intl.NumberFormat('en-LK', {
        style: 'currency',
        currency: 'LKR',
        minimumFractionDigits: 2,
    }).format(n || 0);

const DEFAULT_FORM = {
    name: '',
    scope: 'all', // 'all' | 'department' | 'employee'
    departmentId: '',
    employeeId: '',
    workStartTime: '08:30',
    workEndTime: '17:30',
    expectedDailyHours: 8,
    lateGraceMinutes: 15,
    halfDayThresholdHours: 4,
    overtimeEligible: true,
    overtimeRateMultiplier: 1.5,
    overtimeRatePerHour: '',
    lateDeductionType: 'proportional',
    latePenaltyDeductionPerDay: '',
    absentDeductionPerDay: '',
    isDefault: false,
    isActive: true,
};

export default function AttendancePoliciesPage({ embedded = false }) {
    const qc = useQueryClient();
    const { user } = useAuthStore();
    const canManage = ['admin', 'manager'].includes(user?.role);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingPolicy, setEditingPolicy] = useState(null);
    const [deletingPolicy, setDeletingPolicy] = useState(null);
    const [form, setForm] = useState(DEFAULT_FORM);

    const { data: policiesRes, isLoading } = useQuery({
        queryKey: ['hr-att-policies'],
        queryFn: async () => (await api.get('/hr/attendance-policies')).data,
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
                ? (await api.put(`/hr/attendance-policies/${id}`, payload)).data
                : (await api.post('/hr/attendance-policies', payload)).data,
        onSuccess: (_, vars) => {
            qc.invalidateQueries({ queryKey: ['hr-att-policies'] });
            toast.success(vars.id ? 'Attendance policy updated' : 'Attendance policy created');
            closeModal();
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to save attendance policy'),
    });

    const deleteMutation = useMutation({
        mutationFn: async (id) => (await api.delete(`/hr/attendance-policies/${id}`)).data,
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['hr-att-policies'] });
            toast.success('Attendance policy deleted');
            setDeletingPolicy(null);
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to delete policy'),
    });

    const openCreate = () => {
        setEditingPolicy(null);
        setForm({ ...DEFAULT_FORM, isDefault: policies.length === 0 });
        setIsModalOpen(true);
    };

    const openEdit = (p) => {
        let scope = 'all';
        if (p.employeeId) scope = 'employee';
        else if (p.departmentId) scope = 'department';

        setEditingPolicy(p);
        setForm({
            name: p.name || '',
            scope,
            departmentId: p.departmentId?._id || p.departmentId || '',
            employeeId: p.employeeId?._id || p.employeeId || '',
            workStartTime: p.workStartTime || '08:30',
            workEndTime: p.workEndTime || '17:30',
            expectedDailyHours: p.expectedDailyHours ?? 8,
            lateGraceMinutes: p.lateGraceMinutes ?? 15,
            halfDayThresholdHours: p.halfDayThresholdHours ?? 4,
            overtimeEligible: p.overtimeEligible !== false,
            overtimeRateMultiplier: p.overtimeRateMultiplier ?? 1.5,
            overtimeRatePerHour: p.overtimeRatePerHour > 0 ? p.overtimeRatePerHour : '',
            lateDeductionType: p.lateDeductionType || (p.latePenaltyDeductionPerDay > 0 ? 'per_day' : 'proportional'),
            latePenaltyDeductionPerDay: p.latePenaltyDeductionPerDay > 0 ? p.latePenaltyDeductionPerDay : '',
            absentDeductionPerDay: p.absentDeductionPerDay > 0 ? p.absentDeductionPerDay : '',
            isDefault: Boolean(p.isDefault),
            isActive: p.isActive !== false,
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
            employeeId: form.scope === 'employee' ? form.employeeId : null,
            departmentId: form.scope === 'department' ? form.departmentId : null,
            workStartTime: form.workStartTime || '08:30',
            workEndTime: form.workEndTime || '17:30',
            expectedDailyHours: Math.max(0.5, Number(form.expectedDailyHours) || 8),
            lateGraceMinutes: Math.max(0, Number(form.lateGraceMinutes) || 0),
            halfDayThresholdHours: Math.max(0.5, Number(form.halfDayThresholdHours) || 4),
            overtimeEligible: Boolean(form.overtimeEligible),
            overtimeRateMultiplier: Math.max(0, Number(form.overtimeRateMultiplier ?? 1.5)),
            overtimeRatePerHour: Math.max(0, Number(form.overtimeRatePerHour) || 0),
            lateDeductionType: form.lateDeductionType || 'proportional',
            latePenaltyDeductionPerDay: Math.max(0, Number(form.latePenaltyDeductionPerDay) || 0),
            absentDeductionPerDay: Math.max(0, Number(form.absentDeductionPerDay) || 0),
            isDefault: Boolean(form.isDefault),
            isActive: Boolean(form.isActive),
        };
        saveMutation.mutate({ id: editingPolicy?._id, payload });
    };

    const defaultPolicy = policies.find((p) => p.isDefault && p.isActive) || policies.find((p) => p.isDefault);
    const penaltyPolicyCount = policies.filter(
        (p) =>
            p.isActive &&
            (p.lateDeductionType === 'proportional' ||
                (p.latePenaltyDeductionPerDay || 0) > 0 ||
                (p.absentDeductionPerDay || 0) > 0)
    ).length;

    return (
        <div className="space-y-6">
            {!embedded ? (
                <PageHeader
                    title="Attendance Policies"
                    description="Configure work hours, late grace periods, half-day thresholds, overtime & payroll penalties"
                    actions={
                        canManage && (
                            <Button variant="primary" onClick={openCreate}>
                                <Plus size={16} className="mr-1.5" /> New Attendance Policy
                            </Button>
                        )
                    }
                />
            ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 className="text-base font-bold text-gray-900">Attendance Policies</h3>
                        <p className="text-xs text-gray-500">
                            Work hours, late grace, OT eligibility &amp; penalty deductions.
                        </p>
                    </div>
                    {canManage && (
                        <Button variant="primary" size="sm" onClick={openCreate}>
                            <Plus size={15} className="mr-1.5" /> New Attendance Policy
                        </Button>
                    )}
                </div>
            )}

            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card className="p-4 sm:p-5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                        Total Policies
                    </p>
                    <p className="text-2xl font-black text-gray-900 mt-1">{policies.length}</p>
                    <p className="text-xs text-gray-500 mt-1">
                        {policies.filter((p) => p.isActive).length} active
                    </p>
                </Card>

                <Card className="p-4 sm:p-5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                        Default Policy
                    </p>
                    <p className="text-lg font-extrabold text-[#0F2744] mt-1 truncate">
                        {defaultPolicy ? defaultPolicy.name : 'Not set'}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                        {defaultPolicy
                            ? `${defaultPolicy.workStartTime} – ${defaultPolicy.workEndTime} • Grace ${defaultPolicy.lateGraceMinutes ?? 0}m`
                            : 'Create a default policy for clock-in & payroll'}
                    </p>
                </Card>

                <Card className="p-4 sm:p-5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                        With Penalty Rules
                    </p>
                    <p className="text-2xl font-black text-[#EA6A12] mt-1">{penaltyPolicyCount}</p>
                    <p className="text-xs text-gray-500 mt-1">
                        policies deduct late / absent days
                    </p>
                </Card>
            </div>

            {/* Policy Cards */}
            {isLoading ? (
                <Card className="py-14 text-center text-gray-500">Loading attendance policies...</Card>
            ) : policies.length === 0 ? (
                <Card>
                    <EmptyState
                        icon={Clock}
                        title="No attendance policies yet"
                        description="Create your first attendance policy to define working hours, grace periods, overtime rules, and payroll deductions."
                        action={
                            canManage && (
                                <Button variant="primary" onClick={openCreate}>
                                    <Plus size={16} className="mr-1.5" /> New Attendance Policy
                                </Button>
                            )
                        }
                    />
                </Card>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {policies.map((p) => {
                        const deptName = typeof p.departmentId === 'object' ? p.departmentId?.name : null;
                        const empName =
                            p.employeeId && typeof p.employeeId === 'object'
                                ? `${p.employeeId.firstName || ''} ${p.employeeId.lastName || ''}`.trim()
                                : null;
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
                                            {empName ? (
                                                <>
                                                    <UserCheck size={13} className="text-[#EA6A12]" />
                                                    Employee: {empName}
                                                </>
                                            ) : deptName ? (
                                                <>
                                                    <Building2 size={13} className="text-[#EA6A12]" />
                                                    Dept: {deptName}
                                                </>
                                            ) : (
                                                <>
                                                    <Users size={13} className="text-[#EA6A12]" />
                                                    All Employees
                                                </>
                                            )}
                                        </p>
                                    </div>

                                    {canManage && (
                                        <div className="flex items-center gap-1 shrink-0">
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

                                {/* Key Schedule & Thresholds */}
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    <div className="rounded-lg bg-gray-50 border border-gray-100 px-2.5 py-2 text-center">
                                        <p className="text-[10px] font-medium text-gray-500 uppercase">Work Hours</p>
                                        <p className="text-xs font-bold text-[#0F2744] mt-1 whitespace-nowrap">
                                            {p.workStartTime} – {p.workEndTime}
                                        </p>
                                    </div>
                                    <div className="rounded-lg bg-gray-50 border border-gray-100 px-2.5 py-2 text-center">
                                        <p className="text-[10px] font-medium text-gray-500 uppercase">Daily Hours</p>
                                        <p className="text-sm font-bold text-[#0F2744] mt-0.5">{p.expectedDailyHours ?? 8}h</p>
                                    </div>
                                    <div className="rounded-lg bg-gray-50 border border-gray-100 px-2.5 py-2 text-center">
                                        <p className="text-[10px] font-medium text-gray-500 uppercase">Late Grace</p>
                                        <p className="text-sm font-bold text-[#0F2744] mt-0.5">{p.lateGraceMinutes ?? 0}m</p>
                                    </div>
                                    <div className="rounded-lg bg-gray-50 border border-gray-100 px-2.5 py-2 text-center">
                                        <p className="text-[10px] font-medium text-gray-500 uppercase">Half-Day Min</p>
                                        <p className="text-sm font-bold text-[#0F2744] mt-0.5">{p.halfDayThresholdHours ?? 4}h</p>
                                    </div>
                                </div>

                                {/* Rules & Penalties */}
                                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-gray-100 text-xs">
                                    <span
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium ${
                                            p.overtimeEligible !== false
                                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                : 'bg-gray-100 text-gray-500'
                                        }`}
                                    >
                                        <CheckCircle2 size={12} />
                                        {p.overtimeEligible === false
                                            ? 'OT: Off'
                                            : p.overtimeRatePerHour > 0
                                            ? `OT: ${fmt(p.overtimeRatePerHour)}/hr`
                                            : `OT: ${p.overtimeRateMultiplier ?? 1.5}× hourly`}
                                    </span>
                                    <span
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium ${
                                            p.lateDeductionType === 'none'
                                                ? 'bg-gray-100 text-gray-500'
                                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                                        }`}
                                    >
                                        <AlertTriangle size={12} />
                                        {p.lateDeductionType === 'none'
                                            ? 'Late: No deduction'
                                            : p.lateDeductionType === 'per_day'
                                            ? `Late: ${fmt(p.latePenaltyDeductionPerDay)}/day`
                                            : 'Late: By exact min'}
                                    </span>
                                    <span
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium ${
                                            (p.absentDeductionPerDay || 0) > 0
                                                ? 'bg-red-50 text-red-700 border border-red-200'
                                                : 'bg-gray-100 text-gray-500'
                                        }`}
                                    >
                                        Absent: {p.absentDeductionPerDay > 0 ? `${fmt(p.absentDeductionPerDay)}/day` : 'No penalty'}
                                    </span>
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
                title={editingPolicy ? 'Edit Attendance Policy' : 'New Attendance Policy'}
                size="xl"
            >
                <form onSubmit={handleSubmit}>
                    <div className="p-5 space-y-4">
                        {/* Basic & Scope */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input
                                label="Policy Name"
                                required
                                placeholder="e.g. Standard Store Hours"
                                value={form.name}
                                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                            />
                            <Select
                                label="Applies To"
                                options={[
                                    { value: 'all', label: 'All Employees' },
                                    { value: 'department', label: 'Specific Department' },
                                    { value: 'employee', label: 'Specific Employee' },
                                ]}
                                value={form.scope}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        scope: e.target.value,
                                        departmentId: e.target.value === 'department' ? f.departmentId : '',
                                        employeeId: e.target.value === 'employee' ? f.employeeId : '',
                                    }))
                                }
                            />
                        </div>

                        {form.scope === 'department' && (
                            <Select
                                label="Select Department"
                                required
                                placeholder="Choose department..."
                                options={deptOptions}
                                value={form.departmentId}
                                onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value }))}
                            />
                        )}

                        {form.scope === 'employee' && (
                            <Select
                                label="Select Employee"
                                required
                                placeholder="Choose employee..."
                                options={empOptions}
                                value={form.employeeId}
                                onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))}
                            />
                        )}

                        {/* Schedule */}
                        <div className="space-y-4">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 border-b border-gray-100 pb-1.5">
                                Work Schedule &amp; Thresholds
                            </h4>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                                <Input
                                    label="Start Time"
                                    type="time"
                                    required
                                    value={form.workStartTime}
                                    onChange={(e) => setForm((f) => ({ ...f, workStartTime: e.target.value }))}
                                />
                                <Input
                                    label="End Time"
                                    type="time"
                                    required
                                    value={form.workEndTime}
                                    onChange={(e) => setForm((f) => ({ ...f, workEndTime: e.target.value }))}
                                />
                                <Input
                                    label="Daily Hours"
                                    type="number"
                                    step="0.5"
                                    min="0.5"
                                    value={form.expectedDailyHours}
                                    onChange={(e) => setForm((f) => ({ ...f, expectedDailyHours: e.target.value }))}
                                />
                                <Input
                                    label="Late Grace (min)"
                                    type="number"
                                    min="0"
                                    value={form.lateGraceMinutes}
                                    onChange={(e) => setForm((f) => ({ ...f, lateGraceMinutes: e.target.value }))}
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                                <Input
                                    label="Half-Day Min (hrs)"
                                    type="number"
                                    step="0.5"
                                    min="0.5"
                                    value={form.halfDayThresholdHours}
                                    onChange={(e) => setForm((f) => ({ ...f, halfDayThresholdHours: e.target.value }))}
                                />
                                <Select
                                    label="Late Deduction Mode"
                                    options={[
                                        { value: 'proportional', label: 'By Late Minutes' },
                                        { value: 'per_day', label: 'Fixed per Late Day' },
                                        { value: 'none', label: 'No Deduction' },
                                    ]}
                                    value={form.lateDeductionType}
                                    onChange={(e) => setForm((f) => ({ ...f, lateDeductionType: e.target.value }))}
                                />
                                <Input
                                    label="Absent Penalty / Day"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    placeholder="0.00 (LKR)"
                                    value={form.absentDeductionPerDay}
                                    onChange={(e) => setForm((f) => ({ ...f, absentDeductionPerDay: e.target.value }))}
                                />
                            </div>

                            {form.lateDeductionType === 'per_day' && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <Input
                                        label="Late Penalty / Day (LKR)"
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        placeholder="e.g. 500.00"
                                        value={form.latePenaltyDeductionPerDay}
                                        onChange={(e) => setForm((f) => ({ ...f, latePenaltyDeductionPerDay: e.target.value }))}
                                    />
                                </div>
                            )}

                            {form.overtimeEligible && (
                                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <Input
                                        label="OT Rate Multiplier (× Hourly)"
                                        type="number"
                                        step="0.1"
                                        min="0"
                                        placeholder="1.5"
                                        value={form.overtimeRateMultiplier}
                                        onChange={(e) => setForm((f) => ({ ...f, overtimeRateMultiplier: e.target.value }))}
                                    />
                                    <Input
                                        label="Fixed OT Rate / Hour (optional)"
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        placeholder="Auto from basic salary"
                                        value={form.overtimeRatePerHour}
                                        onChange={(e) => setForm((f) => ({ ...f, overtimeRatePerHour: e.target.value }))}
                                    />
                                </div>
                            )}
                        </div>

                        {/* Flags */}
                        <div className="rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 flex flex-wrap items-center gap-6 text-sm">
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={form.overtimeEligible}
                                    onChange={(e) => setForm((f) => ({ ...f, overtimeEligible: e.target.checked }))}
                                    className="rounded border-gray-300 text-[#0F2744]"
                                />
                                <span className="font-medium text-gray-800">Overtime Eligible</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={form.isDefault}
                                    onChange={(e) => setForm((f) => ({ ...f, isDefault: e.target.checked }))}
                                    className="rounded border-gray-300 text-[#0F2744]"
                                />
                                <span className="font-medium text-gray-800">Set as Default</span>
                            </label>
                            <label className="flex items-center gap-2 cursor-pointer">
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

            <ConfirmDialog
                isOpen={!!deletingPolicy}
                onClose={() => setDeletingPolicy(null)}
                onConfirm={() => deleteMutation.mutate(deletingPolicy._id)}
                title="Delete Attendance Policy"
                message={`Delete "${deletingPolicy?.name}"?`}
                confirmText="Delete"
                variant="danger"
                loading={deleteMutation.isPending}
            />
        </div>
    );
}
