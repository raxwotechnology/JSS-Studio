import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    DollarSign, ShoppingCart, TrendingUp, TrendingDown, AlertTriangle,
    Package, Factory, FileText, Users, CreditCard, ArrowRight,
    Calendar, Building2, RefreshCw, Truck, Wrench, RotateCcw,
    Landmark, FileCheck, Banknote, Wallet, UserCheck, ShieldCheck,
    Monitor, Receipt, ArrowLeftRight, Boxes, Clock, Layers,
} from 'lucide-react';
import {
    LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer,
    CartesianGrid, Legend,
} from 'recharts';

import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Select from '../components/ui/Select';
import { useAuthStore } from '../store/authStore';
import { useWarehouses } from '../features/warehouses/useWarehouses';
import {
    useDashboardKpis, useRevenueChart, useTopProducts, useTopCustomers,
} from '../features/reports/useReports';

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
    // default: this_month
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { startDate: toDateStr(start), endDate: toDateStr(now) };
};

const fmt = (n) =>
    new Intl.NumberFormat('en-LK', {
        style: 'currency',
        currency: 'LKR',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
    }).format(n || 0);

const fmtShort = (n) => {
    const abs = Math.abs(n || 0);
    const sign = (n || 0) < 0 ? '-' : '';
    if (abs >= 1_000_000) return `${sign}LKR ${(abs / 1_000_000).toFixed(2)}M`;
    if (abs >= 1_000) return `${sign}LKR ${(abs / 1_000).toFixed(1)}k`;
    return fmt(n);
};

function StatTile({ icon: Icon, iconBg, iconColor, label, value, sub, onClick, badge }) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="text-left bg-white border border-gray-200/80 rounded-xl p-4 sm:p-5 hover:shadow-md hover:border-indigo-200 transition-all group flex flex-col justify-between min-w-0 w-full cursor-pointer"
        >
            <div className="flex items-start justify-between gap-2 w-full">
                <div className={`p-2.5 rounded-lg shrink-0 ${iconBg} ${iconColor}`}>
                    <Icon size={20} />
                </div>
                {badge && (
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600 whitespace-nowrap">
                        {badge}
                    </span>
                )}
            </div>
            <div className="mt-3.5 min-w-0 w-full">
                <p className="text-xs font-bold text-gray-600 uppercase tracking-wide truncate">{label}</p>
                <p className="text-2xl font-extrabold text-gray-900 mt-1 tabular-nums truncate" title={String(value)}>
                    {value}
                </p>
                {sub && <p className="text-sm text-gray-600 mt-1 truncate" title={sub}>{sub}</p>}
            </div>
        </button>
    );
}

function SectionHeading({ title, badge, actionLabel, onAction }) {
    return (
        <div className="flex items-center justify-between gap-2 mb-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
                <h2 className="text-base font-bold text-gray-800 uppercase tracking-wider">{title}</h2>
                {badge && (
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                        {badge}
                    </span>
                )}
            </div>
            {actionLabel && onAction && (
                <button
                    type="button"
                    onClick={onAction}
                    className="text-sm font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                >
                    {actionLabel} <ArrowRight size={14} />
                </button>
            )}
        </div>
    );
}

