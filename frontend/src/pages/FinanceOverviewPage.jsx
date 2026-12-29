import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
    TrendingUp, TrendingDown, DollarSign, CreditCard, Landmark,
    ArrowLeftRight, FileCheck, Receipt, FileText, ShieldCheck,
    Wallet, Banknote, ArrowRight, RefreshCw, Building2,
} from 'lucide-react';
import {
    LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip,
    ResponsiveContainer, CartesianGrid, Legend, Cell,
} from 'recharts';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import DashboardLoadError from '../components/reports/DashboardLoadError';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Select from '../components/ui/Select';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import { useWarehouses } from '../features/warehouses/useWarehouses';
import { useDashboardKpis, useRevenueChart } from '../features/reports/useReports';
import { expensesApi } from '../features/expenses/expensesApi';
import api from '../api/axios';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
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
    return { startDate: toDateStr(start), endDate: toDateStr(now) };
};

const fmt = (n) =>
    new Intl.NumberFormat('en-LK', {
        style: 'currency',
        currency: 'LKR',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    }).format(n || 0);

const fmtShort = (n) => {
    const abs = Math.abs(n || 0);
    const sign = (n || 0) < 0 ? '-' : '';
    if (abs >= 1_000_000) return `${sign}LKR ${(abs / 1_000_000).toFixed(2)}M`;
    if (abs >= 1_000) return `${sign}LKR ${(abs / 1_000).toFixed(1)}k`;
    return `${sign}LKR ${abs.toFixed(0)}`;
};

