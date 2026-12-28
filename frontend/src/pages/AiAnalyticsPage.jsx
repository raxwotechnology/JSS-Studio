import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import {
    Sparkles, TrendingUp, AlertTriangle, Send, Bot, RefreshCw,
    CreditCard, ArrowUpRight, ArrowDownRight, Calendar, ChevronLeft,
    ChevronRight, BarChart3, DollarSign, RotateCcw, Search,
} from 'lucide-react';
import {
    ComposedChart, BarChart, Bar, Area, Line, XAxis, YAxis, CartesianGrid,
    Tooltip, ResponsiveContainer, Legend,
} from 'recharts';
import toast from 'react-hot-toast';

import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Select from '../components/ui/Select';
import api from '../api/axios';

const fmt = (n) =>
    new Intl.NumberFormat('en-LK', {
        style: 'currency',
        currency: 'LKR',
        minimumFractionDigits: 2,
    }).format(n || 0);

const fmtShort = (n) => {
    const abs = Math.abs(n || 0);
    const sign = n < 0 ? '-' : '';
    if (abs >= 1000000) return `${sign}${(abs / 1000000).toFixed(1)}M`;
    if (abs >= 1000) return `${sign}${(abs / 1000).toFixed(0)}k`;
    return `${sign}${abs}`;
};

const QUICK_PROMPTS = [
    'Next 30 days sales kohoma weida?',
    'Monawada stock ikmanin iwara wenna yanne?',
    'Credit risk & overdue customers kauda?',
    'Top selling products monawada?',
];

const buildLocalMonths = (count = 24) => {
    const now = new Date();
    const list = [];
    for (let i = 0; i < count; i++) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const label = d.toLocaleDateString('en-LK', { month: 'long', year: 'numeric' });
        list.push({ value, label });
    }
    return list;
};

