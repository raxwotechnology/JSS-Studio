import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Check, X, Banknote, Search } from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Textarea from '../components/ui/Textarea';
import EmptyState from '../components/ui/EmptyState';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import { useEmployees } from '../features/hr/useHr';
import { useAuthStore } from '../store/authStore';
import api from '../api/axios';

const MONTHS = [
    { value: 1, label: 'January' }, { value: 2, label: 'February' }, { value: 3, label: 'March' },
    { value: 4, label: 'April' }, { value: 5, label: 'May' }, { value: 6, label: 'June' },
    { value: 7, label: 'July' }, { value: 8, label: 'August' }, { value: 9, label: 'September' },
    { value: 10, label: 'October' }, { value: 11, label: 'November' }, { value: 12, label: 'December' },
];

const statusVariant = {
    pending: 'warning',
    approved: 'info',
    deducted: 'success',
    rejected: 'danger',
};

const fmt = (n) =>
    new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(n || 0);

export default function AdvancesPage() {
    const qc = useQueryClient();
    const { user } = useAuthStore();
    const canManage = ['admin', 'manager', 'accountant'].includes(user?.role);

    const now = new Date();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [statusFilter, setStatusFilter] = useState('');
    const [searchQuery, setSearchQuery] = useState('');
    const [form, setForm] = useState({
        employeeId: '',
        amount: '',
        deductMonth: now.getMonth() + 1,
        deductYear: now.getFullYear(),
        reason: '',
    });

    const { data: advRes, isLoading } = useQuery({
        queryKey: ['hr-advances'],
        queryFn: async () => (await api.get('/hr/advances')).data,
    });
    const { data: empRes } = useEmployees({ status: 'active', limit: 500 });

    const empOptions = (empRes?.data || []).map((e) => ({
        value: e._id,
        label: `${e.firstName} ${e.lastName} (${e.employeeCode})`,
    }));

    const allAdvances = advRes?.data || [];
    const advances = allAdvances.filter((a) => {
        if (statusFilter && a.status !== statusFilter) return false;
        const q = searchQuery.trim().toLowerCase();
        if (q) {
            const name = `${a.employeeId?.firstName || ''} ${a.employeeId?.lastName || ''}`.toLowerCase();
            const code = (a.employeeId?.employeeCode || '').toLowerCase();
            const reason = (a.reason || '').toLowerCase();
            const period = `${MONTHS[a.deductMonth - 1]?.label || ''} ${a.deductYear || ''}`.toLowerCase();
            if (!name.includes(q) && !code.includes(q) && !reason.includes(q) && !period.includes(q)) return false;
        }
        return true;
    });
    const hasFilters = Boolean(searchQuery.trim() || statusFilter);

    const createMut = useMutation({
        mutationFn: async (payload) => (await api.post('/hr/advances', payload)).data,
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['hr-advances'] });
            toast.success('Salary advance created');
            setIsModalOpen(false);
            setForm({
                employeeId: '',
                amount: '',
                deductMonth: now.getMonth() + 1,
                deductYear: now.getFullYear(),
                reason: '',
            });
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to create advance'),
    });

    const actionMut = useMutation({
        mutationFn: async ({ id, action }) => (await api.patch(`/hr/advances/${id}/${action}`)).data,
        onSuccess: (_, vars) => {
            qc.invalidateQueries({ queryKey: ['hr-advances'] });
            toast.success(vars.action === 'approve' ? 'Advance approved & synced to payroll' : 'Advance rejected');
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Action failed'),
    });

    const handleSubmit = (e) => {
        e.preventDefault();
        const amount = Number(form.amount);
        if (!form.employeeId) { toast.error('Select an employee'); return; }
        if (!amount || amount <= 0) { toast.error('Enter a valid amount'); return; }
        createMut.mutate({
            employeeId: form.employeeId,
            amount,
            deductMonth: Number(form.deductMonth),
            deductYear: Number(form.deductYear),
            reason: form.reason.trim() || undefined,
        });
    };

    const pendingAmount = allAdvances
        .filter((a) => a.status === 'pending')
        .reduce((s, a) => s + (a.amount || 0), 0);
    const toDeductAmount = allAdvances
        .filter((a) => a.status === 'approved')
        .reduce((s, a) => s + (a.amount || 0), 0);
    const deductedAmount = allAdvances
        .filter((a) => a.status === 'deducted')
        .reduce((s, a) => s + (a.amount || 0), 0);

    const exportSummary = [
        { label: 'Pending Approval', value: fmt(pendingAmount) },
        { label: 'Queued for Deduction', value: fmt(toDeductAmount) },
        { label: 'Total Deducted', value: fmt(deductedAmount) },
        { label: 'Records', value: advances.length },
    ];
    const exportSections = [{
        title: 'Salary Advances',
        headers: ['Code', 'Employee', 'Amount (LKR)', 'Deduct Period', 'Reason', 'Status'],
        rows: advances.map((a) => [
            a.employeeId?.employeeCode || '',
            `${a.employeeId?.firstName || ''} ${a.employeeId?.lastName || ''}`.trim(),
            Number(a.amount || 0).toFixed(2),
            `${MONTHS[a.deductMonth - 1]?.label || a.deductMonth} ${a.deductYear}`,
            a.reason || '',
            a.status || '',
        ]),
    }];

    return (
        <div className="space-y-6">
            <PageHeader
                title="Salary Advances"
                description="Track staff salary advances — approved advances are auto-deducted in the selected payroll month"
                actions={
                    <>
                        <ReportExportButtons
                            title="Salary Advances Report"
                            subtitle={statusFilter ? `Status: ${statusFilter}` : 'All Statuses'}
                            filename="salary-advances-report"
                            summary={exportSummary}
                            sections={exportSections}
                            disabled={advances.length === 0}
                        />
                        {canManage && (
                            <Button variant="primary" onClick={() => setIsModalOpen(true)}>
                                <Plus size={16} className="mr-1.5" /> New Advance
                            </Button>
                        )}
                    </>
                }
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <div className="border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 min-w-0">
                    <p className="text-xs font-medium">Pending Approval</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{fmt(pendingAmount)}</p>
                    <p className="text-xs opacity-75 mt-0.5">
                        {allAdvances.filter((a) => a.status === 'pending').length} request(s)
                    </p>
                </div>
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                    <p className="text-xs font-medium">Queued for Payroll Deduction</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{fmt(toDeductAmount)}</p>
                    <p className="text-xs opacity-75 mt-0.5">
                        {allAdvances.filter((a) => a.status === 'approved').length} approved
                    </p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Total Deducted</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{fmt(deductedAmount)}</p>
                    <p className="text-xs opacity-75 mt-0.5">
                        {allAdvances.filter((a) => a.status === 'deducted').length} settled via payroll
                    </p>
                </div>
            </div>

            <Card>
                <div className="p-4 border-b border-gray-200 flex flex-wrap gap-3 items-center justify-between">
                    <div className="flex flex-wrap gap-3 items-center flex-1 min-w-[240px]">
                        <div className="relative flex-1 min-w-[200px] max-w-md">
                            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Search by employee, code, reason, period..."
                                className="w-full h-[40px] pl-9 pr-3 border border-gray-300 rounded-lg text-[13px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>
                        <div className="w-48">
                            <Select
                                placeholder="All Statuses"
                                selectClassName="h-[40px] text-[13px] py-2"
                                options={[
                                    { value: 'pending', label: 'Pending' },
                                    { value: 'approved', label: 'Approved (Pending Payroll)' },
                                    { value: 'deducted', label: 'Deducted' },
                                    { value: 'rejected', label: 'Rejected' },
                                ]}
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                            />
                        </div>
                        {hasFilters && (
                            <Button
                                variant="outline"
                                size="sm"
                                className="h-[40px] text-[13px]"
                                onClick={() => {
                                    setSearchQuery('');
                                    setStatusFilter('');
                                }}
                            >
                                <X size={14} className="mr-1" /> Reset
                            </Button>
                        )}
                    </div>
                    <span className="text-xs text-gray-500 whitespace-nowrap">{advances.length} advance(s)</span>
                </div>

                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading advances...</div>
                ) : advances.length === 0 ? (
                    <EmptyState
                        icon={Banknote}
                        title="No salary advances"
                        description="Record a salary advance and it will be deducted automatically in the chosen payroll month."
                    />
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-gray-50 border-b text-xs uppercase text-gray-500">
                                <tr>
                                    <th className="px-4 py-3 text-left">Employee</th>
                                    <th className="px-4 py-3 text-right">Amount</th>
                                    <th className="px-4 py-3 text-center">Deduct Period</th>
                                    <th className="px-4 py-3 text-left">Reason</th>
                                    <th className="px-4 py-3 text-center">Status</th>
                                    <th className="px-4 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {advances.map((a) => (
                                    <tr key={a._id} className="hover:bg-gray-50">
                                        <td className="px-4 py-3">
                                            <p className="font-semibold text-gray-900">
                                                {a.employeeId?.firstName} {a.employeeId?.lastName}
                                            </p>
                                            <p className="text-xs text-gray-500 tabular-nums">{a.employeeId?.employeeCode}</p>
                                        </td>
                                        <td className="px-4 py-3 text-right font-bold text-gray-900">{fmt(a.amount)}</td>
                                        <td className="px-4 py-3 text-center text-xs font-medium text-gray-700">
                                            {MONTHS[a.deductMonth - 1]?.label} {a.deductYear}
                                        </td>
                                        <td className="px-4 py-3 text-xs text-gray-600">{a.reason || '—'}</td>
                                        <td className="px-4 py-3 text-center">
                                            <Badge variant={statusVariant[a.status] || 'default'}>{a.status}</Badge>
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            {a.status === 'pending' && canManage && (
                                                <div className="flex justify-end gap-1">
                                                    <Button
                                                        size="sm"
                                                        variant="primary"
                                                        onClick={() => actionMut.mutate({ id: a._id, action: 'approve' })}
                                                        title="Approve"
                                                    >
                                                        <Check size={14} />
                                                    </Button>
                                                    <Button
                                                        size="sm"
                                                        variant="danger"
                                                        onClick={() => actionMut.mutate({ id: a._id, action: 'reject' })}
                                                        title="Reject"
                                                    >
                                                        <X size={14} />
                                                    </Button>
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>

            <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="New Salary Advance" size="md">
                <form onSubmit={handleSubmit}>
                    <div className="p-6 space-y-4">
                        <Select
                            label="Employee"
                            required
                            placeholder="Select employee..."
                            options={empOptions}
                            value={form.employeeId}
                            onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))}
                        />
                        <Input
                            label="Advance Amount (LKR)"
                            type="number"
                            step="0.01"
                            min="1"
                            required
                            placeholder="e.g. 10000"
                            value={form.amount}
                            onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                        />
                        <div className="grid grid-cols-2 gap-4">
                            <Select
                                label="Deduct Month"
                                options={MONTHS}
                                value={form.deductMonth}
                                onChange={(e) => setForm((f) => ({ ...f, deductMonth: Number(e.target.value) }))}
                            />
                            <Input
                                label="Deduct Year"
                                type="number"
                                value={form.deductYear}
                                onChange={(e) => setForm((f) => ({ ...f, deductYear: Number(e.target.value) }))}
                            />
                        </div>
                        <Textarea
                            label="Reason / Notes"
                            rows={2}
                            placeholder="Optional reason..."
                            value={form.reason}
                            onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                        />
                    </div>
                    <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                        <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                        <Button type="submit" variant="primary" loading={createMut.isPending}>Create Advance</Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
