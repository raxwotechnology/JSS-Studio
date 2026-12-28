import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
    ArrowLeft, TrendingUp, DollarSign, Activity, FileText,
    Receipt, CreditCard, Layers, Eye, Search, X,
} from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Select from '../components/ui/Select';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import { financialReportsApi } from '../features/reports/financialReportsApi';
import { invoicesApi } from '../features/invoices/invoicesApi';
import { expensesApi } from '../features/expenses/expensesApi';
import { billsApi } from '../features/bills/billsApi';
import { paymentsApi } from '../features/payments/paymentsApi';

const toDateStr = (d) => d.toISOString().slice(0, 10);

const getPresetRange = (preset) => {
    const now = new Date();
    if (preset === 'today') {
        const s = toDateStr(now);
        return { startDate: s, endDate: s };
    }
    if (preset === '7d') {
        const start = new Date(now);
        start.setDate(now.getDate() - 6);
        return { startDate: toDateStr(start), endDate: toDateStr(now) };
    }
    if (preset === 'last_month') {
        const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        const end = new Date(now.getFullYear(), now.getMonth(), 0);
        return { startDate: toDateStr(start), endDate: toDateStr(end) };
    }
    if (preset === 'year') {
        const start = new Date(now.getFullYear(), 0, 1);
        return { startDate: toDateStr(start), endDate: toDateStr(now) };
    }
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return { startDate: toDateStr(start), endDate: toDateStr(end) };
};