export default function AiAnalyticsPage() {
    const currentMonthKey = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    const [selectedMonth, setSelectedMonth] = useState(currentMonthKey);
    const [horizonDays, setHorizonDays] = useState(30);
    const [question, setQuestion] = useState('');

    // Table & panel filters
    const [stockSearch, setStockSearch] = useState('');
    const [stockRiskFilter, setStockRiskFilter] = useState('all');
    const [stockReorderFilter, setStockReorderFilter] = useState('all');
    const [trendSearch, setTrendSearch] = useState('');
    const [trendFilter, setTrendFilter] = useState('all');
    const [creditSearch, setCreditSearch] = useState('');
    const [creditFilter, setCreditFilter] = useState('all');

    const [chatHistory, setChatHistory] = useState([
        {
            role: 'assistant',
            text: 'Ayubowan! I analyze your live sales, historical months, stock velocity, and credit data. Switch to any previous month above or ask me anything in English or Sinhala/Singlish.',
        },
    ]);

    const { data: res, isLoading, refetch, isFetching } = useQuery({
        queryKey: ['ai-insights', horizonDays, selectedMonth],
        queryFn: async () =>
            (
                await api.get('/reports/ai/insights', {
                    params: {
                        horizonDays,
                        month: selectedMonth !== currentMonthKey ? selectedMonth : undefined,
                    },
                })
            ).data,
    });

    const askMutation = useMutation({
        mutationFn: async (q) =>
            (
                await api.post('/reports/ai/ask', {
                    question: q,
                    horizonDays,
                    month: selectedMonth !== currentMonthKey ? selectedMonth : undefined,
                })
            ).data,
        onSuccess: (data) => {
            setChatHistory((prev) => [
                ...prev,
                { role: 'assistant', text: data?.data?.answer || 'No response' },
            ]);
        },
        onError: (err) => {
            toast.error(err.response?.data?.message || 'AI query failed');
        },
    });

    const handleAsk = (qText) => {
        const text = (qText ?? question).trim();
        if (!text || askMutation.isPending) return;
        setChatHistory((prev) => [...prev, { role: 'user', text }]);
        if (!qText) setQuestion('');
        askMutation.mutate(text);
    };

    const ai = res?.data;
    const localMonths = buildLocalMonths(24);
    const availableMonths = (() => {
        const merged = new Map();
        for (const m of localMonths) merged.set(m.value, m);
        for (const m of ai?.availableMonths || []) merged.set(m.value, m);
        return Array.from(merged.values()).sort((a, b) => (a.value < b.value ? 1 : -1));
    })();
    const currentIdx = availableMonths.findIndex((m) => m.value === selectedMonth);
    const canGoPrev = currentIdx >= 0 && currentIdx < availableMonths.length - 1;
    const canGoNext = currentIdx > 0;
    const isHistorical = Boolean(ai?.isHistoricalMonth);
    const backendMissingHistoricalSupport =
        selectedMonth !== currentMonthKey && ai && ai.isHistoricalMonth === undefined;

    const allStockouts = ai?.stockoutPredictions || [];
    const riskOptions = (() => {
        const defaults = ['critical', 'warning', 'healthy'];
        const found = Array.from(new Set(allStockouts.map((i) => i.risk).filter(Boolean)));
        const merged = Array.from(new Set([...defaults, ...found]));
        return [
            { value: 'all', label: 'All Risks' },
            ...merged.map((r) => ({ value: r, label: r.charAt(0).toUpperCase() + r.slice(1) })),
        ];
    })();
    const filteredStockouts = allStockouts.filter((item) => {
        const q = stockSearch.trim().toLowerCase();
        const matchesSearch = !q
            || item.name?.toLowerCase().includes(q)
            || item.productCode?.toLowerCase().includes(q);
        const matchesRisk = stockRiskFilter === 'all' || item.risk === stockRiskFilter;
        const matchesReorder = stockReorderFilter === 'all'
            || (stockReorderFilter === 'needed' ? Number(item.recommendedReorderQty || 0) > 0 : Number(item.recommendedReorderQty || 0) <= 0);
        return matchesSearch && matchesRisk && matchesReorder;
    });
    const hasStockFilters = stockSearch.trim() !== '' || stockRiskFilter !== 'all' || stockReorderFilter !== 'all';

    const allTrending = ai?.trendingProducts || [];
    const filteredTrending = allTrending.filter((p) => {
        const q = trendSearch.trim().toLowerCase();
        const matchesSearch = !q || p.name?.toLowerCase().includes(q);
        const matchesTrend = trendFilter === 'all'
            || (trendFilter === 'up' ? Number(p.trendPct || 0) >= 0 : Number(p.trendPct || 0) < 0);
        return matchesSearch && matchesTrend;
    });

    const allCredits = ai?.creditRisks || [];
    const filteredCredits = allCredits.filter((c) => {
        const q = creditSearch.trim().toLowerCase();
        const matchesSearch = !q
            || c.displayName?.toLowerCase().includes(q)
            || c.customerCode?.toLowerCase().includes(q)
            || c.primaryContact?.phone?.toLowerCase().includes(q);
        const overdue = Number(c.creditStatus?.overdueAmount || 0) > 0;
        const matchesStatus = creditFilter === 'all'
            || (creditFilter === 'overdue' ? overdue : !overdue);
        return matchesSearch && matchesStatus;
    });

    const kpiCards = ai
        ? isHistorical
            ? [
                  {
                      label: `Revenue (${ai.selectedMonthLabel})`,
                      value: fmt(ai.kpis.monthRevenue),
                      subtext: `${ai.kpis.monthOrders} invoice${ai.kpis.monthOrders === 1 ? '' : 's'}`,
                      cardClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                      iconBg: 'bg-indigo-100/80 text-indigo-700',
                      icon: DollarSign,
                  },
                  {
                      label: 'Net Profit',
                      value: fmt(ai.kpis.monthProfit),
                      subtext: `Expenses: ${fmt(ai.kpis.monthExpenses)}`,
                      cardClass: ai.kpis.monthProfit >= 0 ? 'bg-green-50 text-green-700 border-green-200' : 'bg-red-50 text-red-700 border-red-200',
                      iconBg: ai.kpis.monthProfit >= 0 ? 'bg-green-100/80 text-green-700' : 'bg-red-100/80 text-red-700',
                      icon: TrendingUp,
                  },
                  {
                      label: 'Month vs Prior',
                      value: `${ai.kpis.growthPct >= 0 ? '+' : ''}${ai.kpis.growthPct}%`,
                      subtext: `Prior: ${fmt(ai.kpis.prevMonthRevenue)}`,
                      cardClass: ai.kpis.growthPct >= 0 ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-yellow-50 text-yellow-700 border-yellow-200',
                      iconBg: ai.kpis.growthPct >= 0 ? 'bg-blue-100/80 text-blue-700' : 'bg-yellow-100/80 text-yellow-700',
                      icon: BarChart3,
                  },
                  {
                      label: 'Credit Exposure (Live)',
                      value: fmt(ai.kpis.totalReceivables),
                      subtext: `Overdue: ${fmt(ai.kpis.totalOverdue)}`,
                      cardClass: ai.kpis.totalOverdue > 0 ? 'bg-red-50 text-red-700 border-red-200' : 'bg-slate-50 text-slate-700 border-slate-200',
                      iconBg: ai.kpis.totalOverdue > 0 ? 'bg-red-100/80 text-red-700' : 'bg-slate-200/70 text-slate-700',
                      icon: CreditCard,
                  },
              ]
            : [
                  {
                      label: `Projected Revenue (${ai.horizonDays}D)`,
                      value: fmt(ai.kpis.projectedRevenue),
                      subtext: `Avg ${fmt(ai.kpis.avgDailyRevenue)} / day`,
                      cardClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                      iconBg: 'bg-indigo-100/80 text-indigo-700',
                      icon: DollarSign,
                  },
                  {
                      label: 'Sales Momentum',
                      value: `${ai.kpis.growthPct >= 0 ? '+' : ''}${ai.kpis.growthPct}%`,
                      subtext: `Last 30d: ${fmt(ai.kpis.last30Revenue)}`,
                      cardClass: ai.kpis.growthPct >= 0 ? 'bg-green-50 text-green-700 border-green-200' : 'bg-yellow-50 text-yellow-700 border-yellow-200',
                      iconBg: ai.kpis.growthPct >= 0 ? 'bg-green-100/80 text-green-700' : 'bg-yellow-100/80 text-yellow-700',
                      icon: TrendingUp,
                  },
                  {
                      label: 'Stockout Risks',
                      value: `${ai.kpis.criticalStockouts} Critical`,
                      subtext: `${ai.kpis.warningStockouts} warning (<14d)`,
                      cardClass: ai.kpis.criticalStockouts > 0 ? 'bg-red-50 text-red-700 border-red-200' : 'bg-green-50 text-green-700 border-green-200',
                      iconBg: ai.kpis.criticalStockouts > 0 ? 'bg-red-100/80 text-red-700' : 'bg-green-100/80 text-green-700',
                      icon: AlertTriangle,
                  },
                  {
                      label: 'Credit Exposure',
                      value: fmt(ai.kpis.totalReceivables),
                      subtext: `Overdue: ${fmt(ai.kpis.totalOverdue)}`,
                      cardClass: ai.kpis.totalOverdue > 0 ? 'bg-yellow-50 text-yellow-700 border-yellow-200' : 'bg-blue-50 text-blue-700 border-blue-200',
                      iconBg: ai.kpis.totalOverdue > 0 ? 'bg-yellow-100/80 text-yellow-700' : 'bg-blue-100/80 text-blue-700',
                      icon: CreditCard,
                  },
              ]
        : [];

    return (
        <div className="space-y-6">
            {/* Polished Responsive Header */}
            <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                        <span className="p-1.5 rounded-lg bg-indigo-100 text-indigo-600">
                            <Sparkles size={20} />
                        </span>
                        AI Analytics &amp; Forecasting
                    </h1>
                    <p className="text-sm text-gray-500 mt-1">
                        {isHistorical
                            ? `Viewing historical performance for ${ai?.selectedMonthLabel}`
                            : 'Predictive revenue trends, previous month comparisons, stockout alerts & AI insights'}
                    </p>
                </div>

                {/* Controls Toolbar */}
                <div className="flex flex-wrap items-center gap-2.5">
                    {/* Month Selector with Prev / Next */}
                    <div className="inline-flex items-center bg-white border border-gray-200 rounded-xl shadow-xs overflow-hidden">
                        <button
                            type="button"
                            disabled={!canGoPrev}
                            onClick={() => canGoPrev && setSelectedMonth(availableMonths[currentIdx + 1].value)}
                            className="p-2 text-gray-600 hover:bg-gray-100 disabled:opacity-30 transition"
                            title="Previous month"
                        >
                            <ChevronLeft size={16} />
                        </button>
                        <div className="flex items-center gap-1.5 px-1.5 border-x border-gray-100">
                            <Calendar size={14} className="text-indigo-600 flex-shrink-0" />
                            <select
                                value={selectedMonth}
                                onChange={(e) => setSelectedMonth(e.target.value)}
                                className="py-1.5 pr-1 text-xs font-semibold text-gray-800 bg-transparent focus:outline-none cursor-pointer"
                            >
                                {availableMonths.map((m) => (
                                    <option key={m.value} value={m.value}>
                                        {m.value === currentMonthKey ? `${m.label} (Live)` : m.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <button
                            type="button"
                            disabled={!canGoNext}
                            onClick={() => canGoNext && setSelectedMonth(availableMonths[currentIdx - 1].value)}
                            className="p-2 text-gray-600 hover:bg-gray-100 disabled:opacity-30 transition"
                            title="Next month"
                        >
                            <ChevronRight size={16} />
                        </button>
                    </div>

                    {/* Forecast Horizon Pills (only in Live mode) */}
                    {selectedMonth === currentMonthKey ? (
                        <div className="inline-flex bg-white border border-gray-200 rounded-xl p-1 shadow-xs">
                            {[7, 14, 30].map((d) => (
                                <button
                                    key={d}
                                    type="button"
                                    onClick={() => setHorizonDays(d)}
                                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition ${
                                        horizonDays === d
                                            ? 'bg-indigo-600 text-white shadow-sm'
                                            : 'text-gray-600 hover:bg-gray-100'
                                    }`}
                                >
                                    {d}D Forecast
                                </button>
                            ))}
                        </div>
                    ) : (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedMonth(currentMonthKey)}
                            className="whitespace-nowrap"
                        >
                            Back to Live Forecast
                        </Button>
                    )}

                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => refetch()}
                        loading={isFetching}
                        className="whitespace-nowrap"
                    >
                        <RefreshCw size={14} className="mr-1.5" /> Refresh
                    </Button>
                </div>
            </div>

            {/* Notice if backend hasn't been restarted for historical month API yet */}
            {backendMissingHistoricalSupport && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                    <strong>Backend restart required:</strong> Restart your backend server (`Ctrl+C` → `npm start`) so historical data for <strong>{availableMonths.find((m) => m.value === selectedMonth)?.label}</strong> loads properly.
                </div>
            )}

            {isLoading || !ai ? (
                <Card className="p-16 text-center text-gray-500">
                    <Sparkles className="w-8 h-8 text-indigo-500 animate-pulse mx-auto mb-3" />
                    <p className="font-medium">Analyzing sales, historical months, stock velocity, and credit patterns...</p>
                </Card>
            ) : (
                <>
                    {/* Even-height KPI Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                        {kpiCards.map((kpi) => {
                            const Icon = kpi.icon;
                            return (
                                <div
                                    key={kpi.label}
                                    className={`border rounded-lg p-3.5 min-w-0 ${kpi.cardClass}`}
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="text-xs font-medium leading-snug">{kpi.label}</p>
                                        <div className={`p-1.5 rounded-md shrink-0 ${kpi.iconBg}`}>
                                            <Icon className="w-4 h-4" />
                                        </div>
                                    </div>
                                    <p className="text-lg sm:text-xl font-bold mt-1 tabular-nums leading-tight break-words" title={kpi.value}>
                                        {kpi.value}
                                    </p>
                                    <p className="text-xs opacity-80 mt-0.5">{kpi.subtext}</p>
                                </div>
                            );
                        })}
                    </div>

                    {/* Executive AI Insights */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {(ai.insights || []).map((ins, i) => {
                            const styles =
                                ins.type === 'danger'
                                    ? 'bg-red-50 border-red-200 text-red-900'
                                    : ins.type === 'warning'
                                    ? 'bg-amber-50 border-amber-200 text-amber-900'
                                    : ins.type === 'positive'
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                    : 'bg-blue-50 border-blue-200 text-blue-900';
                            const InsIcon =
                                ins.type === 'danger'
                                    ? AlertTriangle
                                    : ins.type === 'warning'
                                    ? CreditCard
                                    : ins.type === 'info'
                                    ? RotateCcw
                                    : TrendingUp;
                            return (
                                <div key={i} className={`rounded-xl border p-3.5 flex items-start gap-2.5 ${styles}`}>
                                    <InsIcon size={16} className="mt-0.5 flex-shrink-0 opacity-80" />
                                    <div>
                                        <p className="text-[11px] font-bold uppercase tracking-wider mb-0.5">{ins.title}</p>
                                        <p className="text-xs leading-relaxed">{ins.detail}</p>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Main Chart + AI Business Advisor */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
                        <Card className="lg:col-span-2 p-6 flex flex-col">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                                <div>
                                    <h3 className="text-base font-bold text-gray-900">
                                        {isHistorical
                                            ? `Daily Revenue — ${ai.selectedMonthLabel}`
                                            : `Revenue History & ${ai.horizonDays}-Day AI Forecast`}
                                    </h3>
                                    <p className="text-xs text-gray-500 mt-0.5">
                                        {isHistorical
                                            ? 'Actual daily sales revenue recorded during the selected month'
                                            : 'Past 30 days actuals vs predicted trajectory with confidence band'}
                                    </p>
                                </div>
                                <Badge variant={ai.kpis.growthPct >= 0 ? 'success' : 'warning'}>
                                    {ai.kpis.growthPct >= 0 ? 'Upward Trend' : 'Softening Trend'}
                                </Badge>
                            </div>
                            <div className="flex-1 min-h-[320px]">
                                <ResponsiveContainer width="100%" height={320}>
                                    <ComposedChart data={ai.chartData || []}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                                        <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#64748b' }} />
                                        <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={fmtShort} width={52} />
                                        <Tooltip
                                            formatter={(val) => (val !== null ? fmt(val) : '—')}
                                            contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                                        />
                                        <Legend wrapperStyle={{ fontSize: '12px' }} />
                                        {!isHistorical && (
                                            <Area
                                                type="monotone"
                                                dataKey="upper"
                                                name="Upper Confidence"
                                                stroke="none"
                                                fill="#c7d2fe"
                                                fillOpacity={0.35}
                                                connectNulls
                                            />
                                        )}
                                        <Line
                                            type="monotone"
                                            dataKey="actual"
                                            name="Actual Revenue"
                                            stroke="#4f46e5"
                                            strokeWidth={2.5}
                                            dot={isHistorical ? { r: 2.5 } : false}
                                            connectNulls={false}
                                        />
                                        {!isHistorical && (
                                            <Line
                                                type="monotone"
                                                dataKey="forecast"
                                                name="AI Forecast"
                                                stroke="#10b981"
                                                strokeWidth={2.5}
                                                strokeDasharray="5 5"
                                                dot={false}
                                                connectNulls={false}
                                            />
                                        )}
                                    </ComposedChart>
                                </ResponsiveContainer>
                            </div>
                        </Card>

                        {/* AI Business Advisor Chat */}
                        <Card className="flex flex-col h-[430px] overflow-hidden border-indigo-100">
                            <div className="px-4 py-3.5 bg-gradient-to-r from-indigo-600 to-purple-600 text-white flex items-center gap-2.5 flex-shrink-0">
                                <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center">
                                    <Bot size={18} />
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold leading-tight">AI Business Advisor</h3>
                                    <p className="text-xs text-indigo-100">English or Sinhala / Singlish</p>
                                </div>
                            </div>

                            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-slate-50">
                                {chatHistory.map((msg, idx) => (
                                    <div
                                        key={idx}
                                        className={`px-3.5 py-2.5 rounded-2xl text-[13px] whitespace-pre-line leading-relaxed max-w-[92%] ${
                                            msg.role === 'user'
                                                ? 'ml-auto bg-indigo-600 text-white rounded-br-sm'
                                                : 'bg-white border border-gray-200 text-gray-800 rounded-bl-sm shadow-xs'
                                        }`}
                                    >
                                        {msg.text}
                                    </div>
                                ))}
                                {askMutation.isPending && (
                                    <div className="bg-white border border-gray-200 text-gray-500 px-3.5 py-2.5 rounded-2xl text-[13px] w-28 animate-pulse">
                                        Analyzing...
                                    </div>
                                )}
                            </div>

                            <div className="px-3 py-2 bg-white border-t border-gray-100 flex flex-wrap gap-1.5">
                                {QUICK_PROMPTS.map((qp) => (
                                    <button
                                        key={qp}
                                        type="button"
                                        onClick={() => handleAsk(qp)}
                                        className="text-[11px] px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-medium transition"
                                    >
                                        {qp}
                                    </button>
                                ))}
                            </div>

                            <form
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    handleAsk();
                                }}
                                className="p-3 border-t border-gray-100 bg-white flex gap-2 flex-shrink-0"
                            >
                                <input
                                    type="text"
                                    placeholder="Ask about sales, months, stock..."
                                    value={question}
                                    onChange={(e) => setQuestion(e.target.value)}
                                    className="flex-1 min-w-0 px-3 py-2 border border-gray-200 rounded-lg text-[13px] outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                                />
                                <Button
                                    type="submit"
                                    size="sm"
                                    variant="primary"
                                    disabled={!question.trim() || askMutation.isPending}
                                >
                                    <Send size={14} />
                                </Button>
                            </form>
                        </Card>
                    </div>

                    {/* 6-Month Comparison Chart (clickable to jump to any month!) */}
                    {ai.monthlyHistory?.length > 0 && (
                        <Card className="p-6">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                                <div>
                                    <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                        <BarChart3 size={16} className="text-indigo-600" />
                                        Monthly Revenue, Expenses &amp; Profit Comparison
                                    </h3>
                                    <p className="text-xs text-gray-500 mt-0.5">
                                        Click a month pill below to inspect that month&apos;s detailed breakdown
                                    </p>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {ai.monthlyHistory.map((m) => (
                                        <button
                                            key={m.month}
                                            type="button"
                                            onClick={() => setSelectedMonth(m.month)}
                                            className={`text-[11px] font-medium px-2.5 py-1 rounded-full border transition ${
                                                selectedMonth === m.month
                                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                                            }`}
                                        >
                                            {m.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <ResponsiveContainer width="100%" height={260}>
                                <BarChart data={ai.monthlyHistory}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748b' }} />
                                    <YAxis tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={fmtShort} width={52} />
                                    <Tooltip
                                        formatter={(val) => fmt(val)}
                                        contentStyle={{ borderRadius: '10px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                                    />
                                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                                    <Bar dataKey="revenue" name="Revenue" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                                    <Bar dataKey="expenses" name="Expenses" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                                    <Bar dataKey="profit" name="Net Profit" fill="#10b981" radius={[6, 6, 0, 0]} />
                                </BarChart>
                            </ResponsiveContainer>
                        </Card>
                    )}

                    {/* Stockout & Reorder Predictor Table */}
                    <Card className="overflow-hidden">
                        <div className="px-6 py-4 border-b space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                                        <AlertTriangle size={16} className="text-amber-500" />
                                        AI Stockout &amp; Restock Forecast (Live)
                                    </h3>
                                    <p className="text-xs text-gray-500 mt-0.5">
                                        Predicted stockout dates based on 30-day sales velocity &amp; recommended order quantities
                                    </p>
                                </div>
                                <span className="text-xs text-gray-500 tabular-nums whitespace-nowrap">
                                    {filteredStockouts.length} of {allStockouts.length}
                                </span>
                            </div>
                            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                                <div className="relative flex-1 min-w-[200px]">
                                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                    <input
                                        type="text"
                                        placeholder="Search product or code..."
                                        value={stockSearch}
                                        onChange={(e) => setStockSearch(e.target.value)}
                                        className="w-full h-[38px] pl-8 pr-3 border border-gray-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                                    />
                                </div>
                                <Select
                                    className="w-40 shrink-0"
                                    selectClassName="h-[38px] text-xs"
                                    options={riskOptions}
                                    value={stockRiskFilter}
                                    onChange={(e) => setStockRiskFilter(e.target.value)}
                                />
                                <Select
                                    className="w-48 shrink-0"
                                    selectClassName="h-[38px] text-xs"
                                    options={[
                                        { value: 'all', label: 'All Order Status' },
                                        { value: 'needed', label: 'Reorder Needed' },
                                        { value: 'none', label: 'No Reorder' },
                                    ]}
                                    value={stockReorderFilter}
                                    onChange={(e) => setStockReorderFilter(e.target.value)}
                                />
                                {hasStockFilters && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setStockSearch('');
                                            setStockRiskFilter('all');
                                            setStockReorderFilter('all');
                                        }}
                                        className="h-[38px] px-3 shrink-0 text-xs font-medium text-gray-600 hover:text-gray-900 border border-gray-300 rounded-lg hover:bg-gray-50 transition"
                                    >
                                        Reset
                                    </button>
                                )}
                            </div>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-gray-50 border-b text-xs uppercase text-gray-500">
                                    <tr>
                                        <th className="px-5 py-3 text-left">Product</th>
                                        <th className="px-5 py-3 text-right">Available</th>
                                        <th className="px-5 py-3 text-right">30d Sold</th>
                                        <th className="px-5 py-3 text-right">Velocity / Day</th>
                                        <th className="px-5 py-3 text-center">Est. Days Left</th>
                                        <th className="px-5 py-3 text-right">Recommended Order</th>
                                        <th className="px-5 py-3 text-center">Risk</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {filteredStockouts.length === 0 ? (
                                        <tr>
                                            <td colSpan={7} className="px-5 py-10 text-center text-gray-500">
                                                {hasStockFilters ? 'No products match the selected filters.' : 'Not enough sales velocity data yet.'}
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredStockouts.map((item) => (
                                            <tr key={item.productId} className="hover:bg-gray-50/70">
                                                <td className="px-5 py-3">
                                                    <p className="font-semibold text-gray-900">{item.name}</p>
                                                    <p className="text-xs text-gray-400 tabular-nums">{item.productCode}</p>
                                                </td>
                                                <td className="px-5 py-3 text-right font-bold tabular-nums">{item.available}</td>
                                                <td className="px-5 py-3 text-right text-gray-600 tabular-nums">{item.soldLast30Days}</td>
                                                <td className="px-5 py-3 text-right text-gray-600 tabular-nums">{item.dailyVelocity}</td>
                                                <td className="px-5 py-3 text-center font-semibold tabular-nums">
                                                    {item.daysUntilStockout !== null ? `${item.daysUntilStockout}d (${item.predictedStockoutDate})` : '—'}
                                                </td>
                                                <td className="px-5 py-3 text-right font-bold text-indigo-700 tabular-nums">
                                                    {item.recommendedReorderQty > 0 ? `${item.recommendedReorderQty} units` : '—'}
                                                </td>
                                                <td className="px-5 py-3 text-center">
                                                    <Badge
                                                        variant={
                                                            item.risk === 'critical'
                                                                ? 'danger'
                                                                : item.risk === 'warning'
                                                                ? 'warning'
                                                                : 'success'
                                                        }
                                                    >
                                                        {item.risk}
                                                    </Badge>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </Card>

                    {/* Trending Products & Credit Risks */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <Card className="p-6">
                            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 mb-3">
                                <TrendingUp size={16} className="text-emerald-600" />
                                {isHistorical
                                    ? `Top Products — ${ai.selectedMonthLabel}`
                                    : 'Demand Momentum (Last 15d vs Prior 15d)'}
                            </h3>
                            <div className="flex items-center gap-2 mb-3">
                                <div className="relative flex-1 min-w-0">
                                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                    <input
                                        type="text"
                                        placeholder="Search product..."
                                        value={trendSearch}
                                        onChange={(e) => setTrendSearch(e.target.value)}
                                        className="w-full h-[36px] pl-8 pr-3 border border-gray-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                                    />
                                </div>
                                <Select
                                    className="w-36 shrink-0"
                                    selectClassName="h-[36px] text-xs"
                                    options={[
                                        { value: 'all', label: 'All Trends' },
                                        { value: 'up', label: 'Growing' },
                                        { value: 'down', label: 'Declining' },
                                    ]}
                                    value={trendFilter}
                                    onChange={(e) => setTrendFilter(e.target.value)}
                                />
                                {(trendSearch.trim() !== '' || trendFilter !== 'all') && (
                                    <button
                                        type="button"
                                        onClick={() => { setTrendSearch(''); setTrendFilter('all'); }}
                                        className="h-[36px] px-2.5 shrink-0 text-xs font-medium text-gray-600 hover:text-gray-900 border border-gray-300 rounded-lg hover:bg-gray-50 transition"
                                    >
                                        Clear
                                    </button>
                                )}
                            </div>
                            <div className="divide-y text-sm">
                                {filteredTrending.length === 0 ? (
                                    <p className="text-gray-500 py-8 text-center text-xs">
                                        {trendSearch.trim() || trendFilter !== 'all'
                                            ? 'No products match the selected filter.'
                                            : 'No product sales recorded for this period.'}
                                    </p>
                                ) : (
                                    filteredTrending.slice(0, 6).map((p) => (
                                        <div key={p.productId} className="py-2.5 flex items-center justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="font-semibold text-gray-900 truncate">{p.name}</p>
                                                <p className="text-xs text-gray-500 tabular-nums">
                                                    Qty: {p.recent15Qty} • Rev: {fmt(p.revenue30)}
                                                </p>
                                            </div>
                                            <span
                                                className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full whitespace-nowrap tabular-nums ${
                                                    p.trendPct >= 0
                                                        ? 'bg-emerald-50 text-emerald-700'
                                                        : 'bg-red-50 text-red-700'
                                                }`}
                                            >
                                                {p.trendPct >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                                                {p.trendPct >= 0 ? '+' : ''}
                                                {p.trendPct}%
                                            </span>
                                        </div>
                                    ))
                                )}
                            </div>
                        </Card>

                        <Card className="p-6">
                            <h3 className="text-sm font-bold text-gray-900 flex items-center gap-2 mb-3">
                                <CreditCard size={16} className="text-indigo-600" />
                                Top Credit Risk Accounts (Live)
                            </h3>
                            <div className="flex items-center gap-2 mb-3">
                                <div className="relative flex-1 min-w-0">
                                    <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                    <input
                                        type="text"
                                        placeholder="Search customer..."
                                        value={creditSearch}
                                        onChange={(e) => setCreditSearch(e.target.value)}
                                        className="w-full h-[36px] pl-8 pr-3 border border-gray-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                                    />
                                </div>
                                <Select
                                    className="w-36 shrink-0"
                                    selectClassName="h-[36px] text-xs"
                                    options={[
                                        { value: 'all', label: 'All Statuses' },
                                        { value: 'overdue', label: 'Overdue' },
                                        { value: 'current', label: 'Current' },
                                    ]}
                                    value={creditFilter}
                                    onChange={(e) => setCreditFilter(e.target.value)}
                                />
                                {(creditSearch.trim() !== '' || creditFilter !== 'all') && (
                                    <button
                                        type="button"
                                        onClick={() => { setCreditSearch(''); setCreditFilter('all'); }}
                                        className="h-[36px] px-2.5 shrink-0 text-xs font-medium text-gray-600 hover:text-gray-900 border border-gray-300 rounded-lg hover:bg-gray-50 transition"
                                    >
                                        Clear
                                    </button>
                                )}
                            </div>
                            <div className="divide-y text-sm">
                                {filteredCredits.length === 0 ? (
                                    <p className="text-gray-500 py-8 text-center text-xs">
                                        {creditSearch.trim() || creditFilter !== 'all'
                                            ? 'No accounts match the selected filter.'
                                            : 'No outstanding customer credit balances.'}
                                    </p>
                                ) : (
                                    filteredCredits.slice(0, 6).map((c) => (
                                        <div key={c._id} className="py-2.5 flex items-center justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="font-semibold text-gray-900 truncate">{c.displayName}</p>
                                                <p className="text-xs text-gray-500 tabular-nums">
                                                    {c.primaryContact?.phone || c.customerCode}
                                                </p>
                                            </div>
                                            <div className="text-right whitespace-nowrap">
                                                <p className="font-bold text-gray-900 tabular-nums">{fmt(c.creditStatus?.currentBalance)}</p>
                                                {c.creditStatus?.overdueAmount > 0 && (
                                                    <p className="text-xs text-red-600 font-semibold tabular-nums">
                                                        Overdue: {fmt(c.creditStatus.overdueAmount)}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </Card>
                    </div>
                </>
            )}
        </div>
    );
}
