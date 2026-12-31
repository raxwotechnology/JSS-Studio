import { useState, useMemo, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
    Play, Eye, DollarSign, FileText, History, Printer, UserCheck,
    CreditCard, ShieldCheck, Calendar, Clock, Landmark, Wallet, X,
} from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import EmptyState from '../components/ui/EmptyState';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import {
    usePayrolls,
    useProcessPayroll,
    useEmployees,
    useEmployeeFinanceHistory,
    usePreviewPayslip,
} from '../features/hr/useHr';
import { payrollApi } from '../features/hr/hrApi';
import { useCompanySettings } from '../features/settings/useSettings';
import { companyPhones } from '../utils/companyPhones';
import { exportReportToPdf } from '../utils/reportExport';
import { choosePaperAndPrint } from '../utils/printElement';
import { SYSTEM_CONTACT } from '../utils/systemContact';

const months = [
    { value: 1, label: 'January' }, { value: 2, label: 'February' }, { value: 3, label: 'March' },
    { value: 4, label: 'April' }, { value: 5, label: 'May' }, { value: 6, label: 'June' },
    { value: 7, label: 'July' }, { value: 8, label: 'August' }, { value: 9, label: 'September' },
    { value: 10, label: 'October' }, { value: 11, label: 'November' }, { value: 12, label: 'December' },
];

const statusVariant = {
    draft: 'default', processed: 'warning', approved: 'info', paid: 'success', closed: 'default',
    pending: 'warning', active: 'info', completed: 'success', rejected: 'danger', deducted: 'success',
    cancelled: 'default',
};

const fmt = (n) => new Intl.NumberFormat('en-LK', {
    style: 'currency',
    currency: 'LKR',
    minimumFractionDigits: 2,
}).format(n || 0);

const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-LK') : '—';