export default function FinanceOverviewPage() {
    const navigate = useNavigate();

    const defaultRange = useMemo(() => getPresetRange('this_month'), []);
    const [preset, setPreset] = useState('this_month');
    const [startDate, setStartDate] = useState(defaultRange.startDate);
    const [endDate, setEndDate] = useState(defaultRange.endDate);
    const [branchId, setBranchId] = useState('');

    const { data: warehousesRes } = useWarehouses({ isActive: true });
    const branchOptions = (warehousesRes?.data || []).map((w) => ({
        value: w._id,
        label: w.name,
    }));

    const queryParams = useMemo(
        () => ({ startDate, endDate, branchId: branchId || undefined }),
        [startDate, endDate, branchId]
    );

    const { data: kpisData, isLoading, isError, isFetching, refetch: refetchKpis } = useDashboardKpis(queryParams);
    const { data: revenueRes } = useRevenueChart({ months: 6, branchId: branchId || undefined });
    const { data: banksRes, refetch: refetchBanks } = useQuery({
        queryKey: ['bank-accounts'],
        queryFn: async () => (await api.get('/bank-accounts')).data,
    });
    const { data: expensesRes, refetch: refetchExpenses } = useQuery({
        queryKey: ['finance-overview-expenses', startDate, endDate],
        queryFn: () => expensesApi.list({ startDate, endDate, limit: 8, page: 1 }),
    });
    const { data: pendingChequesRes, refetch: refetchCheques } = useQuery({
        queryKey: ['finance-overview-cheques'],
        queryFn: async () => (await api.get('/cheques', { params: { status: 'pending', limit: 8, page: 1 } })).data,
    });

    const k = kpisData?.data;
    const banks = banksRes?.data || [];
    const recentExpenses = expensesRes?.data || [];
    const pendingCheques = pendingChequesRes?.data || [];

    const applyPreset = (key) => {
        setPreset(key);
        const range = getPresetRange(key);
        setStartDate(range.startDate);
        setEndDate(range.endDate);
    };

    const handleRefreshAll = () => {
        refetchKpis();
        refetchBanks();
        refetchExpenses();
        refetchCheques();
    };

    const netWorkingPosition = (k?.receivables?.total || 0) - (k?.payables?.total || 0);
    const profitMargin =
        k?.revenue?.thisMonth > 0
            ? ((k.grossProfit.thisMonth / k.revenue.thisMonth) * 100).toFixed(1)
            : '0.0';

    const snapshotChartData = k
        ? [
              { name: 'Bank Bal', value: k.finance?.bankBalance || 0, color: '#0F2744' },
              { name: 'Collected', value: k.cashFlow?.collected || 0, color: '#059669' },
              { name: 'Receivables', value: k.receivables?.total || 0, color: '#D97706' },
              { name: 'Payables', value: k.payables?.total || 0, color: '#EA6A12' },
              { name: 'Expenses', value: k.expenses?.total || 0, color: '#DC2626' },
              { name: 'Credit Notes', value: k.creditNotes?.remaining || 0, color: '#4F46E5' },
          ]
        : [];

    const exportSummary = k
        ? [
              { label: 'Total Revenue', value: fmt(k.revenue?.thisMonth) },
              { label: 'Total Expenses & Bills', value: fmt(k.expenses?.total) },
              { label: 'Gross Profit', value: fmt(k.grossProfit?.thisMonth) },
              { label: 'Bank Balance', value: fmt(k.finance?.bankBalance) },
          ]
        : [];

    const exportSections = k
        ? [
              {
                  title: 'Financial Summary',
                  headers: ['Metric', 'Amount (LKR)'],
                  rows: [
                      ['Total Revenue (Invoiced)', Number(k.revenue?.thisMonth || 0).toFixed(2)],
                      ['Supplier Bills', Number(k.expenses?.billsTotal || 0).toFixed(2)],
                      ['Operating Expenses', Number(k.expenses?.operatingTotal || 0).toFixed(2)],
                      ['Gross Profit', Number(k.grossProfit?.thisMonth || 0).toFixed(2)],
                      ['Payments Collected', Number(k.cashFlow?.collected || 0).toFixed(2)],
                      ['Payments & Expenses Paid', Number(k.cashFlow?.paid || 0).toFixed(2)],
                      ['Net Cash Flow', Number(k.cashFlow?.thisMonth || 0).toFixed(2)],
                      ['Total Bank Balance', Number(k.finance?.bankBalance || 0).toFixed(2)],
                      ['Receivables (A/R)', Number(k.receivables?.total || 0).toFixed(2)],
                      ['Overdue Receivables', Number(k.receivables?.overdue || 0).toFixed(2)],
                      ['Payables (A/P)', Number(k.payables?.total || 0).toFixed(2)],
                      ['Net Working Position (A/R - A/P)', Number(netWorkingPosition).toFixed(2)],
                      ['Credit Notes Unapplied', Number(k.creditNotes?.remaining || 0).toFixed(2)],
                      ['Pending Cheques (Incoming)', Number(k.finance?.chequesPendingInTotal || 0).toFixed(2)],
                      ['Pending Cheques (Outgoing)', Number(k.finance?.chequesPendingOutTotal || 0).toFixed(2)],
                      ['Cleared Cheques Total', Number(k.finance?.chequesClearedTotal || 0).toFixed(2)],
                      ['Fund Transfers Total', Number(k.finance?.transfersTotal || 0).toFixed(2)],
                      ['Employee Loans Remaining', Number(k.hr?.activeLoanRemaining || 0).toFixed(2)],
                      ['Salary Advances Approved', Number(k.hr?.approvedAdvanceTotal || 0).toFixed(2)],
                  ],
              },
              ...(banks.length > 0
                  ? [
                        {
                            title: 'Bank Accounts',
                            headers: ['Account Name', 'Bank', 'Account #', 'Category', 'Balance (LKR)'],
                            rows: banks.map((b) => [
                                b.accountName || '',
                                b.bankName || '',
                                b.accountNumber || '',
                                b.category || '',
                                Number(b.currentBalance || 0).toFixed(2),
                            ]),
                        },
                    ]
                  : []),
          ]
        : [];

    const kpiCards = k
        ? [
              {
                  label: 'Total Revenue',
                  value: fmtShort(k.revenue?.thisMonth),
                  sub: `${k.revenue?.invoiceCount || 0} invoice(s)`,
                  growth: k.revenue?.growth,
                  icon: TrendingUp,
                  iconBg: 'bg-indigo-100/80',
                  iconColor: 'text-indigo-700',
                  cardClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                  onClick: () => navigate('/invoices'),
              },
              {
                  label: 'Expenses & Bills',
                  value: fmtShort(k.expenses?.total),
                  sub: `Bills: ${fmtShort(k.expenses?.billsTotal)} · Exp: ${fmtShort(k.expenses?.operatingTotal)}`,
                  growth: k.expenses?.growth,
                  invertGrowth: true,
                  icon: TrendingDown,
                  iconBg: 'bg-red-100/80',
                  iconColor: 'text-red-700',
                  cardClass: 'bg-red-50 text-red-700 border-red-200',
                  onClick: () => navigate('/expenses'),
              },
              {
                  label: 'Gross Profit',
                  value: fmtShort(k.grossProfit?.thisMonth),
                  sub: `Margin: ${profitMargin}%`,
                  growth: k.grossProfit?.growth,
                  icon: DollarSign,
                  iconBg: 'bg-green-100/80',
                  iconColor: 'text-green-700',
                  cardClass: 'bg-green-50 text-green-700 border-green-200',
                  onClick: () => navigate('/reports/financial'),
              },
              {
                  label: 'Net Cash Flow',
                  value: fmtShort(k.cashFlow?.thisMonth),
                  sub: `In: ${fmtShort(k.cashFlow?.collected)} · Out: ${fmtShort(k.cashFlow?.paid)}`,
                  growth: k.cashFlow?.growth,
                  icon: CreditCard,
                  iconBg: 'bg-blue-100/80',
                  iconColor: 'text-blue-700',
                  cardClass: 'bg-blue-50 text-blue-700 border-blue-200',
                  onClick: () => navigate('/payments'),
              },
              {
                  label: 'Bank Balance',
                  value: fmtShort(k.finance?.bankBalance),
                  sub: `${k.finance?.bankCount || 0} active account(s)`,
                  icon: Landmark,
                  iconBg: 'bg-slate-200/70',
                  iconColor: 'text-slate-700',
                  cardClass: 'bg-slate-50 text-slate-700 border-slate-200',
                  onClick: () => navigate('/bank-accounts'),
              },
              {
                  label: 'Net Position (A/R−A/P)',
                  value: fmtShort(netWorkingPosition),
                  sub: `A/R: ${fmtShort(k.receivables?.total)} · A/P: ${fmtShort(k.payables?.total)}`,
                  icon: ArrowLeftRight,
                  iconBg: 'bg-yellow-100/80',
                  iconColor: 'text-yellow-700',
                  cardClass: 'bg-yellow-50 text-yellow-700 border-yellow-200',
                  onClick: () => navigate('/credit-notes'),
              },
          ]
        : [];

    return (
        <div className="space-y-5">
            <PageHeader
                title="Finance Overview"
                description="Complete view of revenue, expenses, cash flow, banks, cheques, receivables, payables & payroll finance"
                actions={
                    <>
                        <ReportExportButtons
                            title="Finance Overview Report"
                            subtitle={`Period: ${startDate} to ${endDate}`}
                            filename={`finance-overview-${startDate}-to-${endDate}`}
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={!k}
                        />
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleRefreshAll}
                            disabled={isFetching}
                            className="whitespace-nowrap"
                        >
                            <RefreshCw size={14} className={`mr-1.5 ${isFetching ? 'animate-spin' : ''}`} />
                            Refresh
                        </Button>
                    </>
                }
            />

            {/* Filter Bar */}
            <Card className="p-3.5">
                <div className="flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5">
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

                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                        <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">From</span>
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => { setPreset('custom'); setStartDate(e.target.value); }}
                                className="h-[36px] w-[130px] px-2 text-[12px] font-medium text-gray-800 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                            />
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">To</span>
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => { setPreset('custom'); setEndDate(e.target.value); }}
                                className="h-[36px] w-[130px] px-2 text-[12px] font-medium text-gray-800 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                            />
                        </div>
                        <div className="w-40 shrink-0">
                            <Select
                                placeholder="All Branches"
                                selectClassName="h-[36px] text-[12px] py-1"
                                options={branchOptions}
                                value={branchId}
                                onChange={(e) => setBranchId(e.target.value)}
                            />
                        </div>
                    </div>
                </div>
            </Card>

            {isError && !k ? (
                <DashboardLoadError onRetry={() => refetchKpis()} isRetrying={isFetching} />
            ) : isLoading || !k ? (
                <div className="py-20 text-center text-gray-500 font-medium">Loading finance overview...</div>
            ) : (
                <>
                    {/* 1. Primary Financial KPIs */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
                        {kpiCards.map((card) => {
                            const hasGrowth = typeof card.growth === 'number' && card.growth !== 0;
                            const isPositive = card.invertGrowth ? card.growth < 0 : card.growth > 0;
                            return (
                                <button
                                    key={card.label}
                                    type="button"
                                    onClick={card.onClick}
                                    className={`text-left rounded-lg border p-3.5 hover:shadow-sm transition flex flex-col justify-between min-w-0 cursor-pointer ${card.cardClass}`}
                                >
                                    <div className="flex items-center justify-between gap-2 w-full">
                                        <div className={`p-1.5 rounded-lg shrink-0 ${card.iconBg} ${card.iconColor}`}>
                                            <card.icon size={17} />
                                        </div>
                                        {hasGrowth && (
                                            <span
                                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${
                                                    isPositive
                                                        ? 'bg-green-100 text-green-700'
                                                        : 'bg-red-100 text-red-700'
                                                }`}
                                            >
                                                {card.growth > 0 ? '+' : ''}
                                                {card.growth}%
                                            </span>
                                        )}
                                    </div>
                                    <div className="mt-2.5 min-w-0 w-full">
                                        <p className="text-xs font-medium truncate">
                                            {card.label}
                                        </p>
                                        <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate" title={card.value}>
                                            {card.value}
                                        </p>
                                        <p className="text-xs opacity-75 mt-0.5 truncate" title={card.sub}>
                                            {card.sub}
                                        </p>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {/* 2. Charts */}
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                        <Card className="lg:col-span-7 p-5">
                            <div className="flex items-center justify-between mb-3">
                                <div>
                                    <h3 className="text-[15px] font-semibold text-gray-900">Revenue vs Expenses</h3>
                                    <p className="text-xs text-gray-500">Last 6 months trend</p>
                                </div>
                            </div>
                            <ResponsiveContainer width="100%" height={250}>
                                <LineChart data={Array.isArray(revenueRes?.data) ? revenueRes.data : []} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                                    <XAxis dataKey="monthLabel" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
                                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => (v === 0 ? '0' : `${(v / 1000).toFixed(0)}k`)} />
                                    <Tooltip
                                        formatter={(v) => fmt(v)}
                                        contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                                    />
                                    <Legend wrapperStyle={{ fontSize: 12, paddingTop: 6 }} />
                                    <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#0F2744" strokeWidth={2.5} dot={{ r: 3.5 }} activeDot={{ r: 5 }} />
                                    <Line type="monotone" dataKey="expenses" name="Expenses" stroke="#EA6A12" strokeWidth={2.5} dot={{ r: 3.5 }} activeDot={{ r: 5 }} />
                                </LineChart>
                            </ResponsiveContainer>
                        </Card>

                        <Card className="lg:col-span-5 p-5 flex flex-col">
                            <div className="mb-3">
                                <h3 className="text-[15px] font-semibold text-gray-900">Financial Snapshot (LKR)</h3>
                                <p className="text-xs text-gray-500">Bank, receivables, payables &amp; credits</p>
                            </div>
                            {snapshotChartData.every((d) => !d.value) ? (
                                <div className="flex-1 min-h-[250px] flex flex-col items-center justify-center rounded-lg bg-gray-50/80 border border-dashed border-gray-200 text-center px-4">
                                    <Landmark size={28} className="text-gray-300 mb-2" />
                                    <p className="text-sm font-medium text-gray-600">No active balances yet</p>
                                    <p className="text-xs text-gray-400 mt-0.5">
                                        Bank, A/R, A/P, and credit note totals will appear here once recorded.
                                    </p>
                                </div>
                            ) : (
                                <ResponsiveContainer width="100%" height={250}>
                                    <BarChart data={snapshotChartData} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                                        <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
                                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => (v === 0 ? '0' : `${(v / 1000).toFixed(0)}k`)} />
                                        <Tooltip
                                            formatter={(v) => fmt(v)}
                                            contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                                        />
                                        <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={48}>
                                            {snapshotChartData.map((entry) => (
                                                <Cell key={entry.name} fill={entry.color} />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            )}
                        </Card>
                    </div>

                    {/* 3. Bank Accounts & Liquidity */}
                    <div>
                        <div className="flex items-center justify-between mb-2.5">
                            <h2 className="text-[15px] font-semibold text-gray-900">Bank Accounts &amp; Liquidity</h2>
                            <button
                                type="button"
                                onClick={() => navigate('/bank-accounts')}
                                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer"
                            >
                                Manage Accounts <ArrowRight size={13} />
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
                            <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                                <p className="text-xs font-medium">Received Accounts</p>
                                <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">{fmt(k.finance?.receivedAccounts)}</p>
                                <p className="text-xs opacity-75 mt-0.5">Incoming balance</p>
                            </div>
                            <div className="border rounded-lg p-3.5 bg-red-50 text-red-700 border-red-200 min-w-0">
                                <p className="text-xs font-medium">Payment Accounts</p>
                                <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">{fmt(k.finance?.paymentAccounts)}</p>
                                <p className="text-xs opacity-75 mt-0.5">Disbursement balance</p>
                            </div>
                            <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                                <p className="text-xs font-medium">Saving Accounts</p>
                                <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">{fmt(k.finance?.savingAccounts)}</p>
                                <p className="text-xs opacity-75 mt-0.5">Reserve balance</p>
                            </div>
                            <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                                <p className="text-xs font-medium">Fund Transfers (Period)</p>
                                <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">{fmt(k.finance?.transfersTotal)}</p>
                                <p className="text-xs opacity-75 mt-0.5">{k.finance?.transfersCount || 0} transfer(s)</p>
                            </div>
                        </div>

                        {banks.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                {banks.slice(0, 8).map((b) => (
                                    <button
                                        key={b._id}
                                        type="button"
                                        onClick={() => navigate('/bank-accounts')}
                                        className="text-left bg-white border border-gray-200 rounded-lg p-3.5 hover:shadow-sm hover:border-indigo-200 transition cursor-pointer"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="text-sm font-semibold text-gray-900 truncate">{b.accountName}</p>
                                            <Badge variant={b.category === 'received' ? 'success' : b.category === 'payment' ? 'warning' : 'info'}>
                                                {b.category}
                                            </Badge>
                                        </div>
                                        <p className="text-xs text-gray-500 mt-0.5 truncate">{b.bankName} · {b.accountNumber}</p>
                                        <p className="text-base font-bold text-gray-900 mt-2 tabular-nums">{fmt(b.currentBalance)}</p>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* 4. Receivables, Payables, Credit Notes & Cheques */}
                    <div>
                        <h2 className="text-[15px] font-semibold text-gray-900 mb-2.5">Receivables, Payables &amp; Cheques</h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            <button
                                type="button"
                                onClick={() => navigate('/credit-invoices')}
                                className="text-left border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 hover:shadow-sm transition cursor-pointer min-w-0"
                            >
                                <div className="flex items-center gap-1.5 text-xs font-medium">
                                    <FileText size={14} /> Receivables (A/R)
                                </div>
                                <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">{fmt(k.receivables?.total)}</p>
                                <p className="text-xs opacity-80 mt-0.5 truncate">
                                    Overdue: {fmt(k.receivables?.overdue)} ({k.receivables?.overdueCount || 0})
                                </p>
                            </button>
                            <button
                                type="button"
                                onClick={() => navigate('/bills')}
                                className="text-left border rounded-lg p-3.5 bg-orange-50 text-orange-700 border-orange-200 hover:shadow-sm transition cursor-pointer min-w-0"
                            >
                                <div className="flex items-center gap-1.5 text-xs font-medium">
                                    <Receipt size={14} /> Payables (A/P)
                                </div>
                                <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">{fmt(k.payables?.total)}</p>
                                <p className="text-xs opacity-80 mt-0.5 truncate">{k.payables?.count || 0} unpaid supplier bill(s)</p>
                            </button>
                            <button
                                type="button"
                                onClick={() => navigate('/credit-notes')}
                                className="text-left border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 hover:shadow-sm transition cursor-pointer min-w-0"
                            >
                                <div className="flex items-center gap-1.5 text-xs font-medium">
                                    <CreditCard size={14} /> Credit Notes
                                </div>
                                <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">{fmt(k.creditNotes?.remaining)}</p>
                                <p className="text-xs opacity-80 mt-0.5 truncate">{k.creditNotes?.count || 0} issued ({fmtShort(k.creditNotes?.total)})</p>
                            </button>
                            <button
                                type="button"
                                onClick={() => navigate('/cheques')}
                                className="text-left border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 hover:shadow-sm transition cursor-pointer min-w-0"
                            >
                                <div className="flex items-center gap-1.5 text-xs font-medium">
                                    <FileCheck size={14} /> Cheques Summary
                                </div>
                                <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">
                                    {fmt((k.finance?.chequesPendingInTotal || 0) + (k.finance?.chequesPendingOutTotal || 0))}
                                </p>
                                <p className="text-xs opacity-80 mt-0.5 truncate">
                                    Cleared: {fmtShort(k.finance?.chequesClearedTotal)} · Bounced: {k.finance?.chequesBouncedCount || 0}
                                </p>
                            </button>
                        </div>
                    </div>

                    {/* 5. Payroll & Statutory Obligations */}
                    <div>
                        <div className="flex items-center justify-between mb-2.5">
                            <h2 className="text-[15px] font-semibold text-gray-900">Payroll &amp; Statutory Finance</h2>
                            <button
                                type="button"
                                onClick={() => navigate('/payroll-payments')}
                                className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer"
                            >
                                Payroll Payments <ArrowRight size={13} />
                            </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            <button
                                type="button"
                                onClick={() => navigate('/payroll')}
                                className="text-left border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 hover:shadow-sm transition cursor-pointer min-w-0"
                            >
                                <div className="flex items-center gap-1.5 text-xs font-medium">
                                    <DollarSign size={14} /> Latest Payroll Net
                                </div>
                                <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">
                                    {k.hr?.latestPayroll ? fmt(k.hr.latestPayroll.netPay) : 'LKR 0.00'}
                                </p>
                                <p className="text-xs opacity-80 mt-0.5 truncate">
                                    {k.hr?.latestPayroll
                                        ? `${MONTH_NAMES[k.hr.latestPayroll.periodMonth - 1]} ${k.hr.latestPayroll.periodYear} · ${k.hr.latestPayroll.status}`
                                        : 'No payroll processed'}
                                </p>
                            </button>
                            <button
                                type="button"
                                onClick={() => navigate('/epf-etf')}
                                className="text-left border rounded-lg p-3.5 bg-orange-50 text-orange-700 border-orange-200 hover:shadow-sm transition cursor-pointer min-w-0"
                            >
                                <div className="flex items-center gap-1.5 text-xs font-medium">
                                    <ShieldCheck size={14} /> EPF / ETF Payable
                                </div>
                                <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">
                                    {k.hr?.latestPayroll
                                        ? fmt((k.hr.latestPayroll.totalEpf || 0) + (k.hr.latestPayroll.totalEtf || 0))
                                        : 'LKR 0.00'}
                                </p>
                                <p className="text-xs opacity-80 mt-0.5 truncate">
                                    EPF: {fmtShort(k.hr?.latestPayroll?.totalEpf)} · ETF: {fmtShort(k.hr?.latestPayroll?.totalEtf)}
                                </p>
                            </button>
                            <button
                                type="button"
                                onClick={() => navigate('/loans')}
                                className="text-left border rounded-lg p-3.5 bg-red-50 text-red-700 border-red-200 hover:shadow-sm transition cursor-pointer min-w-0"
                            >
                                <div className="flex items-center gap-1.5 text-xs font-medium">
                                    <Wallet size={14} /> Employee Loans
                                </div>
                                <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">{fmt(k.hr?.activeLoanRemaining)}</p>
                                <p className="text-xs opacity-80 mt-0.5 truncate">{k.hr?.pendingLoanCount || 0} pending approval</p>
                            </button>
                            <button
                                type="button"
                                onClick={() => navigate('/advances')}
                                className="text-left border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 hover:shadow-sm transition cursor-pointer min-w-0"
                            >
                                <div className="flex items-center gap-1.5 text-xs font-medium">
                                    <Banknote size={14} /> Salary Advances
                                </div>
                                <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">{fmt(k.hr?.approvedAdvanceTotal)}</p>
                                <p className="text-xs opacity-80 mt-0.5 truncate">{k.hr?.pendingAdvanceCount || 0} pending ({fmtShort(k.hr?.pendingAdvanceTotal)})</p>
                            </button>
                        </div>
                    </div>

                    {/* 6. Recent Expenses & Pending Cheques Tables */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <Card className="overflow-hidden">
                            <div className="px-4 py-3 border-b bg-gray-50/70 flex items-center justify-between">
                                <h3 className="text-sm font-semibold text-gray-900">Recent Operating Expenses</h3>
                                <Button variant="outline" size="sm" onClick={() => navigate('/expenses')}>
                                    View All
                                </Button>
                            </div>
                            {recentExpenses.length === 0 ? (
                                <p className="py-10 text-center text-sm text-gray-500">No expenses recorded in this period</p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead className="bg-gray-50 border-b text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                                            <tr>
                                                <th className="px-4 py-2.5 text-left">Date</th>
                                                <th className="px-3 py-2.5 text-left">Category</th>
                                                <th className="px-3 py-2.5 text-left">Method</th>
                                                <th className="px-4 py-2.5 text-right">Amount</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {recentExpenses.map((e) => (
                                                <tr key={e._id} className="hover:bg-gray-50">
                                                    <td className="px-4 py-2.5 text-gray-600 tabular-nums whitespace-nowrap">
                                                        {new Date(e.date).toLocaleDateString('en-LK')}
                                                    </td>
                                                    <td className="px-3 py-2.5 font-medium text-gray-900">{e.category}</td>
                                                    <td className="px-3 py-2.5">
                                                        <Badge className="uppercase text-[10px]">
                                                            {(e.paymentMethod || '').replace('_', ' ')}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-4 py-2.5 text-right font-semibold text-red-600 tabular-nums whitespace-nowrap">
                                                        {fmt(e.amount)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </Card>

                        <Card className="overflow-hidden">
                            <div className="px-4 py-3 border-b bg-gray-50/70 flex items-center justify-between">
                                <h3 className="text-sm font-semibold text-gray-900">Pending Cheques</h3>
                                <Button variant="outline" size="sm" onClick={() => navigate('/cheques')}>
                                    View All
                                </Button>
                            </div>
                            {pendingCheques.length === 0 ? (
                                <p className="py-10 text-center text-sm text-gray-500">No pending cheques</p>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-sm">
                                        <thead className="bg-gray-50 border-b text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                                            <tr>
                                                <th className="px-4 py-2.5 text-left">Cheque #</th>
                                                <th className="px-3 py-2.5 text-left">Party</th>
                                                <th className="px-3 py-2.5 text-left">Type</th>
                                                <th className="px-4 py-2.5 text-right">Amount</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {pendingCheques.map((c) => (
                                                <tr key={c._id} className="hover:bg-gray-50">
                                                    <td className="px-4 py-2.5 font-medium text-gray-900 tabular-nums whitespace-nowrap">
                                                        {c.chequeNumber}
                                                    </td>
                                                    <td className="px-3 py-2.5 text-gray-700 truncate max-w-[140px]">
                                                        {c.payeeName || c.customerId?.displayName || c.supplierId?.displayName || '—'}
                                                    </td>
                                                    <td className="px-3 py-2.5">
                                                        <Badge variant={c.direction === 'incoming' ? 'success' : 'warning'}>
                                                            {c.direction}
                                                        </Badge>
                                                    </td>
                                                    <td className="px-4 py-2.5 text-right font-semibold text-gray-900 tabular-nums whitespace-nowrap">
                                                        {fmt(c.amount)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </Card>
                    </div>
                </>
            )}
        </div>
    );
}