export default function DashboardPage() {
    const navigate = useNavigate();
    const { user } = useAuthStore();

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
        () => ({
            startDate,
            endDate,
            branchId: branchId || undefined,
        }),
        [startDate, endDate, branchId]
    );

    const { data: kpisData, isLoading, isFetching, refetch } = useDashboardKpis(queryParams);
    const { data: revenueData } = useRevenueChart({ months: 6, branchId: branchId || undefined });
    const { data: topProductsData } = useTopProducts({ ...queryParams, limit: 5 });
    const { data: topCustomersData } = useTopCustomers({ ...queryParams, limit: 5 });

    const k = kpisData?.data;
    const isBranchFiltered = Boolean(branchId);
    const selectedBranchName = branchOptions.find((b) => b.value === branchId)?.label || 'All Branches';

    const applyPreset = (key) => {
        setPreset(key);
        const range = getPresetRange(key);
        setStartDate(range.startDate);
        setEndDate(range.endDate);
    };

    const getTimeGreeting = () => {
        const hour = new Date().getHours();
        if (hour < 12) return 'Good Morning';
        if (hour < 18) return 'Good Afternoon';
        return 'Good Evening';
    };

    const fmtDateLong = (d) =>
        new Intl.DateTimeFormat('en-LK', {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            year: 'numeric',
        }).format(d);

    const profitMargin =
        k?.revenue?.thisMonth > 0
            ? ((k.grossProfit.thisMonth / k.revenue.thisMonth) * 100).toFixed(1)
            : '0.0';

    const kpiCards = k
        ? [
              {
                  label: 'Revenue',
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
                  label: 'Receivables (A/R)',
                  value: fmtShort(k.receivables?.total),
                  sub: `${k.receivables?.overdueCount || 0} overdue (${fmtShort(k.receivables?.overdue)})`,
                  icon: ArrowRight,
                  iconBg: 'bg-yellow-100/80',
                  iconColor: 'text-yellow-700',
                  cardClass: 'bg-yellow-50 text-yellow-700 border-yellow-200',
                  onClick: () => navigate('/credit-invoices'),
              },
              {
                  label: 'Payables (A/P)',
                  value: fmtShort(k.payables?.total),
                  sub: `${k.payables?.count || 0} unpaid bill(s)`,
                  icon: FileText,
                  iconBg: 'bg-orange-100/80',
                  iconColor: 'text-orange-700',
                  cardClass: 'bg-orange-50 text-orange-700 border-orange-200',
                  onClick: () => navigate('/bills'),
              },
          ]
        : [];

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight">
                        {getTimeGreeting()}, <span className="text-indigo-600">{user?.firstName}!</span>
                    </h1>
                    <p className="text-gray-600 text-base mt-1">
                        Complete overview across all ERP modules —{' '}
                        <span className="font-semibold text-gray-800">{selectedBranchName}</span>
                    </p>
                </div>
                <div className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 rounded-xl shadow-xs text-sm font-semibold text-gray-700 self-start lg:self-auto">
                    <Calendar size={16} className="text-indigo-500" />
                    {fmtDateLong(new Date())}
                </div>
            </div>

            {/* Filters Bar: Date Range Presets + Date Pickers + Branch Filter */}
            <Card className="p-4">
                <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-3.5">
                    <div className="flex flex-wrap items-center gap-2">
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
                                className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
                                    preset === p.key
                                        ? 'bg-[#0F2744] text-white shadow-xs'
                                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                }`}
                            >
                                {p.label}
                            </button>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-end gap-3">
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                                From Date
                            </label>
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => {
                                    setPreset('custom');
                                    setStartDate(e.target.value);
                                }}
                                className="h-[40px] px-3 text-sm font-medium text-gray-800 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-200"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1">
                                To Date
                            </label>
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => {
                                    setPreset('custom');
                                    setEndDate(e.target.value);
                                }}
                                className="h-[40px] px-3 text-sm font-medium text-gray-800 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-200"
                            />
                        </div>
                        <div className="w-48">
                            <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1 flex items-center gap-1">
                                <Building2 size={13} /> Branch
                            </label>
                            <Select
                                placeholder="All Branches"
                                selectClassName="text-sm h-[40px] py-1.5"
                                options={branchOptions}
                                value={branchId}
                                onChange={(e) => setBranchId(e.target.value)}
                            />
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => refetch()}
                            disabled={isFetching}
                            className="h-[40px] px-3.5 text-sm whitespace-nowrap"
                        >
                            <RefreshCw size={15} className={`mr-1.5 ${isFetching ? 'animate-spin' : ''}`} />
                            Refresh
                        </Button>
                    </div>
                </div>
            </Card>

            {isLoading || !k ? (
                <div className="py-20 text-center text-gray-500 font-medium">Loading dashboard overview...</div>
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
                                        <p
                                            className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate"
                                            title={card.value}
                                        >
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

                    {/* 2. Charts + Quick Actions */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                        <Card className="lg:col-span-2 p-5">
                            <div className="flex items-center justify-between mb-3">
                                <h3 className="text-base font-bold text-gray-800">
                                    Revenue vs Expenses (Last 6 Months)
                                </h3>
                                {isBranchFiltered && (
                                    <span className="text-xs text-gray-600">
                                        Revenue filtered by branch
                                    </span>
                                )}
                            </div>
                            <ResponsiveContainer width="100%" height={260}>
                                <LineChart data={Array.isArray(revenueData?.data) ? revenueData.data : []}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                                    <XAxis dataKey="monthLabel" tick={{ fontSize: 12 }} />
                                    <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                                    <Tooltip formatter={(v) => fmt(v)} />
                                    <Legend wrapperStyle={{ fontSize: 12 }} />
                                    <Line
                                        type="monotone"
                                        dataKey="revenue"
                                        name="Revenue"
                                        stroke="#0F2744"
                                        strokeWidth={2.5}
                                        dot={{ fill: '#0F2744', r: 4 }}
                                    />
                                    <Line
                                        type="monotone"
                                        dataKey="expenses"
                                        name="Expenses"
                                        stroke="#EA6A12"
                                        strokeWidth={2.5}
                                        dot={{ fill: '#EA6A12', r: 4 }}
                                    />
                                </LineChart>
                            </ResponsiveContainer>
                        </Card>

                        <Card className="p-5">
                            <h3 className="text-base font-bold text-gray-800 mb-3.5">Quick Actions</h3>
                            <div className="space-y-2.5">
                                {[
                                    { label: 'POS Terminal', path: '/pos', icon: Monitor },
                                    { label: 'New Sales Order', path: '/sales-orders/new', icon: ShoppingCart },
                                    { label: 'Record Payment', path: '/payments/new', icon: CreditCard },
                                    { label: 'Record Expense', path: '/expenses', icon: Receipt },
                                    { label: 'New Purchase Order', path: '/purchase-orders/new', icon: Truck },
                                    { label: 'Reports & Exports', path: '/reports', icon: FileText },
                                ].map((a) => (
                                    <Button
                                        key={a.label}
                                        fullWidth
                                        variant="outline"
                                        size="md"
                                        onClick={() => navigate(a.path)}
                                        className="justify-start py-2.5"
                                    >
                                        <a.icon size={16} className="mr-2.5 text-indigo-600" />
                                        {a.label}
                                        <ArrowRight size={15} className="ml-auto text-gray-400" />
                                    </Button>
                                ))}
                            </div>
                        </Card>
                    </div>

                    {/* 3. Sales, POS & People */}
                    <div>
                        <SectionHeading
                            title="Sales, POS & People"
                            actionLabel="Sales Orders"
                            onAction={() => navigate('/sales-orders')}
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
                            <StatTile
                                icon={ShoppingCart}
                                iconBg="bg-indigo-50"
                                iconColor="text-indigo-600"
                                label="Sales Orders"
                                value={k.orders?.thisMonth || 0}
                                sub={`${k.orders?.today || 0} today · ${k.orders?.pendingApproval || 0} draft`}
                                onClick={() => navigate('/sales-orders')}
                            />
                            <StatTile
                                icon={Clock}
                                iconBg="bg-purple-50"
                                iconColor="text-purple-600"
                                label="Pending Dispatch"
                                value={k.orders?.pendingDispatch || 0}
                                sub="Approved & waiting"
                                onClick={() => navigate('/sales-orders')}
                            />
                            <StatTile
                                icon={Monitor}
                                iconBg="bg-emerald-50"
                                iconColor="text-emerald-600"
                                label="POS Cash Sales"
                                value={fmtShort(k.pos?.cashSales)}
                                sub={`${k.pos?.openRegisters || 0} open · ${k.pos?.sessionsCount || 0} session(s)`}
                                badge={isBranchFiltered ? 'Company-wide' : undefined}
                                onClick={() => navigate('/pos-sessions')}
                            />
                            <StatTile
                                icon={FileText}
                                iconBg="bg-amber-50"
                                iconColor="text-amber-600"
                                label="Credit Notes"
                                value={fmtShort(k.creditNotes?.remaining)}
                                sub={`${k.creditNotes?.count || 0} issued (${fmtShort(k.creditNotes?.total)})`}
                                onClick={() => navigate('/credit-notes')}
                            />
                            <StatTile
                                icon={Users}
                                iconBg="bg-cyan-50"
                                iconColor="text-cyan-700"
                                label="Customers"
                                value={k.customers?.total || 0}
                                sub={`${k.customers?.newThisMonth || 0} new · ${k.customers?.onHold || 0} on hold`}
                                onClick={() => navigate('/customers')}
                            />
                            <StatTile
                                icon={Truck}
                                iconBg="bg-slate-100"
                                iconColor="text-slate-700"
                                label="Suppliers & Users"
                                value={`${k.suppliers?.total || 0} / ${k.users?.active || 0}`}
                                sub={`${k.suppliers?.newInPeriod || 0} new supplier(s)`}
                                badge={isBranchFiltered ? 'Company-wide' : undefined}
                                onClick={() => navigate('/suppliers')}
                            />
                        </div>
                    </div>

                    {/* 4. Inventory, Procurement & Returns */}
                    <div>
                        <SectionHeading
                            title="Inventory, Procurement & Returns"
                            actionLabel="Stock Levels"
                            onAction={() => navigate('/stock')}
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
                            <StatTile
                                icon={Boxes}
                                iconBg="bg-blue-50"
                                iconColor="text-blue-600"
                                label="Stock Valuation"
                                value={fmtShort(k.stock?.totalValue)}
                                sub={`${k.stock?.totalUnits?.toLocaleString('en-LK') || 0} units · ${k.stock?.totalProducts || 0} SKUs`}
                                onClick={() => navigate('/stock')}
                            />
                            <StatTile
                                icon={AlertTriangle}
                                iconBg="bg-red-50"
                                iconColor="text-red-600"
                                label="Low Stock Alerts"
                                value={k.stock?.lowStockCount || 0}
                                sub="At or below reorder"
                                onClick={() => navigate('/reports/inventory/low-stock')}
                            />
                            <StatTile
                                icon={ArrowLeftRight}
                                iconBg="bg-teal-50"
                                iconColor="text-teal-700"
                                label="Stock Movements"
                                value={(k.stock?.movementsIn || 0) + (k.stock?.movementsOut || 0)}
                                sub={`IN: ${k.stock?.movementsIn || 0} · OUT: ${k.stock?.movementsOut || 0}`}
                                onClick={() => navigate('/stock-movements')}
                            />
                            <StatTile
                                icon={Package}
                                iconBg="bg-indigo-50"
                                iconColor="text-indigo-600"
                                label="Purchase Orders"
                                value={fmtShort(k.procurement?.poValue)}
                                sub={`${k.procurement?.poCount || 0} POs · ${k.procurement?.openPoCount || 0} open · ${k.procurement?.grnCount || 0} GRNs`}
                                onClick={() => navigate('/purchase-orders')}
                            />
                            <StatTile
                                icon={RotateCcw}
                                iconBg="bg-orange-50"
                                iconColor="text-orange-600"
                                label="Returns"
                                value={(k.returns?.thisMonth || 0) + (k.returns?.supplierCount || 0)}
                                sub={`Cust: ${fmtShort(k.returns?.value)} · Sup: ${fmtShort(k.returns?.supplierValue)}`}
                                onClick={() => navigate('/returns')}
                            />
                            <StatTile
                                icon={AlertTriangle}
                                iconBg="bg-rose-50"
                                iconColor="text-rose-600"
                                label="Damages & Scrap"
                                value={fmtShort(k.damages?.value)}
                                sub={`${k.damages?.count || 0} record(s) in period`}
                                onClick={() => navigate('/damages')}
                            />
                        </div>
                    </div>

                    {/* 5. Finance (Banking, Transfers & Cheques) */}
                    <div>
                        <SectionHeading
                            title="Finance & Banking"
                            badge={isBranchFiltered ? 'Company-wide' : undefined}
                            actionLabel="Bank Accounts"
                            onAction={() => navigate('/bank-accounts')}
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                            <StatTile
                                icon={Landmark}
                                iconBg="bg-[#0F2744]/10"
                                iconColor="text-[#0F2744]"
                                label="Total Bank Balance"
                                value={fmtShort(k.finance?.bankBalance)}
                                sub={`${k.finance?.bankCount || 0} active account(s)`}
                                onClick={() => navigate('/bank-accounts')}
                            />
                            <StatTile
                                icon={ArrowLeftRight}
                                iconBg="bg-blue-50"
                                iconColor="text-blue-600"
                                label="Fund Transfers"
                                value={fmtShort(k.finance?.transfersTotal)}
                                sub={`${k.finance?.transfersCount || 0} transfer(s) in period`}
                                onClick={() => navigate('/bank-accounts')}
                            />
                            <StatTile
                                icon={FileCheck}
                                iconBg="bg-amber-50"
                                iconColor="text-amber-700"
                                label="Pending Cheques"
                                value={(k.finance?.chequesPendingInCount || 0) + (k.finance?.chequesPendingOutCount || 0)}
                                sub={`In: ${fmtShort(k.finance?.chequesPendingInTotal)} · Out: ${fmtShort(k.finance?.chequesPendingOutTotal)}`}
                                onClick={() => navigate('/cheques')}
                            />
                            <StatTile
                                icon={FileCheck}
                                iconBg="bg-emerald-50"
                                iconColor="text-emerald-700"
                                label="Cleared / Bounced"
                                value={fmtShort(k.finance?.chequesClearedTotal)}
                                sub={`${k.finance?.chequesBouncedCount || 0} bounced cheque(s)`}
                                onClick={() => navigate('/cheques')}
                            />
                        </div>
                    </div>

                    {/* 6. Manufacturing & Repairs + HR & Payroll */}
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                        <div className="xl:col-span-4">
                            <SectionHeading
                                title="Manufacturing & Repairs"
                                actionLabel="Production"
                                onAction={() => navigate('/production-orders')}
                            />
                            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-3.5">
                                <StatTile
                                    icon={Factory}
                                    iconBg="bg-purple-50"
                                    iconColor="text-purple-600"
                                    label="Production Orders"
                                    value={k.production?.active || 0}
                                    sub={`${k.production?.completedThisMonth || 0} completed · ${k.production?.totalBoms || 0} BOMs`}
                                    onClick={() => navigate('/production-orders')}
                                />
                                <StatTile
                                    icon={Wrench}
                                    iconBg="bg-orange-50"
                                    iconColor="text-orange-600"
                                    label="Repair Orders"
                                    value={k.repairs?.active || 0}
                                    sub={`${k.repairs?.completed || 0} completed in period`}
                                    onClick={() => navigate('/repairs')}
                                />
                            </div>
                        </div>

                        <div className="xl:col-span-8">
                            <SectionHeading
                                title="HR & Payroll"
                                badge={isBranchFiltered ? 'Company-wide' : undefined}
                                actionLabel="Payroll"
                                onAction={() => navigate('/payroll')}
                            />
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                                <StatTile
                                    icon={UserCheck}
                                    iconBg="bg-emerald-50"
                                    iconColor="text-emerald-700"
                                    label="Employees & Attendance"
                                    value={k.hr?.activeEmployees || 0}
                                    sub={`Present: ${k.hr?.presentCount || 0} · Late: ${k.hr?.lateCount || 0} · OT: ${k.hr?.overtimeHours || 0}h`}
                                    onClick={() => navigate('/attendance')}
                                />
                                <StatTile
                                    icon={Calendar}
                                    iconBg="bg-amber-50"
                                    iconColor="text-amber-700"
                                    label="Pending Leaves"
                                    value={k.hr?.pendingLeaves || 0}
                                    sub={`${k.hr?.leaveCount || 0} leave day(s) in period`}
                                    onClick={() => navigate('/leaves')}
                                />
                                <StatTile
                                    icon={Wallet}
                                    iconBg="bg-rose-50"
                                    iconColor="text-rose-700"
                                    label="Employee Loans"
                                    value={fmtShort(k.hr?.activeLoanRemaining)}
                                    sub={`${k.hr?.pendingLoanCount || 0} pending approval`}
                                    onClick={() => navigate('/loans')}
                                />
                                <StatTile
                                    icon={Banknote}
                                    iconBg="bg-blue-50"
                                    iconColor="text-blue-700"
                                    label="Salary Advances"
                                    value={fmtShort(k.hr?.approvedAdvanceTotal)}
                                    sub={`${k.hr?.pendingAdvanceCount || 0} pending (${fmtShort(k.hr?.pendingAdvanceTotal)})`}
                                    onClick={() => navigate('/advances')}
                                />
                                <StatTile
                                    icon={ShieldCheck}
                                    iconBg="bg-[#0F2744]/10"
                                    iconColor="text-[#0F2744]"
                                    label="Latest EPF / ETF"
                                    value={
                                        k.hr?.latestPayroll
                                            ? fmtShort(k.hr.latestPayroll.totalEpf + k.hr.latestPayroll.totalEtf)
                                            : 'LKR 0'
                                    }
                                    sub={
                                        k.hr?.latestPayroll
                                            ? `EPF: ${fmtShort(k.hr.latestPayroll.totalEpf)} · ETF: ${fmtShort(k.hr.latestPayroll.totalEtf)}`
                                            : 'No payroll run yet'
                                    }
                                    onClick={() => navigate('/epf-etf')}
                                />
                                <StatTile
                                    icon={Layers}
                                    iconBg="bg-indigo-50"
                                    iconColor="text-indigo-700"
                                    label="Latest Payroll"
                                    value={k.hr?.latestPayroll ? fmtShort(k.hr.latestPayroll.netPay) : '—'}
                                    sub={
                                        k.hr?.latestPayroll
                                            ? `${MONTH_NAMES[k.hr.latestPayroll.periodMonth - 1]} ${k.hr.latestPayroll.periodYear} · ${k.hr.latestPayroll.status}`
                                            : 'No payroll processed'
                                    }
                                    onClick={() =>
                                        k.hr?.latestPayroll
                                            ? navigate(`/payroll/${k.hr.latestPayroll.id}`)
                                            : navigate('/payroll')
                                    }
                                />
                            </div>
                        </div>
                    </div>

                    {/* 7. Top Products & Top Customers */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        <Card className="p-5">
                            <div className="flex justify-between items-center mb-4">
                                <h3 className="text-base font-bold text-gray-800">Top Products (Selected Period)</h3>
                                <Button variant="outline" size="sm" onClick={() => navigate('/reports/sales-by-product')}>
                                    View All
                                </Button>
                            </div>
                            {(!Array.isArray(topProductsData?.data) || topProductsData.data.length === 0) ? (
                                <p className="text-center text-gray-500 py-8 text-sm">No sales in this period</p>
                            ) : (
                                <div className="space-y-2.5">
                                    {topProductsData.data.map((p, idx) => (
                                        <div key={p._id} className="flex items-center justify-between py-2.5 border-b last:border-0">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <span className="w-7 h-7 bg-indigo-50 text-indigo-700 rounded-full flex items-center justify-center text-sm font-bold shrink-0">
                                                    {idx + 1}
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="text-[15px] font-semibold text-gray-900 truncate">{p.productName}</p>
                                                    <p className="text-xs text-gray-600 font-mono">{p.productCode}</p>
                                                </div>
                                            </div>
                                            <div className="text-right shrink-0 ml-2">
                                                <p className="text-[15px] font-bold text-gray-900 tabular-nums">{fmt(p.revenue)}</p>
                                                <p className="text-xs text-gray-600">{p.quantitySold} units</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </Card>

                        <Card className="p-5">
                            <div className="flex justify-between items-center mb-4">
                                <h3 className="text-base font-bold text-gray-800">Top Customers (Selected Period)</h3>
                                <Button variant="outline" size="sm" onClick={() => navigate('/customers')}>
                                    View All
                                </Button>
                            </div>
                            {(!Array.isArray(topCustomersData?.data) || topCustomersData.data.length === 0) ? (
                                <p className="text-center text-gray-500 py-8 text-sm">No invoices in this period</p>
                            ) : (
                                <div className="space-y-2.5">
                                    {topCustomersData.data.map((c, idx) => (
                                        <div key={c._id} className="flex items-center justify-between py-2.5 border-b last:border-0">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <span className="w-7 h-7 bg-[#0F2744]/10 text-[#0F2744] rounded-full flex items-center justify-center text-sm font-bold shrink-0">
                                                    {idx + 1}
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="text-[15px] font-semibold text-gray-900 truncate">{c.customerName}</p>
                                                    <p className="text-xs text-gray-600 font-mono">{c.customerCode}</p>
                                                </div>
                                            </div>
                                            <div className="text-right shrink-0 ml-2">
                                                <p className="text-[15px] font-bold text-gray-900 tabular-nums">{fmt(c.totalInvoiced)}</p>
                                                <p className="text-xs text-gray-600">
                                                    {c.invoiceCount} invoice{c.invoiceCount !== 1 ? 's' : ''}
                                                </p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </Card>
                    </div>

                    {/* 8. Low Stock Alerts */}
                    {k.stock?.lowStockItems?.length > 0 && (
                        <Card className="p-5 border-l-4 border-l-red-500">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-base font-bold text-red-700 flex items-center gap-2">
                                    <AlertTriangle size={20} /> Low Stock Alerts
                                    {isBranchFiltered && (
                                        <span className="text-sm font-medium text-gray-600">({selectedBranchName})</span>
                                    )}
                                </h3>
                                <Button variant="outline" size="sm" onClick={() => navigate('/stock')}>
                                    View Stock
                                </Button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {k.stock.lowStockItems.slice(0, 12).map((item) => (
                                    <div key={item.productId} className="flex items-center justify-between py-3 px-3.5 bg-red-50 rounded-lg border border-red-100">
                                        <div className="min-w-0 pr-2">
                                            <p className="text-[15px] font-semibold text-gray-900 truncate">{item.productName}</p>
                                            <p className="text-xs text-gray-600 font-mono">{item.productCode}</p>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <Badge variant="danger">{item.available} left</Badge>
                                            <p className="text-xs text-gray-600 mt-1">Reorder: {item.reorderLevel}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </Card>
                    )}
                </>
            )}
        </div>
    );
}
