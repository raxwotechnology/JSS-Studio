import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle, DollarSign, FileText, History } from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Table from '../components/ui/Table';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import { usePayroll, usePayrollActions } from '../features/hr/useHr';
import api from '../api/axios';

const statusVariant = {
    draft: 'default', processed: 'warning', approved: 'info', paid: 'success', closed: 'default',
};

const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

export default function PayrollDetailPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { data } = usePayroll(id);
    const actions = usePayrollActions();
    const [confirmApprove, setConfirmApprove] = useState(false);
    const [isPayModalOpen, setIsPayModalOpen] = useState(false);
    const [payForm, setPayForm] = useState({
        paymentMethod: 'bank_transfer',
        bankAccountId: '',
        transactionReference: '',
        bankName: '',
        chequeNumber: '',
        chequeDate: new Date().toISOString().split('T')[0],
        paymentDate: new Date().toISOString().split('T')[0],
    });

    const { data: bankAccountsData } = useQuery({
        queryKey: ['bank-accounts'],
        queryFn: async () => (await api.get('/bank-accounts')).data,
        enabled: isPayModalOpen,
    });
    const bankAccountOptions = (bankAccountsData?.data || []).map((b) => ({
        value: b._id,
        label: `${b.accountName} - ${b.bankName} (${b.accountNumber})`,
    }));

    const p = data?.data;
    const fmt = (n) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(n || 0);

    if (!p) return <div className="py-16 text-center text-gray-500">Loading...</div>;

    const handleApprove = async () => {
        await actions.approve.mutateAsync(p._id);
        setConfirmApprove(false);
    };

    const handlePaySubmit = async (e) => {
        e.preventDefault();
        if (payForm.paymentMethod === 'cheque' && !payForm.chequeNumber.trim()) {
            toast.error('Please enter the cheque number');
            return;
        }
        await actions.markPaid.mutateAsync({
            id: p._id,
            data: {
                paymentMethod: payForm.paymentMethod,
                bankAccountId: payForm.bankAccountId || undefined,
                transactionReference: payForm.transactionReference.trim() || undefined,
                bankName: payForm.bankName.trim() || undefined,
                chequeNumber: payForm.paymentMethod === 'cheque' ? payForm.chequeNumber.trim() : undefined,
                chequeDate: payForm.paymentMethod === 'cheque' ? payForm.chequeDate : undefined,
                paymentDate: payForm.paymentDate,
            },
        });
        setIsPayModalOpen(false);
    };

    const payslipColumns = [
        {
            key: 'employee', label: 'Employee', render: (r) => (
                <div>
                    <p className="font-medium text-sm">{r.employeeName}</p>
                    <p className="text-xs tabular-nums text-gray-500">{r.employeeCode}</p>
                </div>
            ),
        },
        {
            key: 'attendance', label: 'Attendance', render: (r) => (
                <div className="text-xs">
                    <p>Present: {r.daysPresent}/{r.workingDays}</p>
                    {r.overtimeHours > 0 && <p className="text-emerald-700 font-medium">OT: {r.overtimeHours}h</p>}
                    {r.unpaidLeaveDays > 0 && <p className="text-red-600">Unpaid: {r.unpaidLeaveDays}d</p>}
                </div>
            ),
        },
        { key: 'basic', label: 'Basic', render: (r) => fmt(r.basicSalary) },
        { key: 'gross', label: 'Gross', render: (r) => fmt(r.grossEarnings) },
        {
            key: 'loansAdv', label: 'Loan / Adv.', render: (r) => (
                <div className="text-xs">
                    {r.loanDeducted > 0 && <p className="text-red-600">Loan: -{fmt(r.loanDeducted)}</p>}
                    {r.advanceDeducted > 0 && <p className="text-red-600">Adv: -{fmt(r.advanceDeducted)}</p>}
                    {!r.loanDeducted && !r.advanceDeducted && <span className="text-gray-400">—</span>}
                </div>
            ),
        },
        {
            key: 'epf', label: 'EPF / ETF', render: (r) => (
                <div className="text-xs whitespace-nowrap tabular-nums">
                    <p className="text-blue-700 font-medium">8%: -{fmt(r.epfEmployeeContribution)}</p>
                    <p className="text-indigo-700">12%: {fmt(r.epfEmployerContribution)} · <span className="text-amber-700">ETF 3%: {fmt(r.etfContribution)}</span></p>
                </div>
            ),
        },
        { key: 'apit', label: 'APIT', render: (r) => r.apitAmount > 0 ? <span className="text-red-600">-{fmt(r.apitAmount)}</span> : '—' },
        { key: 'totalDed', label: 'Total Ded.', render: (r) => <span className="text-red-600 font-medium">{fmt(r.totalDeductions)}</span> },
        { key: 'net', label: 'Net Pay', render: (r) => <span className="font-bold text-[#0F2744]">{fmt(r.netPay)}</span> },
        { key: 'payment', label: 'Status', render: (r) => <Badge variant={r.paymentStatus === 'paid' ? 'success' : 'default'}>{r.paymentStatus}</Badge> },
        {
            key: 'actions', label: 'Actions', width: '90px', render: (r) => (
                <div className="flex items-center gap-1">
                    <button
                        onClick={() => navigate(`/payroll?employeeId=${r.employeeId}`)}
                        className="p-1.5 hover:bg-indigo-50 text-indigo-700 rounded"
                        title="Full Finance History"
                    >
                        <History size={16} />
                    </button>
                    <button
                        onClick={() => navigate(`/payroll/${p._id}/payslip/${r.employeeId}`)}
                        className="p-1.5 hover:bg-gray-100 rounded"
                        title="View / Generate Payslip"
                    >
                        <FileText size={16} />
                    </button>
                </div>
            ),
        },
    ];

    const totalLoans = (p.payslips || []).reduce((s, ps) => s + (ps.loanDeducted || 0), 0);
    const totalAdvances = (p.payslips || []).reduce((s, ps) => s + (ps.advanceDeducted || 0), 0);
    const periodLabel = `${monthNames[p.periodMonth - 1]} ${p.periodYear}`;
    const exportSummary = [
        { label: 'Gross Earnings', value: fmt(p.totalGrossEarnings) },
        { label: 'Total Deductions', value: fmt(p.totalDeductions) },
        { label: 'EPF (8%+12%) / ETF (3%)', value: fmt((p.totalEpfEmployee || 0) + (p.totalEpfEmployer || 0) + (p.totalEtf || 0)) },
        { label: 'Net Payable', value: fmt(p.totalNetPay) },
    ];
    const exportSections = [{
        title: `${p.payrollNumber} Payslips`,
        headers: [
            'Code', 'Employee', 'Present', 'OT (hrs)', 'Unpaid (d)', 'Basic (LKR)',
            'Gross (LKR)', 'Loan (LKR)', 'Advance (LKR)', 'EPF 8% (LKR)', 'EPF 12% (LKR)',
            'ETF 3% (LKR)', 'APIT (LKR)', 'Total Ded. (LKR)', 'Net Pay (LKR)', 'Status',
        ],
        rows: (p.payslips || []).map((r) => [
            r.employeeCode || '',
            r.employeeName || '',
            `${r.daysPresent || 0}/${r.workingDays || 0}`,
            Number(r.overtimeHours || 0).toFixed(1),
            r.unpaidLeaveDays || 0,
            Number(r.basicSalary || 0).toFixed(2),
            Number(r.grossEarnings || 0).toFixed(2),
            Number(r.loanDeducted || 0).toFixed(2),
            Number(r.advanceDeducted || 0).toFixed(2),
            Number(r.epfEmployeeContribution || 0).toFixed(2),
            Number(r.epfEmployerContribution || 0).toFixed(2),
            Number(r.etfContribution || 0).toFixed(2),
            Number(r.apitAmount || 0).toFixed(2),
            Number(r.totalDeductions || 0).toFixed(2),
            Number(r.netPay || 0).toFixed(2),
            r.paymentStatus || p.status || '',
        ]),
    }];

    return (
        <div>
            <PageHeader
                title={<span className="flex items-center gap-3">{p.payrollNumber} <Badge variant={statusVariant[p.status]}>{p.status}</Badge></span>}
                description={`${periodLabel} · ${p.totalEmployees} employees`}
                actions={
                    <>
                        <ReportExportButtons
                            title={`Payroll Sheet — ${p.payrollNumber}`}
                            subtitle={`${periodLabel} · Status: ${p.status}`}
                            filename={`payroll-${p.payrollNumber}`}
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={(p.payslips || []).length === 0}
                        />
                        <Button variant="outline" onClick={() => navigate('/payroll')}>
                            <ArrowLeft size={16} className="mr-1.5" /> Back
                        </Button>
                        {p.status === 'processed' && (
                            <Button variant="primary" onClick={() => setConfirmApprove(true)}>
                                <CheckCircle size={16} className="mr-1.5" /> Approve
                            </Button>
                        )}
                        {p.status === 'approved' && (
                            <Button variant="primary" onClick={() => setIsPayModalOpen(true)}>
                                <DollarSign size={16} className="mr-1.5" /> Pay Salaries
                            </Button>
                        )}
                    </>
                }
            />

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 mb-6">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Gross Earnings</p>
                    <p className="text-lg font-bold tabular-nums mt-0.5 truncate">{fmt(p.totalGrossEarnings)}</p>
                    <p className="text-xs opacity-75 mt-0.5">Total earnings</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-red-50 text-red-700 border-red-200 min-w-0">
                    <p className="text-xs font-medium">Total Deductions</p>
                    <p className="text-lg font-bold tabular-nums mt-0.5 truncate">{fmt(p.totalDeductions)}</p>
                    <p className="text-xs opacity-75 mt-0.5">All deductions</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                    <p className="text-xs font-medium">EPF (8% + 12%)</p>
                    <p className="text-lg font-bold tabular-nums mt-0.5 truncate">{fmt((p.totalEpfEmployee || 0) + (p.totalEpfEmployer || 0))}</p>
                    <p className="text-xs opacity-75 mt-0.5 truncate">ETF (3%): {fmt(p.totalEtf)}</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 min-w-0">
                    <p className="text-xs font-medium">Loans &amp; Advances</p>
                    <p className="text-lg font-bold tabular-nums mt-0.5 truncate">{fmt(totalLoans + totalAdvances)}</p>
                    <p className="text-xs opacity-75 mt-0.5 truncate">L: {fmt(totalLoans)} · A: {fmt(totalAdvances)}</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Net Payable</p>
                    <p className="text-lg font-bold tabular-nums mt-0.5 truncate">{fmt(p.totalNetPay)}</p>
                    <p className="text-xs opacity-75 mt-0.5">Final payout</p>
                </div>
            </div>

            {p.status === 'paid' && (
                <Card className="p-4 mb-6 bg-emerald-50/60 border-emerald-200 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <div className="space-y-0.5">
                        <p className="font-bold text-emerald-900">Salaries Paid</p>
                        <p className="text-xs text-emerald-800">
                            Method: <span className="uppercase font-semibold">{(p.paymentMethod || 'bank_transfer').replace('_', ' ')}</span>
                            {p.bankAccountId?.accountName && ` · Account: ${p.bankAccountId.accountName} (${p.bankAccountId.bankName})`}
                            {p.chequeNumber ? ` · CHQ: ${p.chequeNumber}` : p.paymentReference ? ` · Ref: ${p.paymentReference}` : ''}
                        </p>
                    </div>
                    <span className="text-xs text-emerald-800 font-medium">
                        {p.paidAt ? new Date(p.paidAt).toLocaleDateString('en-LK') : ''}
                    </span>
                </Card>
            )}

            <Card>
                <div className="px-6 py-4 border-b"><h3 className="text-sm font-semibold">Payslips ({p.payslips?.length})</h3></div>
                <Table columns={payslipColumns} data={p.payslips || []} />
            </Card>

            <ConfirmDialog
                isOpen={confirmApprove}
                onClose={() => setConfirmApprove(false)}
                onConfirm={handleApprove}
                title="Approve Payroll"
                message="Approve this payroll? After approval, you can pay salaries and sync Loans, Advances, Bank Account & Expenses."
                loading={actions.approve.isPending}
            />

            <Modal isOpen={isPayModalOpen} onClose={() => setIsPayModalOpen(false)} title={`Pay Salaries — ${p.payrollNumber}`} size="lg">
                <form onSubmit={handlePaySubmit}>
                    <div className="p-6 space-y-4">
                        <div className="rounded-xl bg-[#0F2744] text-white p-4 flex items-center justify-between border-b-4 border-[#EA6A12]">
                            <div>
                                <p className="text-xs text-slate-300">{monthNames[p.periodMonth - 1]} {p.periodYear} · {p.totalEmployees} employees</p>
                                <p className="text-sm font-semibold">Total Net Salary Payout</p>
                            </div>
                            <p className="text-2xl font-black">{fmt(p.totalNetPay)}</p>
                        </div>

                        <p className="text-xs text-gray-600 bg-amber-50 border border-amber-200 rounded-lg p-3">
                            Confirming payment will mark all payslips <strong>Paid</strong>, deduct <strong>Loan installments</strong>, mark <strong>Advances deducted</strong>, record a <strong>Salary Expense</strong>, and update the selected <strong>Bank Account</strong> balance.
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Select
                                label="Payment Method"
                                required
                                options={[
                                    { value: 'bank_transfer', label: 'Bank Transfer' },
                                    { value: 'cash', label: 'Cash' },
                                    { value: 'cheque', label: 'Cheque' },
                                    { value: 'card', label: 'Card' },
                                ]}
                                value={payForm.paymentMethod}
                                onChange={(e) => setPayForm((f) => ({ ...f, paymentMethod: e.target.value }))}
                            />
                            <Input
                                label="Payment Date"
                                type="date"
                                required
                                value={payForm.paymentDate}
                                onChange={(e) => setPayForm((f) => ({ ...f, paymentDate: e.target.value }))}
                            />
                        </div>

                        {payForm.paymentMethod !== 'cash' && (
                            <Select
                                label="Paid From Bank Account"
                                placeholder="Default Payment Account"
                                options={bankAccountOptions}
                                value={payForm.bankAccountId}
                                onChange={(e) => setPayForm((f) => ({ ...f, bankAccountId: e.target.value }))}
                            />
                        )}

                        {payForm.paymentMethod === 'cheque' ? (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <Input
                                    label="Cheque Number"
                                    required
                                    placeholder="e.g. CHQ-482910"
                                    value={payForm.chequeNumber}
                                    onChange={(e) => setPayForm((f) => ({ ...f, chequeNumber: e.target.value }))}
                                />
                                <Input
                                    label="Cheque Date"
                                    type="date"
                                    value={payForm.chequeDate}
                                    onChange={(e) => setPayForm((f) => ({ ...f, chequeDate: e.target.value }))}
                                />
                                <Input
                                    label="Bank & Branch"
                                    placeholder="e.g. HNB Main"
                                    value={payForm.bankName}
                                    onChange={(e) => setPayForm((f) => ({ ...f, bankName: e.target.value }))}
                                />
                            </div>
                        ) : (
                            <Input
                                label="Reference / Slip No. (optional)"
                                placeholder="e.g. TXN9872145"
                                value={payForm.transactionReference}
                                onChange={(e) => setPayForm((f) => ({ ...f, transactionReference: e.target.value }))}
                            />
                        )}
                    </div>

                    <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                        <Button type="button" variant="outline" onClick={() => setIsPayModalOpen(false)}>Cancel</Button>
                        <Button type="submit" variant="primary" loading={actions.markPaid.isPending}>
                            Confirm &amp; Pay {fmt(p.totalNetPay)}
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
