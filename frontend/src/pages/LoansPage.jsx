import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Check, X, Wallet } from 'lucide-react';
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
    active: 'info',
    completed: 'success',
    rejected: 'danger',
};

const fmt = (n) =>
    new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(n || 0);

export default function LoansPage() {
    const qc = useQueryClient();
    const { user } = useAuthStore();
    const canManage = ['admin', 'manager', 'accountant'].includes(user?.role);

    const now = new Date();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [statusFilter, setStatusFilter] = useState('');
    const [form, setForm] = useState({
        employeeId: '',
        amount: '',
        monthlyInstallment: '',
        startMonth: now.getMonth() + 1,
        startYear: now.getFullYear(),
        reason: '',
    });

    const { data: loansRes, isLoading } = useQuery({
        queryKey: ['hr-loans'],
        queryFn: async () => (await api.get('/hr/loans')).data,
    });
    const { data: empRes } = useEmployees({ status: 'active', limit: 500 });

    const empOptions = (empRes?.data || []).map((e) => ({
        value: e._id,
        label: `${e.firstName} ${e.lastName} (${e.employeeCode})`,
    }));

    const allLoans = loansRes?.data || [];
    const loans = statusFilter ? allLoans.filter((l) => l.status === statusFilter) : allLoans;

    const createMut = useMutation({
        mutationFn: async (payload) => (await api.post('/hr/loans', payload)).data,
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['hr-loans'] });
            toast.success('Loan request created');
            setIsModalOpen(false);
            setForm({
                employeeId: '',
                amount: '',
                monthlyInstallment: '',
                startMonth: now.getMonth() + 1,
                startYear: now.getFullYear(),
                reason: '',
            });
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to create loan'),
    });

    const actionMut = useMutation({
        mutationFn: async ({ id, action }) => (await api.patch(`/hr/loans/${id}/${action}`)).data,
        onSuccess: (_, vars) => {
            qc.invalidateQueries({ queryKey: ['hr-loans'] });
            toast.success(vars.action === 'approve' ? 'Loan approved & synced to payroll' : 'Loan rejected');
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Action failed'),
    });

    const handleSubmit = (e) => {
        e.preventDefault();
        const amount = Number(form.amount);
        const monthlyInstallment = Number(form.monthlyInstallment);
        if (!form.employeeId) { toast.error('Select an employee'); return; }
        if (!amount || amount <= 0) { toast.error('Enter a valid loan amount'); return; }
        if (!monthlyInstallment || monthlyInstallment <= 0) { toast.error('Enter a valid monthly installment'); return; }
        createMut.mutate({
            employeeId: form.employeeId,
            amount,
            monthlyInstallment,
            totalInstallments: Math.ceil(amount / monthlyInstallment),
            startMonth: Number(form.startMonth),
            startYear: Number(form.startYear),
            reason: form.reason.trim() || undefined,
        });
    };

    const totalDisbursed = allLoans
        .filter((l) => ['approved', 'active', 'completed'].includes(l.status))
        .reduce((s, l) => s + (l.amount || 0), 0);
    const totalRemaining = allLoans
        .filter((l) => ['approved', 'active'].includes(l.status))
        .reduce((s, l) => s + (l.remainingBalance || 0), 0);
    const monthlyRecovery = allLoans
        .filter((l) => ['approved', 'active'].includes(l.status) && (l.remainingBalance || 0) > 0)
        .reduce((s, l) => s + Math.min(l.monthlyInstallment || 0, l.remainingBalance || 0), 0);

    const estInstallments =
        Number(form.amount) > 0 && Number(form.monthlyInstallment) > 0
            ? Math.ceil(Number(form.amount) / Number(form.monthlyInstallment))
            : 0;

    const exportSummary = [
        { label: 'Total Disbursed', value: fmt(totalDisbursed) },
        { label: 'Remaining Balance', value: fmt(totalRemaining) },
        { label: 'Monthly Recovery', value: fmt(monthlyRecovery) },
        { label: 'Loan Records', value: loans.length },
    ];
    const exportSections = [{
        title: 'Employee Loans',
        headers: ['Code', 'Employee', 'Amount (LKR)', 'Installment / Mo (LKR)', 'Paid / Total', 'Remaining (LKR)', 'Start Period', 'Reason', 'Status'],
        rows: loans.map((l) => {
            const totalInst = l.totalInstallments || Math.ceil((l.amount || 0) / Math.max(1, l.monthlyInstallment || 1));
            return [
                l.employeeId?.employeeCode || '',
                `${l.employeeId?.firstName || ''} ${l.employeeId?.lastName || ''}`.trim(),
                Number(l.amount || 0).toFixed(2),
                Number(l.monthlyInstallment || 0).toFixed(2),
                `${l.paidInstallments || 0}/${totalInst}`,
                Number(l.remainingBalance || 0).toFixed(2),
                `${MONTHS[l.startMonth - 1]?.label?.slice(0, 3) || l.startMonth} ${l.startYear}`,
                l.reason || '',
                l.status || '',
            ];
        }),
    }];

    return (
        <div className="space-y-6">
            <PageHeader
                title="Employee Loans"
                description="Manage staff loans — approved monthly installments are auto-deducted in Payroll"
                actions={
                    <>
                        <ReportExportButtons
                            title="Employee Loans Report"
                            subtitle={statusFilter ? `Status: ${statusFilter}` : 'All Statuses'}
                            filename="employee-loans-report"
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={loans.length === 0}
                        />
                        {canManage && (
                            <Button variant="primary" onClick={() => setIsModalOpen(true)}>
                                <Plus size={16} className="mr-1.5" /> New Loan
                            </Button>
                        )}
                    </>
                }
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total Loans Disbursed</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{fmt(totalDisbursed)}</p>
                    <p className="text-xs opacity-75 mt-0.5">{allLoans.length} total records</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-red-50 text-red-700 border-red-200 min-w-0">
                    <p className="text-xs font-medium">Remaining Balance</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{fmt(totalRemaining)}</p>
                    <p className="text-xs opacity-75 mt-0.5">
                        {allLoans.filter((l) => ['approved', 'active'].includes(l.status)).length} active loan(s)
                    </p>
                </div>
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                    <p className="text-xs font-medium">Monthly Payroll Recovery</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{fmt(monthlyRecovery)}</p>
                    <p className="text-xs opacity-75 mt-0.5">auto-deducted on payroll run</p>
                </div>
            </div>

            <Card>
                <div className="p-4 border-b flex flex-wrap gap-3 items-center justify-between">
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="w-48">
                            <Select
                                placeholder="All Statuses"
                                options={[
                                    { value: 'pending', label: 'Pending' },
                                    { value: 'active', label: 'Active' },
                                    { value: 'completed', label: 'Completed' },
                                    { value: 'rejected', label: 'Rejected' },
                                ]}
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                            />
                        </div>
                        {statusFilter && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => setStatusFilter('')}
                                className="h-[38px]"
                            >
                                <X size={14} className="mr-1" /> Clear
                            </Button>
                        )}
                    </div>
                    <span className="text-xs text-gray-500">{loans.length} loan(s)</span>
                </div>

                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading loans...</div>
                ) : loans.length === 0 ? (
                    <EmptyState
                        icon={Wallet}
                        title="No employee loans"
                        description="Create a staff loan to start deducting monthly installments in payroll."
                    />
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-gray-50 border-b text-xs uppercase text-gray-500">
                                <tr>
                                    <th className="px-4 py-3 text-left">Employee</th>
                                    <th className="px-4 py-3 text-right">Loan Amount</th>
                                    <th className="px-4 py-3 text-right">Installment / Mo</th>
                                    <th className="px-4 py-3 text-center">Progress</th>
                                    <th className="px-4 py-3 text-right">Remaining</th>
                                    <th className="px-4 py-3 text-center">Start Period</th>
                                    <th className="px-4 py-3 text-center">Status</th>
                                    <th className="px-4 py-3 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {loans.map((l) => {
                                    const totalInst = l.totalInstallments || Math.ceil((l.amount || 0) / Math.max(1, l.monthlyInstallment || 1));
                                    const paidInst = l.paidInstallments || 0;
                                    const pct = totalInst > 0 ? Math.min(100, Math.round((paidInst / totalInst) * 100)) : 0;
                                    return (
                                        <tr key={l._id} className="hover:bg-gray-50">
                                            <td className="px-4 py-3">
                                                <p className="font-semibold text-gray-900">
                                                    {l.employeeId?.firstName} {l.employeeId?.lastName}
                                                </p>
                                                <p className="text-xs text-gray-500 font-mono">{l.employeeId?.employeeCode}</p>
                                                {l.reason && <p className="text-[11px] text-gray-500 mt-0.5 truncate max-w-[200px]">{l.reason}</p>}
                                            </td>
                                            <td className="px-4 py-3 text-right font-medium">{fmt(l.amount)}</td>
                                            <td className="px-4 py-3 text-right text-gray-700">{fmt(l.monthlyInstallment)}</td>
                                            <td className="px-4 py-3">
                                                <div className="w-28 mx-auto">
                                                    <div className="flex justify-between text-[10px] text-gray-500 mb-0.5">
                                                        <span>{paidInst}/{totalInst}</span>
                                                        <span>{pct}%</span>
                                                    </div>
                                                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                                        <div className="h-full bg-[#0F2744] rounded-full" style={{ width: `${pct}%` }} />
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 text-right font-bold text-red-600">{fmt(l.remainingBalance)}</td>
                                            <td className="px-4 py-3 text-center text-xs text-gray-600">
                                                {MONTHS[l.startMonth - 1]?.label?.slice(0, 3)} {l.startYear}
                                            </td>
                                            <td className="px-4 py-3 text-center">
                                                <Badge variant={statusVariant[l.status] || 'default'}>{l.status}</Badge>
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                {l.status === 'pending' && canManage && (
                                                    <div className="flex justify-end gap-1">
                                                        <Button
                                                            size="sm"
                                                            variant="primary"
                                                            onClick={() => actionMut.mutate({ id: l._id, action: 'approve' })}
                                                            title="Approve"
                                                        >
                                                            <Check size={14} />
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="danger"
                                                            onClick={() => actionMut.mutate({ id: l._id, action: 'reject' })}
                                                            title="Reject"
                                                        >
                                                            <X size={14} />
                                                        </Button>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>

            <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="New Employee Loan" size="lg">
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
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input
                                label="Loan Amount (LKR)"
                                type="number"
                                step="0.01"
                                min="1"
                                required
                                placeholder="e.g. 50000"
                                value={form.amount}
                                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                            />
                            <Input
                                label="Monthly Installment (LKR)"
                                type="number"
                                step="0.01"
                                min="1"
                                required
                                placeholder="e.g. 5000"
                                value={form.monthlyInstallment}
                                onChange={(e) => setForm((f) => ({ ...f, monthlyInstallment: e.target.value }))}
                            />
                        </div>
                        {estInstallments > 0 && (
                            <p className="text-xs text-[#0F2744] bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                                Estimated repayment period: <strong>{estInstallments} month(s)</strong> (auto-deducted each payroll cycle after approval).
                            </p>
                        )}
                        <div className="grid grid-cols-2 gap-4">
                            <Select
                                label="Start Deduction Month"
                                options={MONTHS}
                                value={form.startMonth}
                                onChange={(e) => setForm((f) => ({ ...f, startMonth: Number(e.target.value) }))}
                            />
                            <Input
                                label="Start Year"
                                type="number"
                                value={form.startYear}
                                onChange={(e) => setForm((f) => ({ ...f, startYear: Number(e.target.value) }))}
                            />
                        </div>
                        <Textarea
                            label="Reason / Notes"
                            rows={2}
                            placeholder="Optional loan reason..."
                            value={form.reason}
                            onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))}
                        />
                    </div>
                    <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                        <Button type="button" variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button>
                        <Button type="submit" variant="primary" loading={createMut.isPending}>Create Loan</Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
