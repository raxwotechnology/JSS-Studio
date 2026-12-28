import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
    X, RefreshCw, Clock, User, ArrowDownRight, ArrowUpRight, ShieldAlert,
} from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import Select from '../components/ui/Select';
import { posSessionsApi } from '../features/posSessions/posSessionsApi';
import { usersApi } from '../features/users/usersApi';

export default function PosSessionsPage() {
    const navigate = useNavigate();

    const [filters, setFilters] = useState({
        userId: '',
        startDate: '',
        endDate: '',
        page: 1,
        limit: 15,
    });

    const { data: usersRes } = useQuery({
        queryKey: ['users', { isActive: true, limit: 100 }],
        queryFn: () => usersApi.list({ isActive: true, limit: 100 }),
    });

    const { data: sessionsRes, isLoading, refetch, isFetching } = useQuery({
        queryKey: ['pos-sessions', filters],
        queryFn: () => posSessionsApi.list({
            ...filters,
            userId: filters.userId || undefined,
            startDate: filters.startDate || undefined,
            endDate: filters.endDate || undefined,
        }),
    });

    const sessions = sessionsRes?.data || [];
    const total = sessionsRes?.total || 0;
    const totalPages = sessionsRes?.totalPages || 1;
    const users = usersRes?.data || [];

    const cashierOptions = users.map((u) => ({
        value: u._id,
        label: `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email,
    }));

    const fmt = (n) =>
        new Intl.NumberFormat('en-LK', {
            style: 'currency',
            currency: 'LKR',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(n || 0);

    const fmtDate = (d) =>
        d
            ? new Date(d).toLocaleString('en-LK', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
              })
            : '—';

    const clearFilters = () => {
        setFilters({ userId: '', startDate: '', endDate: '', page: 1, limit: 15 });
    };

    const hasFilters = filters.userId || filters.startDate || filters.endDate;

    const activeCount = sessions.filter((s) => s.status === 'open').length;
    const totalCashSales = sessions.reduce((acc, s) => acc + (s.cashSales || 0), 0);
    const totalCashExpenses = sessions.reduce((acc, s) => acc + (s.cashExpenses || 0), 0);
    const totalDiscrepancies = sessions.reduce((acc, s) => {
        if (s.status === 'open') return acc;
        const expected = (s.openingBalance || 0) + (s.cashSales || 0) - (s.cashExpenses || 0);
        return acc + ((s.actualClosingBalance || 0) - expected);
    }, 0);

    return (
        <div className="space-y-4">
            <PageHeader
                title="POS Sessions"
                description="Monitor active and closed cashier register sessions, cash flows, and balance discrepancies."
                actions={
                    <>
                        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching} className="whitespace-nowrap">
                            <RefreshCw size={14} className={`mr-1.5 ${isFetching ? 'animate-spin' : ''}`} /> Refresh
                        </Button>
                        <Button variant="primary" size="sm" onClick={() => navigate('/pos')} className="whitespace-nowrap">
                            Open POS Terminal
                        </Button>
                    </>
                }
            />

            {/* Overview KPI row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 flex items-center gap-3 min-w-0">
                    <div className="bg-indigo-100/80 text-indigo-700 p-2 rounded-lg shrink-0">
                        <Clock size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate">Active Registers</p>
                        <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">{activeCount}</p>
                        <p className="text-xs opacity-75 truncate">Currently open</p>
                    </div>
                </div>

                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 flex items-center gap-3 min-w-0">
                    <div className="bg-green-100/80 text-green-700 p-2 rounded-lg shrink-0">
                        <ArrowUpRight size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate">Total Cash Sales</p>
                        <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate" title={fmt(totalCashSales)}>
                            {fmt(totalCashSales)}
                        </p>
                        <p className="text-xs opacity-75 truncate">Shown sessions</p>
                    </div>
                </div>

                <div className="border rounded-lg p-3.5 bg-red-50 text-red-700 border-red-200 flex items-center gap-3 min-w-0">
                    <div className="bg-red-100/80 text-red-700 p-2 rounded-lg shrink-0">
                        <ArrowDownRight size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate">Total Cash Expenses</p>
                        <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate" title={fmt(totalCashExpenses)}>
                            {fmt(totalCashExpenses)}
                        </p>
                        <p className="text-xs opacity-75 truncate">Shown sessions</p>
                    </div>
                </div>

                <div className="border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 flex items-center gap-3 min-w-0">
                    <div className="bg-yellow-100/80 text-yellow-700 p-2 rounded-lg shrink-0">
                        <ShieldAlert size={18} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium truncate">Total Discrepancies</p>
                        <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate" title={fmt(totalDiscrepancies)}>
                            {fmt(totalDiscrepancies)}
                        </p>
                        <p className="text-xs opacity-75 truncate">Variance total</p>
                    </div>
                </div>
            </div>

            {/* Filters Bar — pixel-aligned equal heights */}
            <Card className="p-4">
                <div className="flex flex-col md:flex-row md:items-end gap-3">
                    <div className="flex-1 min-w-[200px]">
                        <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1.5">
                            Cashier
                        </label>
                        <Select
                            placeholder="All Cashiers"
                            selectClassName="h-[40px] text-sm py-1.5"
                            options={cashierOptions}
                            value={filters.userId}
                            onChange={(e) => setFilters((f) => ({ ...f, userId: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="flex-1 min-w-[160px]">
                        <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1.5">
                            Start Date
                        </label>
                        <input
                            type="date"
                            value={filters.startDate}
                            onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value, page: 1 }))}
                            className="w-full h-[40px] px-3 text-sm font-medium text-gray-800 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 transition"
                        />
                    </div>
                    <div className="flex-1 min-w-[160px]">
                        <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 mb-1.5">
                            End Date
                        </label>
                        <input
                            type="date"
                            value={filters.endDate}
                            onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value, page: 1 }))}
                            className="w-full h-[40px] px-3 text-sm font-medium text-gray-800 border border-gray-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 transition"
                        />
                    </div>
                    {hasFilters && (
                        <Button
                            variant="outline"
                            onClick={clearFilters}
                            className="h-[40px] px-4 text-sm text-gray-700 border-gray-300 hover:bg-gray-50 shrink-0 whitespace-nowrap"
                        >
                            <X size={14} className="mr-1" /> Clear
                        </Button>
                    )}
                </div>
            </Card>

            {/* Register Sessions Table — clean, compact, zero header wrapping */}
            <Card className="overflow-hidden">
                {isLoading ? (
                    <div className="flex justify-center items-center py-20">
                        <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-indigo-600" />
                    </div>
                ) : sessions.length === 0 ? (
                    <EmptyState
                        title="No POS Sessions Found"
                        description="There are no register histories matching your selected filters."
                        icon={Clock}
                    />
                ) : (
                    <>
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-gray-50 border-b border-gray-200 text-xs font-bold uppercase tracking-wider text-gray-600">
                                    <tr>
                                        <th className="px-4 py-3 text-left whitespace-nowrap">Cashier</th>
                                        <th className="px-3 py-3 text-left whitespace-nowrap">Status</th>
                                        <th className="px-3 py-3 text-left whitespace-nowrap">Session Time</th>
                                        <th className="px-3 py-3 text-right whitespace-nowrap">Opening Bal</th>
                                        <th className="px-3 py-3 text-right whitespace-nowrap">Cash Sales</th>
                                        <th className="px-3 py-3 text-right whitespace-nowrap">Cash Exp</th>
                                        <th className="px-3 py-3 text-right whitespace-nowrap">Expected Bal</th>
                                        <th className="px-3 py-3 text-right whitespace-nowrap">Actual Bal</th>
                                        <th className="px-4 py-3 text-center whitespace-nowrap">Discrepancy</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {sessions.map((row) => {
                                        const name = row.userId
                                            ? `${row.userId.firstName || ''} ${row.userId.lastName || ''}`.trim() || row.userId.email
                                            : 'Unknown User';
                                        const expected = (row.openingBalance || 0) + (row.cashSales || 0) - (row.cashExpenses || 0);
                                        const difference = (row.actualClosingBalance || 0) - expected;

                                        return (
                                            <tr key={row._id} className="hover:bg-gray-50/80 transition-colors">
                                                <td className="px-4 py-3.5 whitespace-nowrap">
                                                    <div className="flex items-center gap-2.5">
                                                        <div className="bg-indigo-50 text-indigo-700 p-2 rounded-full shrink-0">
                                                            <User size={15} />
                                                        </div>
                                                        <div>
                                                            <p className="text-sm font-semibold text-gray-900 leading-tight">{name}</p>
                                                            {row.notes && (
                                                                <p className="text-xs text-gray-500 max-w-[160px] truncate mt-0.5" title={row.notes}>
                                                                    {row.notes}
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3.5 whitespace-nowrap">
                                                    <Badge variant={row.status === 'open' ? 'success' : 'default'} className="capitalize">
                                                        {row.status}
                                                    </Badge>
                                                </td>
                                                <td className="px-3 py-3.5 whitespace-nowrap text-[13px] leading-relaxed">
                                                    <div className="flex items-center gap-1.5 text-gray-800">
                                                        <Clock size={12} className="text-gray-400 shrink-0" />
                                                        <span>{fmtDate(row.openedAt)}</span>
                                                    </div>
                                                    <div className="flex items-center gap-1.5 mt-0.5">
                                                        <span className="w-[12px] text-center text-gray-400 text-[11px]">→</span>
                                                        {row.closedAt ? (
                                                            <span className="text-gray-600">{fmtDate(row.closedAt)}</span>
                                                        ) : (
                                                            <span className="text-emerald-700 font-semibold">Active Session</span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="px-3 py-3.5 text-right text-sm font-medium text-gray-800 whitespace-nowrap tabular-nums">
                                                    {fmt(row.openingBalance)}
                                                </td>
                                                <td className="px-3 py-3.5 text-right text-sm text-emerald-700 font-semibold whitespace-nowrap tabular-nums">
                                                    +{fmt(row.cashSales)}
                                                </td>
                                                <td className="px-3 py-3.5 text-right text-sm text-rose-600 font-semibold whitespace-nowrap tabular-nums">
                                                    -{fmt(row.cashExpenses)}
                                                </td>
                                                <td className="px-3 py-3.5 text-right text-sm font-bold text-gray-900 whitespace-nowrap tabular-nums">
                                                    {fmt(expected)}
                                                </td>
                                                <td className="px-3 py-3.5 text-right whitespace-nowrap">
                                                    {row.status === 'closed' ? (
                                                        <span className="text-sm font-bold text-gray-900 tabular-nums">
                                                            {fmt(row.actualClosingBalance)}
                                                        </span>
                                                    ) : (
                                                        <span className="text-sm text-gray-500 italic">Open Register</span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3.5 text-center whitespace-nowrap">
                                                    {row.status === 'open' ? (
                                                        <span className="text-sm text-gray-400">—</span>
                                                    ) : difference === 0 ? (
                                                        <span className="text-xs text-emerald-700 font-bold bg-emerald-50 px-2.5 py-1 rounded-full">
                                                            Balanced
                                                        </span>
                                                    ) : (
                                                        <span
                                                            className={`text-xs font-bold px-2.5 py-1 rounded-full tabular-nums ${
                                                                difference > 0 ? 'text-amber-700 bg-amber-50' : 'text-rose-700 bg-rose-50'
                                                            }`}
                                                        >
                                                            {difference > 0 ? '+' : ''}
                                                            {fmt(difference)}
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        {totalPages > 1 && (
                            <div className="border-t bg-gray-50">
                                <Pagination
                                    page={filters.page}
                                    totalPages={totalPages}
                                    total={total}
                                    onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
                                />
                            </div>
                        )}
                    </>
                )}
            </Card>
        </div>
    );
}