const fmt = (n) =>
    new Intl.NumberFormat('en-LK', {
        style: 'currency',
        currency: 'LKR',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(n || 0);

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-LK') : '—');

const statusVariant = {
    paid: 'success',
    partially_paid: 'info',
    unpaid: 'warning',
    overdue: 'danger',
    cancelled: 'default',
};

export default function FinancialReportPage() {
    const navigate = useNavigate();
    const defaultRange = useMemo(() => getPresetRange('this_month'), []);
    const [preset, setPreset] = useState('this_month');
    const [startDate, setStartDate] = useState(defaultRange.startDate);
    const [endDate, setEndDate] = useState(defaultRange.endDate);
    const [activeTab, setActiveTab] = useState('summary');

    // Per-tab filters
    const [invSearch, setInvSearch] = useState('');
    const [invStatus, setInvStatus] = useState('');
    const [expSearch, setExpSearch] = useState('');
    const [expCategory, setExpCategory] = useState('');
    const [expMethod, setExpMethod] = useState('');
    const [billSearch, setBillSearch] = useState('');
    const [billStatus, setBillStatus] = useState('');
    const [paySearch, setPaySearch] = useState('');
    const [payDirection, setPayDirection] = useState('');
    const [payMethod, setPayMethod] = useState('');

    const dateParams = useMemo(() => ({ startDate, endDate }), [startDate, endDate]);

    const { data: reportData, isLoading } = useQuery({
        queryKey: ['financial-reports', 'pnl', startDate, endDate],
        queryFn: () => financialReportsApi.getProfitAndLoss(dateParams),
    });
    const { data: invoicesRes, isLoading: loadingInv } = useQuery({
        queryKey: ['financial-report-invoices', startDate, endDate],
        queryFn: () => invoicesApi.list({ ...dateParams, limit: 200 }),
    });
    const { data: expensesRes, isLoading: loadingExp } = useQuery({
        queryKey: ['financial-report-expenses', startDate, endDate],
        queryFn: () => expensesApi.list({ ...dateParams, limit: 200 }),
    });
    const { data: billsRes, isLoading: loadingBills } = useQuery({
        queryKey: ['financial-report-bills', startDate, endDate],
        queryFn: () => billsApi.list({ ...dateParams, limit: 200 }),
    });
    const { data: paymentsRes, isLoading: loadingPay } = useQuery({
        queryKey: ['financial-report-payments', startDate, endDate],
        queryFn: () => paymentsApi.list({ ...dateParams, limit: 200 }),
    });

    const report = reportData?.data;
    const invoices = invoicesRes?.data || [];
    const expenses = expensesRes?.data || [];
    const bills = billsRes?.data || [];
    const payments = paymentsRes?.data || [];

    // Filtered views per tab
    const filteredInvoices = useMemo(() => {
        const q = invSearch.trim().toLowerCase();
        return invoices.filter((i) => {
            if (invStatus && i.paymentStatus !== invStatus) return false;
            if (q && !(
                i.invoiceNumber?.toLowerCase().includes(q) ||
                i.customerSnapshot?.name?.toLowerCase().includes(q)
            )) return false;
            return true;
        });
    }, [invoices, invSearch, invStatus]);

    const expenseCategoryOptions = useMemo(() => {
        const cats = Array.from(new Set(expenses.map((e) => e.category).filter(Boolean))).sort();
        return cats.map((c) => ({ value: c, label: c }));
    }, [expenses]);

    const filteredExpenses = useMemo(() => {
        const q = expSearch.trim().toLowerCase();
        return expenses.filter((e) => {
            if (expCategory && e.category !== expCategory) return false;
            if (expMethod && e.paymentMethod !== expMethod) return false;
            if (q && !(
                e.expenseNumber?.toLowerCase().includes(q) ||
                e.category?.toLowerCase().includes(q) ||
                e.description?.toLowerCase().includes(q)
            )) return false;
            return true;
        });
    }, [expenses, expSearch, expCategory, expMethod]);

    const filteredBills = useMemo(() => {
        const q = billSearch.trim().toLowerCase();
        return bills.filter((b) => {
            if (billStatus && b.paymentStatus !== billStatus) return false;
            if (q && !(
                b.billNumber?.toLowerCase().includes(q) ||
                b.supplierSnapshot?.name?.toLowerCase().includes(q)
            )) return false;
            return true;
        });
    }, [bills, billSearch, billStatus]);

    const filteredPayments = useMemo(() => {
        const q = paySearch.trim().toLowerCase();
        return payments.filter((p) => {
            const method = p.method || p.paymentMethod || '';
            const ref = p.reference || p.paymentReference || p.chequeNumber || '';
            if (payDirection && p.direction !== payDirection) return false;
            if (payMethod && method !== payMethod) return false;
            if (q && !(
                p.paymentNumber?.toLowerCase().includes(q) ||
                ref.toLowerCase().includes(q)
            )) return false;
            return true;
        });
    }, [payments, paySearch, payDirection, payMethod]);

    const applyPreset = (key) => {
        setPreset(key);
        const range = getPresetRange(key);
        setStartDate(range.startDate);
        setEndDate(range.endDate);
    };

    const exportSummary = report
        ? [
              { label: 'Total Revenue', value: fmt(report.revenue) },
              { label: 'Total Expenses', value: fmt(report.expenses) },
              { label: 'Gross Profit', value: fmt(report.grossProfit) },
              { label: 'Net Cash Flow', value: fmt(report.netCashFlow) },
          ]
        : [];

    const exportSections = report
        ? [
              {
                  title: 'Financial Summary',
                  headers: ['Line Item', 'Amount (LKR)'],
                  rows: [
                      ['Total Revenue (Invoiced)', Number(report.revenue || 0).toFixed(2)],
                      ['Total Expenses (Billed + Operating)', Number(report.expenses || 0).toFixed(2)],
                      ['Gross Profit', Number(report.grossProfit || 0).toFixed(2)],
                      ['Total Collected', Number(report.collected || 0).toFixed(2)],
                      ['Total Paid', Number(report.paid || 0).toFixed(2)],
                      ['Net Cash Flow', Number(report.netCashFlow || 0).toFixed(2)],
                      ['Accounts Receivable (AR)', Number(report.accountsReceivable?.total || 0).toFixed(2)],
                      ['Accounts Payable (AP)', Number(report.accountsPayable?.total || 0).toFixed(2)],
                  ],
              },
              ...(invoices.length > 0
                  ? [
                        {
                            title: 'Invoices (Revenue)',
                            headers: ['Invoice #', 'Date', 'Customer', 'Total (LKR)', 'Paid (LKR)', 'Balance (LKR)', 'Status'],
                            rows: invoices.map((i) => [
                                i.invoiceNumber || '',
                                fmtDate(i.invoiceDate),
                                i.customerSnapshot?.name || '',
                                Number(i.grandTotal || 0).toFixed(2),
                                Number(i.amountPaid || 0).toFixed(2),
                                Number(i.balanceDue || 0).toFixed(2),
                                (i.paymentStatus || '').replace('_', ' '),
                            ]),
                        },
                    ]
                  : []),
              ...(expenses.length > 0
                  ? [
                        {
                            title: 'Operating Expenses',
                            headers: ['Expense #', 'Date', 'Category', 'Method', 'Description', 'Amount (LKR)'],
                            rows: expenses.map((e) => [
                                e.expenseNumber || '',
                                fmtDate(e.date),
                                e.category || '',
                                (e.paymentMethod || '').replace('_', ' '),
                                e.description || '',
                                Number(e.amount || 0).toFixed(2),
                            ]),
                        },
                    ]
                  : []),
              ...(bills.length > 0
                  ? [
                        {
                            title: 'Supplier Bills',
                            headers: ['Bill #', 'Date', 'Supplier', 'Total (LKR)', 'Paid (LKR)', 'Balance (LKR)', 'Status'],
                            rows: bills.map((b) => [
                                b.billNumber || '',
                                fmtDate(b.billDate),
                                b.supplierSnapshot?.name || '',
                                Number(b.grandTotal || 0).toFixed(2),
                                Number(b.amountPaid || 0).toFixed(2),
                                Number(b.balanceDue || 0).toFixed(2),
                                (b.paymentStatus || '').replace('_', ' '),
                            ]),
                        },
                    ]
                  : []),
              ...(payments.length > 0
                  ? [
                        {
                            title: 'Payments',
                            headers: ['Payment #', 'Date', 'Direction', 'Method', 'Reference', 'Amount (LKR)'],
                            rows: payments.map((p) => [
                                p.paymentNumber || '',
                                fmtDate(p.paymentDate),
                                p.direction || '',
                                (p.method || p.paymentMethod || '').replace('_', ' '),
                                p.reference || p.paymentReference || p.chequeNumber || '—',
                                Number(p.amount || 0).toFixed(2),
                            ]),
                        },
                    ]
                  : []),
          ]
        : [];

    const tabs = [
        { key: 'summary', label: 'Summary', icon: Layers },
        { key: 'invoices', label: `Invoices (${invoices.length})`, icon: FileText },
        { key: 'expenses', label: `Expenses (${expenses.length})`, icon: Receipt },
        { key: 'bills', label: `Supplier Bills (${bills.length})`, icon: DollarSign },
        { key: 'payments', label: `Payments (${payments.length})`, icon: CreditCard },
    ];

    return (
        <div className="space-y-4">
            <PageHeader
                title="Financial Reports"
                description="View detailed Profit & Loss, Invoices, Expenses, Bills & Payments — export to Excel or PDF"
                actions={
                    <>
                        <Button variant="outline" size="sm" onClick={() => navigate('/finance-overview')} className="whitespace-nowrap">
                            <ArrowLeft size={15} className="mr-1.5" /> Finance Overview
                        </Button>
                        {activeTab === 'summary' && (
                            <ReportExportButtons
                                title="Financial Report (P&L & Ledger)"
                                subtitle={`Period: ${startDate} to ${endDate}`}
                                filename={`financial-report-${startDate}-to-${endDate}`}
                                disabled={!report}
                                orientation="landscape"
                                summary={exportSummary}
                                sections={exportSections}
                            />
                        )}
                    </>
                }
            />

            {/* Date Filter Bar */}
            <Card className="p-3.5">
                <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                        {[
                            { key: 'today', label: 'Today' },
                            { key: '7d', label: 'Last 7 Days' },
                            { key: 'this_month', label: 'This Month' },
                            { key: 'last_month', label: 'Last Month' },
                            { key: 'year', label: 'This Year' },
                        ].map((p) => (
                            <button
                                key={p.key}
                                type="button"
                                onClick={() => applyPreset(p.key)}
                                className={`px-3 py-1.5 rounded-lg text-[13px] font-medium transition cursor-pointer whitespace-nowrap focus:outline-none ${
                                    preset === p.key
                                        ? 'bg-[#0F2744] text-white shadow-xs'
                                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                }`}
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 whitespace-nowrap">
                                From
                            </span>
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => { setPreset('custom'); setStartDate(e.target.value); }}
                                className="h-[36px] w-[134px] px-2 text-[12px] font-medium text-gray-800 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                            />
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 whitespace-nowrap">
                                To
                            </span>
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => { setPreset('custom'); setEndDate(e.target.value); }}
                                className="h-[36px] w-[134px] px-2 text-[12px] font-medium text-gray-800 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                            />
                        </div>
                    </div>
                </div>
            </Card>

            {isLoading && !report ? (
                <div className="py-12 text-center text-gray-500">Loading financial report...</div>
            ) : report ? (
                <>
                    {/* KPI Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                        <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 flex items-center gap-3 min-w-0">
                            <div className="p-2 bg-blue-100/80 text-blue-700 rounded-lg shrink-0">
                                <TrendingUp size={18} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium truncate">Total Revenue</p>
                                <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate" title={fmt(report.revenue)}>
                                    {fmt(report.revenue)}
                                </p>
                                <p className="text-xs opacity-75 truncate">{invoices.length} billed invoice(s)</p>
                            </div>
                        </div>

                        <div className="border rounded-lg p-3.5 bg-red-50 text-red-700 border-red-200 flex items-center gap-3 min-w-0">
                            <div className="p-2 bg-red-100/80 text-red-700 rounded-lg shrink-0">
                                <Activity size={18} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium truncate">Total Expenses</p>
                                <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate" title={fmt(report.expenses)}>
                                    {fmt(report.expenses)}
                                </p>
                                <p className="text-xs opacity-75 truncate">{expenses.length} expense(s) · {bills.length} bill(s)</p>
                            </div>
                        </div>

                        <div
                            className={`border rounded-lg p-3.5 flex items-center gap-3 min-w-0 ${
                                report.grossProfit >= 0
                                    ? 'bg-green-50 text-green-700 border-green-200'
                                    : 'bg-orange-50 text-orange-700 border-orange-200'
                            }`}
                        >
                            <div
                                className={`p-2 rounded-lg shrink-0 ${
                                    report.grossProfit >= 0
                                        ? 'bg-green-100/80 text-green-700'
                                        : 'bg-orange-100/80 text-orange-700'
                                }`}
                            >
                                <DollarSign size={18} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium truncate">Gross Profit</p>
                                <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate" title={fmt(report.grossProfit)}>
                                    {fmt(report.grossProfit)}
                                </p>
                                <p className="text-xs opacity-75 truncate">Revenue − Expenses</p>
                            </div>
                        </div>

                        <div
                            className={`border rounded-lg p-3.5 flex items-center gap-3 min-w-0 ${
                                report.netCashFlow >= 0
                                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                    : 'bg-red-100 text-red-800 border-red-300'
                            }`}
                        >
                            <div
                                className={`p-2 rounded-lg shrink-0 ${
                                    report.netCashFlow >= 0
                                        ? 'bg-indigo-100/80 text-indigo-700'
                                        : 'bg-red-200/70 text-red-800'
                                }`}
                            >
                                <Activity size={18} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium truncate">Net Cash Flow</p>
                                <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate" title={fmt(report.netCashFlow)}>
                                    {fmt(report.netCashFlow)}
                                </p>
                                <p className="text-xs opacity-75 truncate">Collected − Paid</p>
                            </div>
                        </div>
                    </div>

                    {/* Report View Tabs */}
                    <div className="bg-white border border-gray-200 rounded-xl p-1.5 flex flex-wrap items-center gap-1">
                        {tabs.map((t) => (
                            <button
                                key={t.key}
                                type="button"
                                onClick={() => setActiveTab(t.key)}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-[13px] font-medium transition cursor-pointer whitespace-nowrap focus:outline-none ${
                                    activeTab === t.key
                                        ? 'bg-indigo-50 text-indigo-700 font-semibold'
                                        : 'text-gray-600 hover:text-gray-900 hover:bg-gray-100'
                                }`}
                            >
                                <t.icon size={15} /> {t.label}
                            </button>
                        ))}
                    </div>

                    {/* Tab Content */}
                    {activeTab === 'summary' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <Card className="p-0 overflow-hidden">
                                <div className="bg-gray-50 px-5 py-3 border-b text-sm font-bold text-gray-800">
                                    Cash Flow
                                </div>
                                <div className="p-5 space-y-2.5 text-sm">
                                    <div className="flex justify-between items-center">
                                        <span className="text-gray-600">Total Collected</span>
                                        <span className="font-semibold text-emerald-700 tabular-nums">{fmt(report.collected)}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-gray-600">Total Paid</span>
                                        <span className="font-semibold text-rose-600 tabular-nums">-{fmt(report.paid)}</span>
                                    </div>
                                    <div className="flex justify-between items-center pt-2.5 border-t font-bold">
                                        <span className="text-gray-900">Net Cash Flow</span>
                                        <span className={`tabular-nums ${report.netCashFlow >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                                            {fmt(report.netCashFlow)}
                                        </span>
                                    </div>
                                </div>
                            </Card>

                            <Card className="p-0 overflow-hidden">
                                <div className="bg-gray-50 px-5 py-3 border-b text-sm font-bold text-gray-800">
                                    Accounts Summary
                                </div>
                                <div className="p-5 space-y-2.5 text-sm">
                                    <div className="flex justify-between items-center">
                                        <span className="text-gray-600">Accounts Receivable (AR)</span>
                                        <span className="font-semibold text-blue-700 tabular-nums">
                                            {fmt(report.accountsReceivable?.total || 0)}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-gray-600">Accounts Payable (AP)</span>
                                        <span className="font-semibold text-orange-700 tabular-nums">
                                            {fmt(report.accountsPayable?.total || 0)}
                                        </span>
                                    </div>
                                    <div className="flex justify-between items-center pt-2.5 border-t">
                                        <span className="font-bold text-gray-900">Collection Efficiency</span>
                                        <span className="text-base font-bold text-gray-900 tabular-nums">
                                            {report.collectionEfficiency}%
                                        </span>
                                    </div>
                                </div>
                            </Card>
                        </div>
                    )}

                    {activeTab === 'invoices' && (
                        <Card className="overflow-hidden">
                            <div className="px-4 py-3 border-b bg-gray-50/70 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <h3 className="text-sm font-bold text-gray-800">
                                            Invoices ({filteredInvoices.length}{filteredInvoices.length !== invoices.length ? ` of ${invoices.length}` : ''})
                                        </h3>
                                        <p className="text-xs text-gray-500">Period: {startDate} to {endDate}</p>
                                    </div>
                                    <ReportExportButtons
                                        title="Invoices Report"
                                        subtitle={`Period: ${startDate} to ${endDate}${invStatus ? ` | Status: ${invStatus.replace('_', ' ')}` : ''}`}
                                        filename={`invoices-report-${startDate}-to-${endDate}`}
                                        orientation="landscape"
                                        disabled={filteredInvoices.length === 0}
                                        summary={[
                                            { label: 'Total Invoices', value: filteredInvoices.length },
                                            { label: 'Total Billed', value: fmt(filteredInvoices.reduce((s, i) => s + Number(i.grandTotal || 0), 0)) },
                                            { label: 'Total Paid', value: fmt(filteredInvoices.reduce((s, i) => s + Number(i.amountPaid || 0), 0)) },
                                            { label: 'Balance Due', value: fmt(filteredInvoices.reduce((s, i) => s + Number(i.balanceDue || 0), 0)) },
                                        ]}
                                        sections={[{
                                            title: 'Invoices',
                                            headers: ['Invoice #', 'Date', 'Customer', 'Total (LKR)', 'Paid (LKR)', 'Balance (LKR)', 'Status'],
                                            rows: filteredInvoices.map((i) => [
                                                i.invoiceNumber || '',
                                                fmtDate(i.invoiceDate),
                                                i.customerSnapshot?.name || '',
                                                Number(i.grandTotal || 0).toFixed(2),
                                                Number(i.amountPaid || 0).toFixed(2),
                                                Number(i.balanceDue || 0).toFixed(2),
                                                (i.paymentStatus || '').replace('_', ' '),
                                            ]),
                                        }]}
                                    />
                                </div>
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <div className="relative flex-1 min-w-[200px]">
                                        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                        <input
                                            type="text"
                                            placeholder="Search invoice # or customer..."
                                            value={invSearch}
                                            onChange={(e) => setInvSearch(e.target.value)}
                                            className="w-full h-[38px] pl-9 pr-3 border border-gray-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                        />
                                    </div>
                                    <Select
                                        className="w-44 shrink-0"
                                        selectClassName="h-[38px] text-sm"
                                        placeholder="All Statuses"
                                        options={[
                                            { value: 'paid', label: 'Paid' },
                                            { value: 'partially_paid', label: 'Partially Paid' },
                                            { value: 'unpaid', label: 'Unpaid' },
                                            { value: 'overdue', label: 'Overdue' },
                                            { value: 'cancelled', label: 'Cancelled' },
                                        ]}
                                        value={invStatus}
                                        onChange={(e) => setInvStatus(e.target.value)}
                                    />
                                    {(invSearch || invStatus) && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => { setInvSearch(''); setInvStatus(''); }}
                                            className="h-[38px] shrink-0"
                                        >
                                            <X size={14} className="mr-1" /> Clear
                                        </Button>
                                    )}
                                </div>
                            </div>
                            {loadingInv ? (
                                <p className="py-12 text-center text-sm text-gray-500">Loading invoices...</p>
                            ) : filteredInvoices.length === 0 ? (
                                <p className="py-12 text-center text-sm text-gray-500">
                                    {invSearch || invStatus ? 'No invoices match the selected filters.' : 'No invoices found for this period.'}
                                </p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead className="bg-gray-50 border-b text-xs font-bold uppercase text-gray-600">
                                            <tr>
                                                <th className="px-4 py-3 text-left">Invoice #</th>
                                                <th className="px-3 py-3 text-left">Date</th>
                                                <th className="px-3 py-3 text-left">Customer</th>
                                                <th className="px-3 py-3 text-right">Total</th>
                                                <th className="px-3 py-3 text-right">Paid</th>
                                                <th className="px-3 py-3 text-right">Balance</th>
                                                <th className="px-3 py-3 text-center">Status</th>
                                                <th className="px-4 py-3 text-center">View</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {filteredInvoices.map((i) => (
                                                <tr key={i._id} className="hover:bg-gray-50">
                                                    <td className="px-4 py-3 font-semibold text-gray-900 whitespace-nowrap">{i.invoiceNumber}</td>
                                                    <td className="px-3 py-3 text-gray-700 whitespace-nowrap">{fmtDate(i.invoiceDate)}</td>
                                                    <td className="px-3 py-3 text-gray-900">{i.customerSnapshot?.name || '—'}</td>
                                                    <td className="px-3 py-3 text-right font-semibold tabular-nums whitespace-nowrap">{fmt(i.grandTotal)}</td>
                                                    <td className="px-3 py-3 text-right text-emerald-700 tabular-nums whitespace-nowrap">{fmt(i.amountPaid)}</td>
                                                    <td className="px-3 py-3 text-right text-rose-600 font-semibold tabular-nums whitespace-nowrap">{fmt(i.balanceDue)}</td>
                                                    <td className="px-3 py-3 text-center">
                                                        <Badge variant={statusVariant[i.paymentStatus] || 'default'}>
                                                            {(i.paymentStatus || '').replace('_', ' ')}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-4 py-3 text-center">
                                                        <button
                                                            type="button"
                                                            onClick={() => navigate(`/invoices/${i._id}`)}
                                                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                                                            title="View Invoice"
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
                    )}

                    {activeTab === 'expenses' && (
                        <Card className="overflow-hidden">
                            <div className="px-4 py-3 border-b bg-gray-50/70 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <h3 className="text-sm font-bold text-gray-800">
                                            Operating Expenses ({filteredExpenses.length}{filteredExpenses.length !== expenses.length ? ` of ${expenses.length}` : ''})
                                        </h3>
                                        <p className="text-xs text-gray-500">Period: {startDate} to {endDate}</p>
                                    </div>
                                    <ReportExportButtons
                                        title="Operating Expenses Report"
                                        subtitle={`Period: ${startDate} to ${endDate}${expCategory ? ` | Category: ${expCategory}` : ''}${expMethod ? ` | Method: ${expMethod.replace('_', ' ')}` : ''}`}
                                        filename={`expenses-report-${startDate}-to-${endDate}`}
                                        orientation="landscape"
                                        disabled={filteredExpenses.length === 0}
                                        summary={[
                                            { label: 'Total Expenses', value: filteredExpenses.length },
                                            { label: 'Total Amount', value: fmt(filteredExpenses.reduce((s, e) => s + Number(e.amount || 0), 0)) },
                                        ]}
                                        sections={[{
                                            title: 'Operating Expenses',
                                            headers: ['Expense #', 'Date', 'Category', 'Method', 'Description', 'Amount (LKR)'],
                                            rows: filteredExpenses.map((e) => [
                                                e.expenseNumber || '',
                                                fmtDate(e.date),
                                                e.category || '',
                                                (e.paymentMethod || '').replace('_', ' '),
                                                e.description || '',
                                                Number(e.amount || 0).toFixed(2),
                                            ]),
                                        }]}
                                    />
                                </div>
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <div className="relative flex-1 min-w-[200px]">
                                        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                        <input
                                            type="text"
                                            placeholder="Search expense #, category, description..."
                                            value={expSearch}
                                            onChange={(e) => setExpSearch(e.target.value)}
                                            className="w-full h-[38px] pl-9 pr-3 border border-gray-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                        />
                                    </div>
                                    <Select
                                        className="w-44 shrink-0"
                                        selectClassName="h-[38px] text-sm"
                                        placeholder="All Categories"
                                        options={expenseCategoryOptions}
                                        value={expCategory}
                                        onChange={(e) => setExpCategory(e.target.value)}
                                    />
                                    <Select
                                        className="w-44 shrink-0"
                                        selectClassName="h-[38px] text-sm"
                                        placeholder="All Methods"
                                        options={[
                                            { value: 'cash', label: 'Cash' },
                                            { value: 'card', label: 'Card' },
                                            { value: 'bank_transfer', label: 'Bank Transfer' },
                                            { value: 'cheque', label: 'Cheque' },
                                        ]}
                                        value={expMethod}
                                        onChange={(e) => setExpMethod(e.target.value)}
                                    />
                                    {(expSearch || expCategory || expMethod) && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => { setExpSearch(''); setExpCategory(''); setExpMethod(''); }}
                                            className="h-[38px] shrink-0"
                                        >
                                            <X size={14} className="mr-1" /> Clear
                                        </Button>
                                    )}
                                </div>
                            </div>
                            {loadingExp ? (
                                <p className="py-12 text-center text-sm text-gray-500">Loading expenses...</p>
                            ) : filteredExpenses.length === 0 ? (
                                <p className="py-12 text-center text-sm text-gray-500">
                                    {expSearch || expCategory || expMethod ? 'No expenses match the selected filters.' : 'No expenses found for this period.'}
                                </p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead className="bg-gray-50 border-b text-xs font-bold uppercase text-gray-600">
                                            <tr>
                                                <th className="px-4 py-3 text-left">Expense #</th>
                                                <th className="px-3 py-3 text-left">Date</th>
                                                <th className="px-3 py-3 text-left">Category</th>
                                                <th className="px-3 py-3 text-left">Method</th>
                                                <th className="px-3 py-3 text-left">Description</th>
                                                <th className="px-4 py-3 text-right">Amount</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {filteredExpenses.map((e) => (
                                                <tr key={e._id} className="hover:bg-gray-50">
                                                    <td className="px-4 py-3 font-semibold text-gray-900 whitespace-nowrap">{e.expenseNumber}</td>
                                                    <td className="px-3 py-3 text-gray-700 whitespace-nowrap">{fmtDate(e.date)}</td>
                                                    <td className="px-3 py-3 font-medium text-gray-900">{e.category}</td>
                                                    <td className="px-3 py-3">
                                                        <Badge className="uppercase text-[11px]">{(e.paymentMethod || '').replace('_', ' ')}</Badge>
                                                    </td>
                                                    <td className="px-3 py-3 text-gray-600 max-w-[260px] truncate">{e.description || '—'}</td>
                                                    <td className="px-4 py-3 text-right font-bold text-rose-600 tabular-nums whitespace-nowrap">{fmt(e.amount)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </Card>
                    )}

                    {activeTab === 'bills' && (
                        <Card className="overflow-hidden">
                            <div className="px-4 py-3 border-b bg-gray-50/70 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <h3 className="text-sm font-bold text-gray-800">
                                            Supplier Bills ({filteredBills.length}{filteredBills.length !== bills.length ? ` of ${bills.length}` : ''})
                                        </h3>
                                        <p className="text-xs text-gray-500">Period: {startDate} to {endDate}</p>
                                    </div>
                                    <ReportExportButtons
                                        title="Supplier Bills Report"
                                        subtitle={`Period: ${startDate} to ${endDate}${billStatus ? ` | Status: ${billStatus.replace('_', ' ')}` : ''}`}
                                        filename={`supplier-bills-report-${startDate}-to-${endDate}`}
                                        orientation="landscape"
                                        disabled={filteredBills.length === 0}
                                        summary={[
                                            { label: 'Total Bills', value: filteredBills.length },
                                            { label: 'Total Amount', value: fmt(filteredBills.reduce((s, b) => s + Number(b.grandTotal || 0), 0)) },
                                            { label: 'Total Paid', value: fmt(filteredBills.reduce((s, b) => s + Number(b.amountPaid || 0), 0)) },
                                            { label: 'Balance Due', value: fmt(filteredBills.reduce((s, b) => s + Number(b.balanceDue || 0), 0)) },
                                        ]}
                                        sections={[{
                                            title: 'Supplier Bills',
                                            headers: ['Bill #', 'Date', 'Supplier', 'Total (LKR)', 'Paid (LKR)', 'Balance (LKR)', 'Status'],
                                            rows: filteredBills.map((b) => [
                                                b.billNumber || '',
                                                fmtDate(b.billDate),
                                                b.supplierSnapshot?.name || '',
                                                Number(b.grandTotal || 0).toFixed(2),
                                                Number(b.amountPaid || 0).toFixed(2),
                                                Number(b.balanceDue || 0).toFixed(2),
                                                (b.paymentStatus || '').replace('_', ' '),
                                            ]),
                                        }]}
                                    />
                                </div>
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <div className="relative flex-1 min-w-[200px]">
                                        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                        <input
                                            type="text"
                                            placeholder="Search bill # or supplier..."
                                            value={billSearch}
                                            onChange={(e) => setBillSearch(e.target.value)}
                                            className="w-full h-[38px] pl-9 pr-3 border border-gray-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                        />
                                    </div>
                                    <Select
                                        className="w-44 shrink-0"
                                        selectClassName="h-[38px] text-sm"
                                        placeholder="All Statuses"
                                        options={[
                                            { value: 'paid', label: 'Paid' },
                                            { value: 'partially_paid', label: 'Partially Paid' },
                                            { value: 'unpaid', label: 'Unpaid' },
                                            { value: 'overdue', label: 'Overdue' },
                                            { value: 'cancelled', label: 'Cancelled' },
                                        ]}
                                        value={billStatus}
                                        onChange={(e) => setBillStatus(e.target.value)}
                                    />
                                    {(billSearch || billStatus) && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => { setBillSearch(''); setBillStatus(''); }}
                                            className="h-[38px] shrink-0"
                                        >
                                            <X size={14} className="mr-1" /> Clear
                                        </Button>
                                    )}
                                </div>
                            </div>
                            {loadingBills ? (
                                <p className="py-12 text-center text-sm text-gray-500">Loading supplier bills...</p>
                            ) : filteredBills.length === 0 ? (
                                <p className="py-12 text-center text-sm text-gray-500">
                                    {billSearch || billStatus ? 'No supplier bills match the selected filters.' : 'No supplier bills found for this period.'}
                                </p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead className="bg-gray-50 border-b text-xs font-bold uppercase text-gray-600">
                                            <tr>
                                                <th className="px-4 py-3 text-left">Bill #</th>
                                                <th className="px-3 py-3 text-left">Date</th>
                                                <th className="px-3 py-3 text-left">Supplier</th>
                                                <th className="px-3 py-3 text-right">Total</th>
                                                <th className="px-3 py-3 text-right">Paid</th>
                                                <th className="px-3 py-3 text-right">Balance</th>
                                                <th className="px-3 py-3 text-center">Status</th>
                                                <th className="px-4 py-3 text-center">View</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {filteredBills.map((b) => (
                                                <tr key={b._id} className="hover:bg-gray-50">
                                                    <td className="px-4 py-3 font-semibold text-gray-900 whitespace-nowrap">{b.billNumber}</td>
                                                    <td className="px-3 py-3 text-gray-700 whitespace-nowrap">{fmtDate(b.billDate)}</td>
                                                    <td className="px-3 py-3 text-gray-900">{b.supplierSnapshot?.name || '—'}</td>
                                                    <td className="px-3 py-3 text-right font-semibold tabular-nums whitespace-nowrap">{fmt(b.grandTotal)}</td>
                                                    <td className="px-3 py-3 text-right text-emerald-700 tabular-nums whitespace-nowrap">{fmt(b.amountPaid)}</td>
                                                    <td className="px-3 py-3 text-right text-amber-700 font-semibold tabular-nums whitespace-nowrap">{fmt(b.balanceDue)}</td>
                                                    <td className="px-3 py-3 text-center">
                                                        <Badge variant={statusVariant[b.paymentStatus] || 'default'}>
                                                            {(b.paymentStatus || '').replace('_', ' ')}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-4 py-3 text-center">
                                                        <button
                                                            type="button"
                                                            onClick={() => navigate(`/bills/${b._id}`)}
                                                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                                                            title="View Bill"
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
                    )}

                    {activeTab === 'payments' && (
                        <Card className="overflow-hidden">
                            <div className="px-4 py-3 border-b bg-gray-50/70 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <h3 className="text-sm font-bold text-gray-800">
                                            Payments ({filteredPayments.length}{filteredPayments.length !== payments.length ? ` of ${payments.length}` : ''})
                                        </h3>
                                        <p className="text-xs text-gray-500">Period: {startDate} to {endDate}</p>
                                    </div>
                                    <ReportExportButtons
                                        title="Payments Report"
                                        subtitle={`Period: ${startDate} to ${endDate}${payDirection ? ` | Type: ${payDirection}` : ''}${payMethod ? ` | Method: ${payMethod.replace('_', ' ')}` : ''}`}
                                        filename={`payments-report-${startDate}-to-${endDate}`}
                                        orientation="landscape"
                                        disabled={filteredPayments.length === 0}
                                        summary={[
                                            { label: 'Total Payments', value: filteredPayments.length },
                                            { label: 'Received (IN)', value: fmt(filteredPayments.filter((p) => p.direction === 'received').reduce((s, p) => s + Number(p.amount || 0), 0)) },
                                            { label: 'Paid Out (OUT)', value: fmt(filteredPayments.filter((p) => p.direction !== 'received').reduce((s, p) => s + Number(p.amount || 0), 0)) },
                                        ]}
                                        sections={[{
                                            title: 'Payments',
                                            headers: ['Payment #', 'Date', 'Direction', 'Method', 'Reference', 'Amount (LKR)'],
                                            rows: filteredPayments.map((p) => [
                                                p.paymentNumber || '',
                                                fmtDate(p.paymentDate),
                                                p.direction || '',
                                                (p.method || p.paymentMethod || '').replace('_', ' '),
                                                p.reference || p.paymentReference || p.chequeNumber || '—',
                                                Number(p.amount || 0).toFixed(2),
                                            ]),
                                        }]}
                                    />
                                </div>
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <div className="relative flex-1 min-w-[200px]">
                                        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                        <input
                                            type="text"
                                            placeholder="Search payment # or reference..."
                                            value={paySearch}
                                            onChange={(e) => setPaySearch(e.target.value)}
                                            className="w-full h-[38px] pl-9 pr-3 border border-gray-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                        />
                                    </div>
                                    <Select
                                        className="w-40 shrink-0"
                                        selectClassName="h-[38px] text-sm"
                                        placeholder="All Types"
                                        options={[
                                            { value: 'received', label: 'Received (IN)' },
                                            { value: 'paid', label: 'Paid Out (OUT)' },
                                        ]}
                                        value={payDirection}
                                        onChange={(e) => setPayDirection(e.target.value)}
                                    />
                                    <Select
                                        className="w-44 shrink-0"
                                        selectClassName="h-[38px] text-sm"
                                        placeholder="All Methods"
                                        options={[
                                            { value: 'cash', label: 'Cash' },
                                            { value: 'card', label: 'Card' },
                                            { value: 'bank_transfer', label: 'Bank Transfer' },
                                            { value: 'cheque', label: 'Cheque' },
                                            { value: 'mobile_wallet', label: 'Mobile Wallet' },
                                        ]}
                                        value={payMethod}
                                        onChange={(e) => setPayMethod(e.target.value)}
                                    />
                                    {(paySearch || payDirection || payMethod) && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => { setPaySearch(''); setPayDirection(''); setPayMethod(''); }}
                                            className="h-[38px] shrink-0"
                                        >
                                            <X size={14} className="mr-1" /> Clear
                                        </Button>
                                    )}
                                </div>
                            </div>
                            {loadingPay ? (
                                <p className="py-12 text-center text-sm text-gray-500">Loading payments...</p>
                            ) : filteredPayments.length === 0 ? (
                                <p className="py-12 text-center text-sm text-gray-500">
                                    {paySearch || payDirection || payMethod ? 'No payments match the selected filters.' : 'No payments found for this period.'}
                                </p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead className="bg-gray-50 border-b text-xs font-bold uppercase text-gray-600">
                                            <tr>
                                                <th className="px-4 py-3 text-left">Payment #</th>
                                                <th className="px-3 py-3 text-left">Date</th>
                                                <th className="px-3 py-3 text-left">Direction</th>
                                                <th className="px-3 py-3 text-left">Method</th>
                                                <th className="px-3 py-3 text-left">Reference</th>
                                                <th className="px-3 py-3 text-right">Amount</th>
                                                <th className="px-4 py-3 text-center">View</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {filteredPayments.map((p) => (
                                                <tr key={p._id} className="hover:bg-gray-50">
                                                    <td className="px-4 py-3 font-semibold text-gray-900 whitespace-nowrap">{p.paymentNumber}</td>
                                                    <td className="px-3 py-3 text-gray-700 whitespace-nowrap">{fmtDate(p.paymentDate)}</td>
                                                    <td className="px-3 py-3">
                                                        <Badge variant={p.direction === 'received' ? 'success' : 'warning'}>
                                                            {p.direction}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-3 py-3 capitalize">{(p.method || p.paymentMethod || '').replace('_', ' ')}</td>
                                                    <td className="px-3 py-3 text-gray-600">{p.reference || p.paymentReference || p.chequeNumber || '—'}</td>
                                                    <td className={`px-3 py-3 text-right font-bold tabular-nums whitespace-nowrap ${p.direction === 'received' ? 'text-emerald-700' : 'text-rose-600'}`}>
                                                        {p.direction === 'received' ? '+' : '-'}{fmt(p.amount)}
                                                    </td>
                                                    <td className="px-4 py-3 text-center">
                                                        <button
                                                            type="button"
                                                            onClick={() => navigate(`/payments/${p._id}`)}
                                                            className="p-1.5 text-blue-600 hover:bg-blue-50 rounded cursor-pointer"
                                                            title="View Payment"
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
                    )}
                </>
            ) : null}
        </div>
    );
}