export default function PayrollsPage() {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const urlEmployeeId = searchParams.get('employeeId') || '';
    const urlTab = searchParams.get('tab') || '';

    const [activeTab, setActiveTab] = useState(
        urlTab === 'payments' ? 'payments' : (urlEmployeeId || urlTab === 'history' ? 'history' : 'runs')
    );
    const [year, setYear] = useState(new Date().getFullYear());
    const { data } = usePayrolls({ year });
    const processM = useProcessPayroll();
    const { data: empRes } = useEmployees({ limit: 500 });
    const { data: settingsRes } = useCompanySettings();

    // Payroll Payments tab data
    const { data: paymentsRes, isLoading: paymentsLoading } = useQuery({
        queryKey: ['payroll-payments', year],
        queryFn: () => payrollApi.getPayments({ year: year || undefined }),
        enabled: activeTab === 'payments',
    });
    const paymentsSummary = paymentsRes?.data?.summary || {};
    const payments = paymentsRes?.data?.payments || [];

    // Employee History & Slip Generator state
    const [selectedEmployeeId, setSelectedEmployeeId] = useState(urlEmployeeId);
    const [historySubTab, setHistorySubTab] = useState('payslips');
    const [slipMonth, setSlipMonth] = useState(new Date().getMonth() + 1);
    const [slipYear, setSlipYear] = useState(new Date().getFullYear());
    const [slipOtRate, setSlipOtRate] = useState(0);
    const [previewData, setPreviewData] = useState(null);
    const [isPreviewOpen, setIsPreviewOpen] = useState(false);

    const { data: historyRes, isLoading: historyLoading } = useEmployeeFinanceHistory(selectedEmployeeId);
    const previewM = usePreviewPayslip();

    useEffect(() => {
        if (urlEmployeeId && urlEmployeeId !== selectedEmployeeId) {
            setSelectedEmployeeId(urlEmployeeId);
            setActiveTab('history');
        } else if (urlTab === 'payments') {
            setActiveTab('payments');
        } else if (urlTab === 'history') {
            setActiveTab('history');
        }
    }, [urlEmployeeId, urlTab]);

    // Process Payroll modal state
    const [isProcessOpen, setIsProcessOpen] = useState(false);
    const [processMonth, setProcessMonth] = useState(new Date().getMonth() + 1);
    const [processYear, setProcessYear] = useState(new Date().getFullYear());
    const [overtimeRate, setOvertimeRate] = useState(0);

    const payrolls = data?.data || [];
    const employees = empRes?.data || [];
    const history = historyRes?.data || null;

    const employeeOptions = useMemo(() => (
        employees.map((e) => ({
            value: e._id,
            label: `${e.employeeCode || ''} — ${e.fullName || `${e.firstName || ''} ${e.lastName || ''}`.trim()}${e.departmentId?.name ? ` (${e.departmentId.name})` : ''}`,
        }))
    ), [employees]);

    const handleSelectEmployee = (val) => {
        setSelectedEmployeeId(val);
        setHistorySubTab('payslips');
        if (val) {
            setSearchParams({ employeeId: val });
        } else {
            setSearchParams({});
        }
    };

    // Yearly totals for Payroll Runs overview boxes
    const totals = useMemo(() => {
        const gross = payrolls.reduce((s, p) => s + Number(p.totalGrossEarnings || 0), 0);
        const net = payrolls.reduce((s, p) => s + Number(p.totalNetPay || 0), 0);
        const epfEmp = payrolls.reduce((s, p) => s + Number(p.totalEpfEmployee || 0), 0);
        const epfEmpr = payrolls.reduce((s, p) => s + Number(p.totalEpfEmployer || 0), 0);
        const etf = payrolls.reduce((s, p) => s + Number(p.totalEtf || 0), 0);
        return {
            gross,
            net,
            epfEmp,
            epfEmpr,
            totalEpf: epfEmp + epfEmpr,
            etf,
            totalStatutory: epfEmp + epfEmpr + etf,
        };
    }, [payrolls]);

    const submitProcess = async () => {
        try {
            const result = await processM.mutateAsync({
                periodMonth: +processMonth,
                periodYear: +processYear,
                overtimeRatePerHour: +overtimeRate || 0,
            });
            setIsProcessOpen(false);
            navigate(`/payroll/${result.data._id}`);
        } catch { }
    };

    const handleGenerateSlip = async (monthOverride, yearOverride, otOverride) => {
        if (!selectedEmployeeId) {
            toast.error('Please select an employee first');
            return;
        }
        const m = Number(monthOverride ?? slipMonth);
        const y = Number(yearOverride ?? slipYear);
        const ot = Number(otOverride ?? slipOtRate) || 0;
        try {
            const res = await previewM.mutateAsync({
                employeeId: selectedEmployeeId,
                periodMonth: m,
                periodYear: y,
                overtimeRatePerHour: ot,
            });
            setPreviewData({
                ...res.data,
                periodMonth: m,
                periodYear: y,
                overtimeRatePerHour: ot,
            });
            setIsPreviewOpen(true);
        } catch { }
    };

    const previewSlipRef = useRef();
    const matchingSavedSlip = useMemo(() => {
        if (!history?.payslips || !previewData) return null;
        return history.payslips.find(
            (ps) => Number(ps.periodMonth) === Number(previewData.periodMonth)
                && Number(ps.periodYear) === Number(previewData.periodYear)
        ) || null;
    }, [history, previewData]);

    const handleDownloadPreviewPdf = () => {
        if (!previewData?.calculation || !history?.employee) return;
        const s = settingsRes?.data || {};
        const emp = history.employee;
        const calc = previewData.calculation;
        const periodLabel = `${months[previewData.periodMonth - 1]?.label || previewData.periodMonth} ${previewData.periodYear}`;
        exportReportToPdf({
            title: `PAYSLIP — ${periodLabel}`,
            subtitle: `${emp.fullName} (${emp.employeeCode})${matchingSavedSlip ? ` · Ref: ${matchingSavedSlip.payrollNumber}` : ' · Preview / Generated Slip'}`,
            filename: `payslip-${emp.employeeCode}-${previewData.periodYear}-${previewData.periodMonth}`,
            company: {
                name: s.companyName || 'JSS Studio',
                address: s.address || '',
                phone: companyPhones(s),
                email: s.email || '',
                logo: s.logoUrl,
            },
            summary: [
                { label: 'Basic Salary', value: fmt(calc.basicSalary) },
                { label: 'Gross Earnings', value: fmt(calc.grossEarnings) },
                { label: 'Total Deductions', value: fmt(calc.totalDeductions) },
                { label: 'Net Pay', value: fmt(calc.netPay) },
            ],
            sections: [
                {
                    title: 'Earnings',
                    headers: ['Component', 'Type', 'Amount (LKR)'],
                    rows: (calc.earnings || []).map((e) => [e.name, e.type || 'fixed', Number(e.amount || 0).toFixed(2)]),
                },
                {
                    title: 'Deductions',
                    headers: ['Component', 'Type', 'Amount (LKR)'],
                    rows: (calc.deductions || []).map((d) => [d.name, d.type || 'deduction', Number(d.amount || 0).toFixed(2)]),
                },
                {
                    title: 'Statutory Contributions (EPF / ETF)',
                    headers: ['Contribution', 'Rate', 'Amount (LKR)'],
                    rows: [
                        ['EPF Employee (deducted)', '8%', Number(calc.epfEmployeeContribution || 0).toFixed(2)],
                        ['EPF Employer (company)', '12%', Number(calc.epfEmployerContribution || 0).toFixed(2)],
                        ['Total EPF', '20%', Number((calc.epfEmployeeContribution || 0) + (calc.epfEmployerContribution || 0)).toFixed(2)],
                        ['ETF Employer (company)', '3%', Number(calc.etfContribution || 0).toFixed(2)],
                    ],
                },
            ],
        });
    };

    const runColumns = [
        {
            key: 'payrollNumber',
            label: 'Ref',
            render: (r) => <span className="text-xs font-medium tabular-nums text-gray-700">{r.payrollNumber}</span>,
        },
        { key: 'period', label: 'Period', render: (r) => `${months[r.periodMonth - 1]?.label} ${r.periodYear}` },
        { key: 'employees', label: 'Employees', render: (r) => <span className="tabular-nums">{r.totalEmployees}</span> },
        { key: 'gross', label: 'Gross', render: (r) => <span className="tabular-nums">{fmt(r.totalGrossEarnings)}</span> },
        { key: 'deductions', label: 'Deductions', render: (r) => <span className="tabular-nums text-red-600">{fmt(r.totalDeductions)}</span> },
        {
            key: 'epf',
            label: 'EPF (8% / 12%)',
            render: (r) => {
                const emp = Number(r.totalEpfEmployee || 0);
                const empr = Number(r.totalEpfEmployer || 0);
                if (emp <= 0 && empr <= 0) return <span className="text-xs text-gray-400">—</span>;
                return (
                    <div className="text-xs whitespace-nowrap tabular-nums">
                        <p className="text-blue-700 font-medium">8%: {fmt(emp)}</p>
                        <p className="text-indigo-700">12%: {fmt(empr)}</p>
                    </div>
                );
            },
        },
        {
            key: 'etf',
            label: 'ETF (3%)',
            render: (r) => {
                const etf = Number(r.totalEtf || 0);
                if (etf <= 0) return <span className="text-xs text-gray-400">—</span>;
                return <span className="text-xs font-medium tabular-nums text-amber-700 whitespace-nowrap">{fmt(etf)}</span>;
            },
        },
        { key: 'net', label: 'Net Pay', render: (r) => <span className="font-semibold tabular-nums text-[#0F2744]">{fmt(r.totalNetPay)}</span> },
        { key: 'status', label: 'Status', render: (r) => <Badge variant={statusVariant[r.status]}>{r.status}</Badge> },
        {
            key: 'actions', label: '', width: '50px', render: (r) => (
                <button
                    onClick={(e) => { e.stopPropagation(); navigate(`/payroll/${r._id}`); }}
                    className="p-1.5 hover:bg-gray-100 rounded"
                    title="View Payroll Sheet"
                >
                    <Eye size={16} />
                </button>
            ),
        },
    ];

    const exportRunsSummary = [
        { label: 'Year', value: year },
        { label: 'Payroll Runs', value: payrolls.length },
        { label: 'Total EPF (20%)', value: fmt(totals.totalEpf) },
        { label: 'Total ETF (3%)', value: fmt(totals.etf) },
        { label: 'Total Net Pay', value: fmt(totals.net) },
    ];
    const exportRunsSections = [{
        title: `Payroll Summary ${year}`,
        headers: ['Ref #', 'Period', 'Employees', 'Gross (LKR)', 'Deductions (LKR)', 'EPF 8% (LKR)', 'EPF 12% (LKR)', 'Total EPF (LKR)', 'ETF 3% (LKR)', 'Net Pay (LKR)', 'Status'],
        rows: payrolls.map((p) => {
            const epfEmp = Number(p.totalEpfEmployee || 0);
            const epfEmpr = Number(p.totalEpfEmployer || 0);
            return [
                p.payrollNumber || '',
                `${months[p.periodMonth - 1]?.label || p.periodMonth} ${p.periodYear}`,
                p.totalEmployees || 0,
                Number(p.totalGrossEarnings || 0).toFixed(2),
                Number(p.totalDeductions || 0).toFixed(2),
                epfEmp.toFixed(2),
                epfEmpr.toFixed(2),
                (epfEmp + epfEmpr).toFixed(2),
                Number(p.totalEtf || 0).toFixed(2),
                Number(p.totalNetPay || 0).toFixed(2),
                p.status || '',
            ];
        }),
    }];

    // History table columns
    const payslipHistoryColumns = [
        {
            key: 'period',
            label: 'Period',
            render: (r) => (
                <div>
                    <p className="font-medium text-sm">{months[r.periodMonth - 1]?.label} {r.periodYear}</p>
                    <p className="text-xs text-gray-500 tabular-nums">{r.payrollNumber}</p>
                </div>
            ),
        },
        {
            key: 'attendance',
            label: 'Attendance',
            render: (r) => (
                <div className="text-xs tabular-nums whitespace-nowrap">
                    <p>{r.daysPresent}/{r.workingDays} present</p>
                    {r.overtimeHours > 0 && <p className="text-emerald-700 font-medium">OT: {r.overtimeHours}h</p>}
                    {r.unpaidLeaveDays > 0 && <p className="text-red-600">Unpaid: {r.unpaidLeaveDays}d</p>}
                </div>
            ),
        },
        { key: 'basic', label: 'Basic', render: (r) => <span className="tabular-nums text-xs">{fmt(r.basicSalary)}</span> },
        { key: 'gross', label: 'Gross', render: (r) => <span className="tabular-nums text-xs font-medium">{fmt(r.grossEarnings)}</span> },
        {
            key: 'loanAdv',
            label: 'Loan / Adv.',
            render: (r) => (
                <div className="text-xs tabular-nums whitespace-nowrap">
                    {r.loanDeducted > 0 && <p className="text-red-600">Loan: -{fmt(r.loanDeducted)}</p>}
                    {r.advanceDeducted > 0 && <p className="text-red-600">Adv: -{fmt(r.advanceDeducted)}</p>}
                    {!r.loanDeducted && !r.advanceDeducted && <span className="text-gray-400">—</span>}
                </div>
            ),
        },
        {
            key: 'epf',
            label: 'EPF (8% / 12%)',
            render: (r) => (
                <div className="text-xs tabular-nums whitespace-nowrap">
                    <p className="text-blue-700">8%: {fmt(r.epfEmployeeContribution)}</p>
                    <p className="text-indigo-700">12%: {fmt(r.epfEmployerContribution)}</p>
                </div>
            ),
        },
        {
            key: 'etf',
            label: 'ETF (3%)',
            render: (r) => <span className="text-xs tabular-nums text-amber-700 whitespace-nowrap">{fmt(r.etfContribution)}</span>,
        },
        {
            key: 'ded',
            label: 'Total Ded.',
            render: (r) => <span className="text-xs tabular-nums text-red-600 font-medium">{fmt(r.totalDeductions)}</span>,
        },
        {
            key: 'net',
            label: 'Net Pay',
            render: (r) => <span className="text-sm tabular-nums font-bold text-[#0F2744] whitespace-nowrap">{fmt(r.netPay)}</span>,
        },
        {
            key: 'status',
            label: 'Status',
            render: (r) => <Badge variant={statusVariant[r.paymentStatus === 'paid' ? 'paid' : r.payrollStatus]}>{r.paymentStatus === 'paid' ? 'paid' : r.payrollStatus}</Badge>,
        },
        {
            key: 'slip',
            label: 'Slip',
            width: '120px',
            render: (r) => (
                <Button
                    size="sm"
                    variant="outline"
                    onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/payroll/${r.payrollId}/payslip/${selectedEmployeeId}`);
                    }}
                    className="whitespace-nowrap"
                >
                    <FileText size={13} className="mr-1" /> Slip
                </Button>
            ),
        },
    ];

    const loanColumns = [
        { key: 'amount', label: 'Loan Amount', render: (r) => <span className="font-medium tabular-nums">{fmt(r.amount)}</span> },
        { key: 'inst', label: 'Monthly Inst.', render: (r) => <span className="tabular-nums">{fmt(r.monthlyInstallment)}</span> },
        { key: 'progress', label: 'Installments', render: (r) => <span className="tabular-nums">{r.paidInstallments || 0} / {r.totalInstallments || 1}</span> },
        { key: 'remaining', label: 'Remaining', render: (r) => <span className="font-semibold tabular-nums text-red-600">{fmt(r.remainingBalance)}</span> },
        { key: 'start', label: 'Start Period', render: (r) => `${months[r.startMonth - 1]?.label || r.startMonth} ${r.startYear}` },
        { key: 'reason', label: 'Reason', render: (r) => r.reason || '—' },
        { key: 'status', label: 'Status', render: (r) => <Badge variant={statusVariant[r.status]}>{r.status}</Badge> },
    ];

    const advanceColumns = [
        { key: 'amount', label: 'Amount', render: (r) => <span className="font-medium tabular-nums">{fmt(r.amount)}</span> },
        { key: 'period', label: 'Deduct Period', render: (r) => `${months[r.deductMonth - 1]?.label || r.deductMonth} ${r.deductYear}` },
        { key: 'reason', label: 'Reason', render: (r) => r.reason || '—' },
        { key: 'createdAt', label: 'Requested', render: (r) => fmtDate(r.createdAt) },
        { key: 'status', label: 'Status', render: (r) => <Badge variant={statusVariant[r.status]}>{r.status}</Badge> },
    ];

    const overtimeColumns = [
        { key: 'date', label: 'Date', render: (r) => fmtDate(r.date) },
        { key: 'hours', label: 'Hours', render: (r) => <span className="tabular-nums font-medium">{r.hours}h</span> },
        { key: 'rate', label: 'Rate / Mult.', render: (r) => <span className="tabular-nums text-xs">{r.hourlyRate > 0 ? fmt(r.hourlyRate) : `${r.rateMultiplier || 1.5}×`}</span> },
        { key: 'amount', label: 'Amount', render: (r) => <span className="tabular-nums font-medium">{r.amount > 0 ? fmt(r.amount) : 'Auto'}</span> },
        { key: 'reason', label: 'Reason', render: (r) => r.reason || '—' },
        { key: 'status', label: 'Status', render: (r) => <Badge variant={statusVariant[r.status]}>{r.status}</Badge> },
    ];

    const leaveColumns = [
        { key: 'leaveNumber', label: 'Ref', render: (r) => <span className="text-xs tabular-nums">{r.leaveNumber || '—'}</span> },
        { key: 'leaveType', label: 'Type', render: (r) => <Badge variant="default">{r.leaveType}</Badge> },
        { key: 'dates', label: 'Period', render: (r) => `${fmtDate(r.fromDate)} — ${fmtDate(r.toDate)}` },
        { key: 'days', label: 'Days', render: (r) => <span className="tabular-nums font-medium">{r.numberOfDays}{r.isHalfDay ? ' (half)' : ''}</span> },
        { key: 'reason', label: 'Reason', render: (r) => r.reason || '—' },
        { key: 'status', label: 'Status', render: (r) => <Badge variant={statusVariant[r.status]}>{r.status}</Badge> },
    ];

    // Full Employee History Export config
    const historyExportSummary = history ? [
        { label: 'Employee', value: `${history.employee.fullName} (${history.employee.employeeCode})` },
        { label: 'Total Gross Earned', value: fmt(history.summary.totalGrossEarned) },
        { label: 'Total Net Paid', value: fmt(history.summary.totalNetPaid) },
        { label: 'Total EPF (20%)', value: fmt(history.summary.totalEpf) },
        { label: 'Total ETF (3%)', value: fmt(history.summary.totalEtf) },
        { label: 'Loan Remaining', value: fmt(history.summary.totalLoanRemaining) },
    ] : [];

    const historyExportSections = history ? [
        {
            title: 'Payslip History',
            headers: ['Ref #', 'Period', 'Present', 'OT (h)', 'Basic', 'Gross', 'Loan Ded.', 'Adv. Ded.', 'EPF 8%', 'EPF 12%', 'ETF 3%', 'APIT', 'Total Ded.', 'Net Pay', 'Status'],
            rows: history.payslips.map((p) => [
                p.payrollNumber || '',
                `${months[p.periodMonth - 1]?.label || p.periodMonth} ${p.periodYear}`,
                `${p.daysPresent || 0}/${p.workingDays || 0}`,
                Number(p.overtimeHours || 0).toFixed(1),
                Number(p.basicSalary || 0).toFixed(2),
                Number(p.grossEarnings || 0).toFixed(2),
                Number(p.loanDeducted || 0).toFixed(2),
                Number(p.advanceDeducted || 0).toFixed(2),
                Number(p.epfEmployeeContribution || 0).toFixed(2),
                Number(p.epfEmployerContribution || 0).toFixed(2),
                Number(p.etfContribution || 0).toFixed(2),
                Number(p.apitAmount || 0).toFixed(2),
                Number(p.totalDeductions || 0).toFixed(2),
                Number(p.netPay || 0).toFixed(2),
                p.paymentStatus === 'paid' ? 'paid' : p.payrollStatus,
            ]),
        },
        {
            title: 'Loans',
            headers: ['Amount', 'Monthly Inst.', 'Paid/Total', 'Remaining', 'Start', 'Reason', 'Status'],
            rows: history.loans.map((l) => [
                Number(l.amount || 0).toFixed(2),
                Number(l.monthlyInstallment || 0).toFixed(2),
                `${l.paidInstallments || 0}/${l.totalInstallments || 1}`,
                Number(l.remainingBalance || 0).toFixed(2),
                `${months[l.startMonth - 1]?.label || l.startMonth} ${l.startYear}`,
                l.reason || '',
                l.status,
            ]),
        },
        {
            title: 'Advances',
            headers: ['Amount', 'Deduct Period', 'Reason', 'Status'],
            rows: history.advances.map((a) => [
                Number(a.amount || 0).toFixed(2),
                `${months[a.deductMonth - 1]?.label || a.deductMonth} ${a.deductYear}`,
                a.reason || '',
                a.status,
            ]),
        },
    ] : [];

    // Payroll Payments Export config
    const paymentColumns = [
        {
            key: 'payrollNumber',
            label: 'Payroll #',
            render: (r) => <span className="text-xs font-medium tabular-nums text-gray-700">{r.payrollNumber}</span>,
        },
        {
            key: 'period',
            label: 'Period',
            render: (r) => <span className="font-medium">{months[r.periodMonth - 1]?.label} {r.periodYear}</span>,
        },
        { key: 'paidAt', label: 'Paid Date', render: (r) => <span className="text-xs text-gray-600 tabular-nums">{fmtDate(r.paidAt)}</span> },
        { key: 'employees', label: 'Employees', render: (r) => <span className="tabular-nums">{r.totalEmployees}</span> },
        {
            key: 'method',
            label: 'Method',
            render: (r) => (
                <Badge variant="info" size="sm" className="uppercase">
                    {(r.paymentMethod || 'bank_transfer').replace('_', ' ')}
                </Badge>
            ),
        },
        {
            key: 'bank',
            label: 'Bank Account / Ref',
            render: (r) => (
                <div className="text-xs text-gray-600 tabular-nums">
                    {r.bankAccountId?.accountName && (
                        <p className="font-medium text-gray-900">
                            {r.bankAccountId.accountName} ({r.bankAccountId.bankName})
                        </p>
                    )}
                    {r.chequeNumber
                        ? <p>CHQ: {r.chequeNumber}</p>
                        : r.paymentReference && <p>Ref: {r.paymentReference}</p>}
                    {!r.bankAccountId?.accountName && !r.chequeNumber && !r.paymentReference && '—'}
                </div>
            ),
        },
        {
            key: 'netPaid',
            label: 'Net Paid',
            render: (r) => <span className="font-bold tabular-nums text-emerald-700 whitespace-nowrap">{fmt(r.totalNetPay)}</span>,
        },
        {
            key: 'actions',
            label: 'View',
            width: '60px',
            render: (r) => (
                <button
                    onClick={(e) => { e.stopPropagation(); navigate(`/payroll/${r._id}`); }}
                    className="p-1.5 hover:bg-blue-50 text-blue-600 rounded"
                    title="View Payroll"
                >
                    <Eye size={16} />
                </button>
            ),
        },
    ];

    const exportPaymentsSummary = [
        { label: 'Total Disbursed', value: fmt(paymentsSummary.totalPaid) },
        { label: 'Paid Payroll Runs', value: paymentsSummary.totalPayrolls || 0 },
        { label: 'Employees Paid', value: paymentsSummary.totalEmployeesPaid || 0 },
    ];
    const exportPaymentsSections = [{
        title: `Payroll Payments ${year || ''}`.trim(),
        headers: ['Payroll #', 'Period', 'Paid Date', 'Employees', 'Method', 'Bank / Ref', 'Net Paid (LKR)'],
        rows: payments.map((p) => [
            p.payrollNumber || '',
            `${months[p.periodMonth - 1]?.label || p.periodMonth} ${p.periodYear}`,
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
        <div>
            <PageHeader
                title="Payroll"
                description="Monthly payroll processing, EPF/ETF totals, payments, employee finance history & slip generation"
                actions={
                    <>
                        {activeTab === 'runs' ? (
                            <ReportExportButtons
                                title="Payroll Summary Report"
                                subtitle={`Year ${year}`}
                                filename={`payroll-summary-${year}`}
                                summary={exportRunsSummary}
                                sections={exportRunsSections}
                                orientation="landscape"
                                disabled={payrolls.length === 0}
                            />
                        ) : activeTab === 'payments' ? (
                            <ReportExportButtons
                                title="Payroll Payments Report"
                                subtitle={year ? `Year ${year}` : 'All Years'}
                                filename={`payroll-payments-${year || 'all'}`}
                                summary={exportPaymentsSummary}
                                sections={exportPaymentsSections}
                                orientation="landscape"
                                disabled={payments.length === 0}
                            />
                        ) : (
                            <ReportExportButtons
                                title={history ? `Employee Finance History — ${history.employee.fullName}` : 'Employee Finance History'}
                                subtitle={history ? `${history.employee.employeeCode} · ${history.employee.department}` : ''}
                                filename={history ? `finance-history-${history.employee.employeeCode}` : 'employee-finance-history'}
                                summary={historyExportSummary}
                                sections={historyExportSections}
                                orientation="landscape"
                                disabled={!history}
                            />
                        )}
                        <Button variant="primary" onClick={() => setIsProcessOpen(true)}>
                            <Play size={16} className="mr-1.5" /> Process Payroll
                        </Button>
                    </>
                }
            />

            {/* Segmented Tab Switcher */}
            <div className="inline-flex flex-wrap rounded-lg border border-gray-200 bg-white p-1 mb-5 shadow-sm">
                <button
                    type="button"
                    onClick={() => { setActiveTab('runs'); setSearchParams({}); }}
                    className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                        activeTab === 'runs'
                            ? 'bg-primary-600 text-white shadow-sm'
                            : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                    }`}
                >
                    <DollarSign size={15} /> Payroll Runs
                </button>
                <button
                    type="button"
                    onClick={() => { setActiveTab('payments'); setSearchParams({ tab: 'payments' }); }}
                    className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                        activeTab === 'payments'
                            ? 'bg-primary-600 text-white shadow-sm'
                            : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                    }`}
                >
                    <Wallet size={15} /> Payroll Payments
                </button>
                <button
                    type="button"
                    onClick={() => {
                        setActiveTab('history');
                        setSearchParams(selectedEmployeeId ? { employeeId: selectedEmployeeId } : { tab: 'history' });
                    }}
                    className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                        activeTab === 'history'
                            ? 'bg-primary-600 text-white shadow-sm'
                            : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                    }`}
                >
                    <History size={15} /> Employee Finance History &amp; Slip
                </button>
            </div>

            {activeTab === 'runs' && (
                <>
                    {/* 4 Unified Pastel Overview Boxes */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-5">
                        <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                            <p className="text-xs font-medium">Total Payroll Runs</p>
                            <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{payrolls.length}</p>
                            <p className="text-xs opacity-75 mt-0.5 truncate">Year {year}</p>
                        </div>
                        <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                            <p className="text-xs font-medium">Total EPF (20%)</p>
                            <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{fmt(totals.totalEpf)}</p>
                            <p className="text-xs opacity-75 mt-0.5 truncate">8%: {fmt(totals.epfEmp)} · 12%: {fmt(totals.epfEmpr)}</p>
                        </div>
                        <div className="border rounded-lg p-3.5 bg-amber-50 text-amber-700 border-amber-200 min-w-0">
                            <p className="text-xs font-medium">Total ETF (3%)</p>
                            <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{fmt(totals.etf)}</p>
                            <p className="text-xs opacity-75 mt-0.5 truncate">Statutory Total: {fmt(totals.totalStatutory)}</p>
                        </div>
                        <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                            <p className="text-xs font-medium">Total Net Pay</p>
                            <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{fmt(totals.net)}</p>
                            <p className="text-xs opacity-75 mt-0.5 truncate">Gross: {fmt(totals.gross)}</p>
                        </div>
                    </div>

                    <Card>
                        <div className="p-4 border-b flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <label className="text-xs font-medium text-gray-600">Year</label>
                                <div className="w-28">
                                    <Input type="number" value={year} onChange={(e) => setYear(e.target.value)} />
                                </div>
                                {Number(year) !== new Date().getFullYear() && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setYear(new Date().getFullYear())}
                                        className="h-[38px]"
                                    >
                                        <X size={14} className="mr-1" /> Clear
                                    </Button>
                                )}
                            </div>
                            <span className="text-xs text-gray-500">{payrolls.length} payroll run(s)</span>
                        </div>
                        {payrolls.length === 0 ? (
                            <EmptyState
                                icon={DollarSign}
                                title={`No payroll for ${year}`}
                                description="Process monthly payroll to generate payslips and EPF/ETF records"
                            />
                        ) : (
                            <Table columns={runColumns} data={payrolls} onRowClick={(r) => navigate(`/payroll/${r._id}`)} />
                        )}
                    </Card>
                </>
            )}

            {activeTab === 'payments' && (
                <>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-5">
                        <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                            <p className="text-xs font-medium">Total Disbursed</p>
                            <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{fmt(paymentsSummary.totalPaid)}</p>
                            <p className="text-xs opacity-75 mt-0.5">Salary payments</p>
                        </div>
                        <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                            <p className="text-xs font-medium">Paid Payroll Runs</p>
                            <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{paymentsSummary.totalPayrolls || 0}</p>
                            <p className="text-xs opacity-75 mt-0.5">Completed runs</p>
                        </div>
                        <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                            <p className="text-xs font-medium">Employee Payslips Paid</p>
                            <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{paymentsSummary.totalEmployeesPaid || 0}</p>
                            <p className="text-xs opacity-75 mt-0.5">Total payslips</p>
                        </div>
                    </div>

                    <Card>
                        <div className="p-4 border-b flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <label className="text-xs font-medium text-gray-600">Year</label>
                                <div className="w-28">
                                    <Input type="number" value={year} onChange={(e) => setYear(e.target.value)} />
                                </div>
                                {Number(year) !== new Date().getFullYear() && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setYear(new Date().getFullYear())}
                                        className="h-[38px]"
                                    >
                                        <X size={14} className="mr-1" /> Clear
                                    </Button>
                                )}
                            </div>
                            <span className="text-xs text-gray-500">{payments.length} payment(s)</span>
                        </div>
                        {paymentsLoading ? (
                            <div className="py-16 text-center text-sm text-gray-500">Loading payroll payments...</div>
                        ) : payments.length === 0 ? (
                            <EmptyState
                                icon={Wallet}
                                title="No salary payments yet"
                                description="Approve and mark a monthly payroll as paid to record salary disbursements here."
                            />
                        ) : (
                            <Table columns={paymentColumns} data={payments} onRowClick={(r) => navigate(`/payroll/${r._id}`)} />
                        )}
                    </Card>
                </>
            )}

            {activeTab === 'history' && (
                <div className="space-y-5">
                    {/* Employee Selector + Slip Generator Bar */}
                    <Card className="p-4">
                        <div className="flex flex-wrap items-end gap-3">
                            <div className="flex-1 min-w-[240px]">
                                <Select
                                    label="Select Employee"
                                    placeholder="Search & choose an employee..."
                                    options={employeeOptions}
                                    value={selectedEmployeeId}
                                    onChange={(e) => handleSelectEmployee(e.target.value)}
                                />
                            </div>
                            <div className="w-36">
                                <Select
                                    label="Slip Month"
                                    options={months}
                                    value={slipMonth}
                                    onChange={(e) => setSlipMonth(e.target.value)}
                                />
                            </div>
                            <div className="w-24">
                                <Input
                                    label="Year"
                                    type="number"
                                    value={slipYear}
                                    onChange={(e) => setSlipYear(e.target.value)}
                                />
                            </div>
                            <Button
                                variant="primary"
                                onClick={() => handleGenerateSlip()}
                                loading={previewM.isPending}
                                disabled={!selectedEmployeeId}
                                className="h-[38px] whitespace-nowrap"
                            >
                                <FileText size={15} className="mr-1.5" /> Generate Slip
                            </Button>
                            {selectedEmployeeId && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        handleSelectEmployee('');
                                        setSlipMonth(new Date().getMonth() + 1);
                                        setSlipYear(new Date().getFullYear());
                                    }}
                                    className="h-[38px]"
                                >
                                    <X size={14} className="mr-1" /> Clear
                                </Button>
                            )}
                        </div>
                    </Card>

                    {!selectedEmployeeId ? (
                        <Card>
                            <EmptyState
                                icon={UserCheck}
                                title="Select an Employee"
                                description="Choose an employee above to view their full financial history (payslips, EPF/ETF, loans, advances, overtime, leaves) and generate a payslip."
                            />
                        </Card>
                    ) : historyLoading ? (
                        <Card className="py-16 text-center text-sm text-gray-500">Loading employee financial history...</Card>
                    ) : !history ? (
                        <Card>
                            <EmptyState icon={UserCheck} title="Employee not found" description="Try selecting another employee." />
                        </Card>
                    ) : (
                        <>
                            {/* Employee Profile Strip */}
                            <Card className="p-4 sm:p-5">
                                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                    <div className="flex items-start gap-3.5 min-w-0">
                                        <div className="w-11 h-11 rounded-xl bg-primary-50 text-primary-700 border border-primary-200 flex items-center justify-center font-bold text-base shrink-0">
                                            {(history.employee.firstName?.[0] || '') + (history.employee.lastName?.[0] || '')}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <h3 className="text-base font-bold text-gray-900 truncate">{history.employee.fullName}</h3>
                                                <span className="text-xs text-gray-500 tabular-nums">({history.employee.employeeCode})</span>
                                                <Badge variant={history.employee.status === 'active' ? 'success' : 'warning'}>{history.employee.status}</Badge>
                                                <Badge variant={history.employee.epfEtfEnrolled ? 'info' : 'default'}>
                                                    {history.employee.epfEtfEnrolled ? `EPF/ETF Enrolled${history.employee.epfNumber ? ` · #${history.employee.epfNumber}` : ''}` : 'EPF/ETF Not Enrolled'}
                                                </Badge>
                                            </div>
                                            <p className="text-xs text-gray-600 mt-1">
                                                {history.employee.designation} · {history.employee.department} · {history.employee.employmentType} · Joined {fmtDate(history.employee.dateOfJoining)}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs border-t lg:border-t-0 pt-3 lg:pt-0">
                                        <div>
                                            <p className="text-gray-500">Basic Salary</p>
                                            <p className="font-bold text-sm text-gray-900 tabular-nums">{fmt(history.employee.basicSalary)}</p>
                                        </div>
                                        <div>
                                            <p className="text-gray-500">Salary Structure</p>
                                            <p className="font-medium text-gray-800">{history.employee.salaryStructure}</p>
                                        </div>
                                        <div>
                                            <p className="text-gray-500 flex items-center gap-1"><Landmark size={11} /> Bank Account</p>
                                            <p className="font-medium text-gray-800 tabular-nums">
                                                {history.employee.bankDetails?.bankName
                                                    ? `${history.employee.bankDetails.bankName} · ${history.employee.bankDetails.accountNumber || '—'}`
                                                    : '—'}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </Card>

                            {/* 6 Unified Pastel Financial Summary Cards */}
                            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
                                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                                    <p className="text-xs font-medium">Gross Earned</p>
                                    <p className="text-lg font-bold tabular-nums mt-0.5 truncate">{fmt(history.summary.totalGrossEarned)}</p>
                                    <p className="text-xs opacity-75 mt-0.5 truncate">{history.summary.totalPayrolls} payslip(s)</p>
                                </div>
                                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                                    <p className="text-xs font-medium">Total Net Paid</p>
                                    <p className="text-lg font-bold tabular-nums mt-0.5 truncate">{fmt(history.summary.totalNetPaid)}</p>
                                    <p className="text-xs opacity-75 mt-0.5 truncate">Ded: {fmt(history.summary.totalDeductions)}</p>
                                </div>
                                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                                    <p className="text-xs font-medium">Total EPF (20%)</p>
                                    <p className="text-lg font-bold tabular-nums mt-0.5 truncate">{fmt(history.summary.totalEpf)}</p>
                                    <p className="text-xs opacity-75 mt-0.5 truncate">8%: {fmt(history.summary.totalEpfEmployee)} · 12%: {fmt(history.summary.totalEpfEmployer)}</p>
                                </div>
                                <div className="border rounded-lg p-3.5 bg-amber-50 text-amber-700 border-amber-200 min-w-0">
                                    <p className="text-xs font-medium">Total ETF (3%)</p>
                                    <p className="text-lg font-bold tabular-nums mt-0.5 truncate">{fmt(history.summary.totalEtf)}</p>
                                    <p className="text-xs opacity-75 mt-0.5 truncate">Stat: {fmt(history.summary.totalStatutory)}</p>
                                </div>
                                <div className="border rounded-lg p-3.5 bg-red-50 text-red-700 border-red-200 min-w-0">
                                    <p className="text-xs font-medium">Loan Balance</p>
                                    <p className="text-lg font-bold tabular-nums mt-0.5 truncate">{fmt(history.summary.totalLoanRemaining)}</p>
                                    <p className="text-xs opacity-75 mt-0.5 truncate">Taken: {fmt(history.summary.totalLoanAmount)}</p>
                                </div>
                                <div className="border rounded-lg p-3.5 bg-purple-50 text-purple-700 border-purple-200 min-w-0">
                                    <p className="text-xs font-medium">Advances</p>
                                    <p className="text-lg font-bold tabular-nums mt-0.5 truncate">{fmt(history.summary.totalAdvanceApproved + history.summary.totalAdvancePending)}</p>
                                    <p className="text-xs opacity-75 mt-0.5 truncate">Ded: {fmt(history.summary.totalAdvanceDeducted)}</p>
                                </div>
                            </div>

                            {/* Attendance & Leave Summary Strip */}
                            <Card className="px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
                                <span className="font-semibold text-gray-700 flex items-center gap-1.5">
                                    <Clock size={13} className="text-primary-600" /> Attendance:
                                </span>
                                <span className="text-emerald-700 tabular-nums">Present: <strong>{history.attendanceSummary.present}</strong></span>
                                <span className="text-amber-700 tabular-nums">Late: <strong>{history.attendanceSummary.late}</strong> ({history.attendanceSummary.totalLateMinutes}m)</span>
                                <span className="text-gray-600 tabular-nums">Half Day: <strong>{history.attendanceSummary.halfDay}</strong></span>
                                <span className="text-red-600 tabular-nums">Absent: <strong>{history.attendanceSummary.absent}</strong></span>
                                <span className="text-blue-700 tabular-nums">OT Approved: <strong>{history.summary.totalOvertimeHours}h</strong> ({fmt(history.summary.totalApprovedOtAmount)})</span>
                                <span className="hidden sm:inline text-gray-300">|</span>
                                <span className="font-semibold text-gray-700 flex items-center gap-1.5">
                                    <Calendar size={13} className="text-primary-600" /> Leave Bal:
                                </span>
                                <span className="text-gray-700 tabular-nums">Annual: <strong>{history.employee.leaveBalances?.annual ?? 0}</strong></span>
                                <span className="text-gray-700 tabular-nums">Sick: <strong>{history.employee.leaveBalances?.sick ?? 0}</strong></span>
                                <span className="text-gray-700 tabular-nums">Casual: <strong>{history.employee.leaveBalances?.casual ?? 0}</strong></span>
                                <span className="text-red-600 tabular-nums">Unpaid Taken: <strong>{history.leaveSummary.unpaidDays}d</strong></span>
                            </Card>

                            {/* Sub-tabs for Full History Details */}
                            <Card>
                                <div className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex flex-wrap gap-1.5">
                                        {[
                                            { id: 'payslips', label: `Payslips (${history.payslips.length})` },
                                            { id: 'loans', label: `Loans (${history.loans.length})` },
                                            { id: 'advances', label: `Advances (${history.advances.length})` },
                                            { id: 'overtime', label: `Overtime (${history.overtimes.length})` },
                                            { id: 'leaves', label: `Leaves (${history.leaves.length})` },
                                        ].map((t) => (
                                            <button
                                                key={t.id}
                                                type="button"
                                                onClick={() => setHistorySubTab(t.id)}
                                                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                                                    historySubTab === t.id
                                                        ? 'bg-primary-600 text-white'
                                                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                                }`}
                                            >
                                                {t.label}
                                            </button>
                                        ))}
                                    </div>
                                    <span className="text-xs text-gray-500">
                                        Use <strong>Generate Slip</strong> above for any period or click <strong>Slip</strong> on a processed row
                                    </span>
                                </div>

                                {historySubTab === 'payslips' && (
                                    history.payslips.length === 0 ? (
                                        <EmptyState
                                            icon={FileText}
                                            title="No processed payslips yet"
                                            description="Click 'Generate Slip' above to preview & download a live payslip for this employee for any month."
                                        />
                                    ) : (
                                        <Table columns={payslipHistoryColumns} data={history.payslips} />
                                    )
                                )}
                                {historySubTab === 'loans' && (
                                    history.loans.length === 0 ? (
                                        <EmptyState icon={CreditCard} title="No loans recorded" description="This employee has no loan history." />
                                    ) : (
                                        <Table columns={loanColumns} data={history.loans} />
                                    )
                                )}
                                {historySubTab === 'advances' && (
                                    history.advances.length === 0 ? (
                                        <EmptyState icon={DollarSign} title="No salary advances" description="This employee has no advance history." />
                                    ) : (
                                        <Table columns={advanceColumns} data={history.advances} />
                                    )
                                )}
                                {historySubTab === 'overtime' && (
                                    history.overtimes.length === 0 ? (
                                        <EmptyState icon={Clock} title="No overtime records" description="This employee has no overtime requests." />
                                    ) : (
                                        <Table columns={overtimeColumns} data={history.overtimes} />
                                    )
                                )}
                                {historySubTab === 'leaves' && (
                                    history.leaves.length === 0 ? (
                                        <EmptyState icon={Calendar} title="No leave requests" description="This employee has no leave history." />
                                    ) : (
                                        <Table columns={leaveColumns} data={history.leaves} />
                                    )
                                )}
                            </Card>
                        </>
                    )}
                </div>
            )}

            {/* Process Monthly Payroll Modal */}
            <Modal isOpen={isProcessOpen} onClose={() => setIsProcessOpen(false)} title="Process Monthly Payroll" size="md">
                <div className="p-6 space-y-4">
                    <div className="bg-amber-50 border border-amber-200 rounded p-3 text-sm text-amber-900">
                        <strong>Before processing:</strong> ensure attendance for this month is marked and leaves are approved.
                        EPF 8% employee + 12% employer, ETF 3%, and APIT income tax will be auto-calculated.
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <Select
                            label="Month"
                            required
                            options={months}
                            value={processMonth}
                            onChange={(e) => setProcessMonth(e.target.value)}
                        />
                        <Input
                            label="Year"
                            required
                            type="number"
                            value={processYear}
                            onChange={(e) => setProcessYear(e.target.value)}
                        />
                    </div>
                    <Input
                        label="Overtime Rate Override (LKR per hour)"
                        type="number"
                        step="0.01"
                        min="0"
                        value={overtimeRate}
                        onChange={(e) => setOvertimeRate(e.target.value)}
                        placeholder="0 = auto from Attendance Policy"
                    />
                    <p className="text-xs text-gray-500">
                        Leave as <strong>0</strong> to auto-calculate OT from each employee&apos;s Attendance Policy (default 1.5× basic hourly rate).
                    </p>
                </div>
                <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                    <Button variant="outline" onClick={() => setIsProcessOpen(false)}>Cancel</Button>
                    <Button variant="primary" onClick={submitProcess} loading={processM.isPending}>Process</Button>
                </div>
            </Modal>

            {/* Generated / Preview Payslip Modal */}
            <Modal
                isOpen={isPreviewOpen}
                onClose={() => setIsPreviewOpen(false)}
                title={previewData ? `Generated Payslip — ${months[previewData.periodMonth - 1]?.label} ${previewData.periodYear}` : 'Generated Payslip'}
                size="lg"
            >
                {previewData && history?.employee && (() => {
                    const calc = previewData.calculation;
                    const emp = history.employee;
                    return (
                        <div>
                            <div ref={previewSlipRef} className="p-6 space-y-5 max-h-[75vh] print:max-h-none overflow-y-auto print:overflow-visible">
                                {/* Top banner */}
                                <div className="rounded-xl bg-[#0F2744] text-white p-4 flex flex-wrap items-center justify-between gap-3 border-b-4 border-[#EA6A12]">
                                    <div>
                                        <p className="text-xs text-slate-300">
                                            {matchingSavedSlip ? `Official Ref: ${matchingSavedSlip.payrollNumber} (${matchingSavedSlip.payrollStatus})` : 'Live Preview Slip (not yet saved to a payroll run)'}
                                        </p>
                                        <p className="text-lg font-bold">{emp.fullName} <span className="text-sm font-normal text-slate-300">({emp.employeeCode})</span></p>
                                        <p className="text-xs text-slate-300">{emp.designation} · {emp.department}</p>
                                    </div>
                                    <div className="text-left sm:text-right">
                                        <p className="text-xs text-slate-300">{months[previewData.periodMonth - 1]?.label} {previewData.periodYear}</p>
                                        <p className="text-xs text-slate-300">EPF #: {emp.epfNumber || '—'}</p>
                                        <p className="text-xs text-slate-300">Bank: {emp.bankDetails?.bankName || '—'} {emp.bankDetails?.accountNumber || ''}</p>
                                    </div>
                                </div>

                                {/* Optional OT rate recalculation */}
                                <div className="no-print flex flex-wrap items-end justify-between gap-3 bg-gray-50 border rounded-lg p-3">
                                    <div className="flex items-end gap-2">
                                        <div className="w-48">
                                            <Input
                                                label="OT Rate Override (LKR/hr)"
                                                type="number"
                                                min="0"
                                                step="0.01"
                                                value={slipOtRate}
                                                onChange={(e) => setSlipOtRate(e.target.value)}
                                                placeholder="0 = auto policy"
                                            />
                                        </div>
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => handleGenerateSlip(previewData.periodMonth, previewData.periodYear, slipOtRate)}
                                            loading={previewM.isPending}
                                            className="h-[38px]"
                                        >
                                            Recalculate
                                        </Button>
                                    </div>
                                    {matchingSavedSlip && (
                                        <Button
                                            size="sm"
                                            variant="outline"
                                            onClick={() => {
                                                setIsPreviewOpen(false);
                                                navigate(`/payroll/${matchingSavedSlip.payrollId}/payslip/${emp._id}`);
                                            }}
                                        >
                                            Open Official Saved Slip
                                        </Button>
                                    )}
                                </div>

                                {/* Attendance strip */}
                                <div className="grid grid-cols-2 sm:grid-cols-5 print:grid-cols-5 gap-3 text-center">
                                    {[
                                        { label: 'Working Days', value: calc.workingDays },
                                        { label: 'Present', value: calc.daysPresent },
                                        { label: 'Absent', value: calc.daysAbsent },
                                        { label: 'Unpaid Leave', value: calc.unpaidLeaveDays },
                                        { label: 'OT Hours', value: calc.overtimeHours },
                                    ].map((item) => (
                                        <div key={item.label} className="border rounded-lg p-2.5 bg-gray-50">
                                            <p className="text-xs text-gray-500">{item.label}</p>
                                            <p className="text-sm font-bold tabular-nums text-gray-900">{item.value ?? 0}</p>
                                        </div>
                                    ))}
                                </div>

                                {/* Earnings & Deductions */}
                                <div className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 gap-5">
                                    <div className="border rounded-lg overflow-hidden">
                                        <div className="px-4 py-2 bg-green-50 border-b border-green-200 text-xs font-semibold text-green-800 uppercase">Earnings</div>
                                        <table className="w-full text-sm">
                                            <tbody>
                                                {(calc.earnings || []).map((e, i) => (
                                                    <tr key={i} className="border-b last:border-b-0">
                                                        <td className="px-4 py-2 text-gray-700">{e.name}</td>
                                                        <td className="px-4 py-2 text-right tabular-nums">{fmt(e.amount)}</td>
                                                    </tr>
                                                ))}
                                                <tr className="bg-gray-50 font-semibold">
                                                    <td className="px-4 py-2">Gross Earnings</td>
                                                    <td className="px-4 py-2 text-right tabular-nums">{fmt(calc.grossEarnings)}</td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                    <div className="border rounded-lg overflow-hidden">
                                        <div className="px-4 py-2 bg-red-50 border-b border-red-200 text-xs font-semibold text-red-800 uppercase">Deductions</div>
                                        <table className="w-full text-sm">
                                            <tbody>
                                                {(calc.deductions || []).length === 0 ? (
                                                    <tr><td colSpan={2} className="px-4 py-3 text-xs text-gray-400 text-center">No deductions</td></tr>
                                                ) : (
                                                    (calc.deductions || []).map((d, i) => (
                                                        <tr key={i} className="border-b last:border-b-0">
                                                            <td className="px-4 py-2 text-gray-700">{d.name}</td>
                                                            <td className="px-4 py-2 text-right tabular-nums text-red-600">-{fmt(d.amount)}</td>
                                                        </tr>
                                                    ))
                                                )}
                                                <tr className="bg-gray-50 font-semibold">
                                                    <td className="px-4 py-2">Total Deductions</td>
                                                    <td className="px-4 py-2 text-right tabular-nums text-red-600">-{fmt(calc.totalDeductions)}</td>
                                                </tr>
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                {/* EPF / ETF Statutory Breakdown */}
                                <div className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-3">
                                    <div className="border rounded-lg p-3 bg-blue-50 text-blue-700 border-blue-200">
                                        <p className="text-xs font-medium flex items-center gap-1"><ShieldCheck size={13} /> EPF Employee (8%)</p>
                                        <p className="text-base font-bold tabular-nums mt-0.5">{fmt(calc.epfEmployeeContribution)}</p>
                                        <p className="text-xs opacity-75">Deducted from salary</p>
                                    </div>
                                    <div className="border rounded-lg p-3 bg-indigo-50 text-indigo-700 border-indigo-200">
                                        <p className="text-xs font-medium">EPF Employer (12%)</p>
                                        <p className="text-base font-bold tabular-nums mt-0.5">{fmt(calc.epfEmployerContribution)}</p>
                                        <p className="text-xs opacity-75">Company contribution</p>
                                    </div>
                                    <div className="border rounded-lg p-3 bg-amber-50 text-amber-700 border-amber-200">
                                        <p className="text-xs font-medium">ETF Employer (3%)</p>
                                        <p className="text-base font-bold tabular-nums mt-0.5">{fmt(calc.etfContribution)}</p>
                                        <p className="text-xs opacity-75">Company contribution</p>
                                    </div>
                                </div>

                                {/* Net Pay Banner */}
                                <div className="print-keep border-2 border-primary-600 rounded-lg p-4 bg-primary-50/40 flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <p className="text-xs font-semibold text-gray-600 uppercase">Net Take-Home Pay</p>
                                        <p className="text-xs text-gray-500">Gross ({fmt(calc.grossEarnings)}) − Deductions ({fmt(calc.totalDeductions)})</p>
                                    </div>
                                    <p className="text-2xl font-bold tabular-nums text-primary-700">{fmt(calc.netPay)}</p>
                                </div>
                                <p className="text-xs text-gray-500 text-center">{SYSTEM_CONTACT}</p>
                            </div>

                            <div className="flex flex-wrap justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                                <Button variant="outline" onClick={() => setIsPreviewOpen(false)}>Close</Button>
                                <Button variant="outline" onClick={() => choosePaperAndPrint(previewSlipRef.current, { title: 'Print payslip' })}>
                                    <Printer size={15} className="mr-1.5" /> Print
                                </Button>
                                <Button variant="danger" onClick={handleDownloadPreviewPdf}>
                                    <FileText size={15} className="mr-1.5" /> Download PDF
                                </Button>
                            </div>
                        </div>
                    );
                })()}
            </Modal>
        </div>
    );
}