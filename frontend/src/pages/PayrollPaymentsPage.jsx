import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { DollarSign, Eye } from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Input from '../components/ui/Input';
import EmptyState from '../components/ui/EmptyState';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import { payrollApi } from '../features/hr/hrApi';

const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
];

const fmt = (n) =>
    new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(n || 0);

const fmtDate = (d) =>
    d ? new Date(d).toLocaleDateString('en-LK', { year: 'numeric', month: 'short', day: 'numeric' }) : '—';

export default function PayrollPaymentsPage() {
    const navigate = useNavigate();
    const [year, setYear] = useState(new Date().getFullYear());

    const { data, isLoading } = useQuery({
        queryKey: ['payroll-payments', year],
        queryFn: () => payrollApi.getPayments({ year: year || undefined }),
    });

    const summary = data?.data?.summary || {};
    const payments = data?.data?.payments || [];

    const exportSummary = [
        { label: 'Total Disbursed', value: fmt(summary.totalPaid) },
        { label: 'Paid Payroll Runs', value: summary.totalPayrolls || 0 },
        { label: 'Employees Paid', value: summary.totalEmployeesPaid || 0 },
    ];
    const exportSections = [{
        title: `Payroll Payments ${year || ''}`.trim(),
        headers: ['Payroll #', 'Period', 'Paid Date', 'Employees', 'Method', 'Bank / Ref', 'Net Paid (LKR)'],
        rows: payments.map((p) => [
            p.payrollNumber || '',
            `${monthNames[p.periodMonth - 1]} ${p.periodYear}`,
            fmtDate(p.paidAt),
            p.totalEmployees || 0,
            (p.paymentMethod || 'bank_transfer').replace('_', ' '),
            p.bankAccountId?.accountName
                ? `${p.bankAccountId.accountName} (${p.bankAccountId.bankName})`
                : p.chequeNumber
                ? `CHQ: ${p.chequeNumber}`
                : p.paymentReference || '—',
            Number(p.totalNetPay || 0).toFixed(2),
        ]),
    }];

    return (
        <div className="space-y-6">
            <PageHeader
                title="Payroll Payments"
                description="History of disbursed monthly salary payments linked to Bank Accounts & Expenses"
                actions={
                    <ReportExportButtons
                        title="Payroll Payments Report"
                        subtitle={year ? `Year ${year}` : 'All Years'}
                        filename={`payroll-payments-${year || 'all'}`}
                        summary={exportSummary}
                        sections={exportSections}
                        orientation="landscape"
                        disabled={payments.length === 0}
                    />
                }
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Total Disbursed</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{fmt(summary.totalPaid)}</p>
                    <p className="text-xs opacity-75 mt-0.5">Salary payments</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Paid Payroll Runs</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{summary.totalPayrolls || 0}</p>
                    <p className="text-xs opacity-75 mt-0.5">Completed runs</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                    <p className="text-xs font-medium">Employee Payslips Paid</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{summary.totalEmployeesPaid || 0}</p>
                    <p className="text-xs opacity-75 mt-0.5">Total payslips</p>
                </div>
            </div>

            <Card>
                <div className="p-4 border-b flex items-end gap-3">
                    <div className="w-32">
                        <Input label="Year" type="number" value={year} onChange={(e) => setYear(e.target.value)} />
                    </div>
                </div>

                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading payroll payments...</div>
                ) : payments.length === 0 ? (
                    <EmptyState
                        icon={DollarSign}
                        title="No salary payments yet"
                        description="Approve and mark a monthly payroll as paid to record salary disbursements here."
                    />
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-gray-50 border-b text-xs uppercase text-gray-500">
                                <tr>
                                    <th className="px-4 py-3 text-left">Payroll #</th>
                                    <th className="px-4 py-3 text-left">Period</th>
                                    <th className="px-4 py-3 text-left">Paid Date</th>
                                    <th className="px-4 py-3 text-center">Employees</th>
                                    <th className="px-4 py-3 text-left">Method</th>
                                    <th className="px-4 py-3 text-left">Bank Account / Ref</th>
                                    <th className="px-4 py-3 text-right">Net Paid</th>
                                    <th className="px-4 py-3 text-center">View</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {payments.map((p) => (
                                    <tr key={p._id} className="hover:bg-gray-50">
                                        <td className="px-4 py-3 font-mono text-xs font-medium">{p.payrollNumber}</td>
                                        <td className="px-4 py-3 font-medium">
                                            {monthNames[p.periodMonth - 1]} {p.periodYear}
                                        </td>
                                        <td className="px-4 py-3 text-xs text-gray-600">{fmtDate(p.paidAt)}</td>
                                        <td className="px-4 py-3 text-center">{p.totalEmployees}</td>
                                        <td className="px-4 py-3">
                                            <Badge variant="info" size="sm" className="uppercase">
                                                {(p.paymentMethod || 'bank_transfer').replace('_', ' ')}
                                            </Badge>
                                        </td>
                                        <td className="px-4 py-3 text-xs text-gray-600">
                                            {p.bankAccountId?.accountName && (
                                                <p className="font-medium text-gray-900">
                                                    {p.bankAccountId.accountName} ({p.bankAccountId.bankName})
                                                </p>
                                            )}
                                            {p.chequeNumber
                                                ? <p className="font-mono">CHQ: {p.chequeNumber}</p>
                                                : p.paymentReference && <p className="font-mono">Ref: {p.paymentReference}</p>}
                                            {!p.bankAccountId?.accountName && !p.chequeNumber && !p.paymentReference && '—'}
                                        </td>
                                        <td className="px-4 py-3 text-right font-bold text-emerald-700">{fmt(p.totalNetPay)}</td>
                                        <td className="px-4 py-3 text-center">
                                            <button
                                                onClick={() => navigate(`/payroll/${p._id}`)}
                                                className="p-1.5 hover:bg-blue-50 text-blue-600 rounded"
                                                title="View Payroll"
                                            >
                                                <Eye size={16} />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>
        </div>
    );
}
