import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
    X, RefreshCw, Clock, User, ArrowDownRight, ArrowUpRight, ShieldAlert,
} from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import Select from '../components/ui/Select';
import Input from '../components/ui/Input';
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
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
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

    const columns = [
        {
            key: 'cashier',
            label: 'Cashier',
            render: (row) => {
                const name = row.userId
                    ? `${row.userId.firstName || ''} ${row.userId.lastName || ''}`.trim() || row.userId.email
                    : 'Unknown User';
                return (
                    <div className="flex items-center gap-2 whitespace-nowrap">
                        <div className="bg-indigo-50 text-indigo-700 p-1.5 rounded-full shrink-0">
                            <User size={14} />
                        </div>
                        <span className="font-semibold text-gray-900">{name}</span>
                    </div>
                );
            },
        },
        {
            key: 'status',
            label: 'Status',
            render: (row) => (
                <Badge variant={row.status === 'open' ? 'success' : 'default'} className="capitalize whitespace-nowrap">
                    {row.status}
                </Badge>
            ),
        },
        {
            key: 'openedAt',
            label: 'Opened At',
            render: (row) => (
                <span className="inline-flex items-center gap-1.5 text-xs text-gray-700 whitespace-nowrap">
                    <Clock size={12} className="text-gray-400 shrink-0" />
                    {fmtDate(row.openedAt)}
                </span>
            ),
        },
        {
            key: 'closedAt',
            label: 'Closed At',
            render: (row) =>
                row.closedAt ? (
                    <span className="inline-flex items-center gap-1.5 text-xs text-gray-700 whitespace-nowrap">
                        <Clock size={12} className="text-gray-400 shrink-0" />
                        {fmtDate(row.closedAt)}
                    </span>
                ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-medium whitespace-nowrap">
                        <Clock size={12} className="shrink-0" />
                        Active Session
                    </span>
                ),
        },
        {
            key: 'openingBalance',
            label: 'Opening Bal',
            render: (row) => <span className="font-mono text-xs text-gray-800 whitespace-nowrap">{fmt(row.openingBalance)}</span>,
        },
        {
            key: 'cashSales',
            label: 'Cash Sales',
            render: (row) => (
                <span className="font-mono text-xs text-emerald-700 font-semibold whitespace-nowrap">
                    +{fmt(row.cashSales)}
                </span>
            ),
        },
        {
            key: 'cashExpenses',
            label: 'Cash Exp',
            render: (row) => (
                <span className="font-mono text-xs text-rose-600 font-semibold whitespace-nowrap">
                    -{fmt(row.cashExpenses)}
                </span>
            ),
        },
        {
            key: 'expectedClosing',
            label: 'Expected Bal',
            render: (row) => {
                const expected = (row.openingBalance || 0) + (row.cashSales || 0) - (row.cashExpenses || 0);
                return (
                    <span className="font-mono text-xs font-bold text-gray-900 whitespace-nowrap">
                        {fmt(expected)}
                    </span>
                );
            },
        },
        {
            key: 'actualClosing',
            label: 'Actual Bal',
            render: (row) =>
                row.status === 'closed' ? (
                    <span className="font-mono text-xs font-bold text-gray-900 whitespace-nowrap">
                        {fmt(row.actualClosingBalance)}
                    </span>
                ) : (
                    <span className="text-xs text-gray-500 italic whitespace-nowrap">Open Register</span>
                ),
        },
        {
            key: 'difference',
            label: 'Discrepancy',
            render: (row) => {
                if (row.status === 'open') return <span className="text-xs text-gray-400">—</span>;
                const expected = (row.openingBalance || 0) + (row.cashSales || 0) - (row.cashExpenses || 0);
                const difference = (row.actualClosingBalance || 0) - expected;

                if (difference === 0) {
                    return (
                        <span className="text-xs text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-full whitespace-nowrap">
                            Balanced
                        </span>
                    );
                }
                const isOver = difference > 0;
                return (
                    <span
                        className={`text-xs font-bold font-mono px-2 py-0.5 rounded-full whitespace-nowrap ${
                            isOver ? 'text-amber-700 bg-amber-50' : 'text-rose-700 bg-rose-50'
                        }`}
                    >
                        {isOver ? '+' : ''}
                        {fmt(difference)}
                    </span>
                );
            },
        },
        {
            key: 'notes',
            label: 'Notes',
            render: (row) => (
                <span className="text-xs text-gray-600 max-w-[180px] truncate block" title={row.notes}>
                    {row.notes || '—'}
                </span>
            ),
        },
    ];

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
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <Card className="p-4 flex items-center gap-3.5 min-w-0">
                    <div className="bg-indigo-50 text-indigo-600 p-2.5 rounded-xl shrink-0">
                        <Clock size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider truncate">
                            Active Registers
                        </p>
                        <p className="text-xl font-extrabold text-gray-900 mt-0.5 tabular-nums truncate">
                            {activeCount}
                        </p>
                    </div>
                </Card>

                <Card className="p-4 flex items-center gap-3.5 min-w-0">
                    <div className="bg-emerald-50 text-emerald-600 p-2.5 rounded-xl shrink-0">
                        <ArrowUpRight size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider truncate">
                            Total Cash Sales
                        </p>
                        <p className="text-lg xl:text-xl font-extrabold text-emerald-600 mt-0.5 tabular-nums truncate" title={fmt(totalCashSales)}>
                            {fmt(totalCashSales)}
                        </p>
                    </div>
                </Card>

                <Card className="p-4 flex items-center gap-3.5 min-w-0">
                    <div className="bg-rose-50 text-rose-600 p-2.5 rounded-xl shrink-0">
                        <ArrowDownRight size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider truncate">
                            Total Cash Expenses
                        </p>
                        <p className="text-lg xl:text-xl font-extrabold text-rose-600 mt-0.5 tabular-nums truncate" title={fmt(totalCashExpenses)}>
                            {fmt(totalCashExpenses)}
                        </p>
                    </div>
                </Card>

                <Card className="p-4 flex items-center gap-3.5 min-w-0">
                    <div className="bg-amber-50 text-amber-600 p-2.5 rounded-xl shrink-0">
                        <ShieldAlert size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider truncate">
                            Total Discrepancies
                        </p>
                        <p className="text-lg xl:text-xl font-extrabold text-amber-700 mt-0.5 tabular-nums truncate" title={fmt(totalDiscrepancies)}>
                            {fmt(totalDiscrepancies)}
                        </p>
                    </div>
                </Card>
            </div>

            {/* Filters Bar */}
            <Card className="p-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-4">
                        <Select
                            label="Cashier"
                            placeholder="All Cashiers"
                            options={cashierOptions}
                            value={filters.userId}
                            onChange={(e) => setFilters((f) => ({ ...f, userId: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="md:col-span-3">
                        <Input
                            label="Start Date"
                            type="date"
                            value={filters.startDate}
                            onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="md:col-span-3">
                        <Input
                            label="End Date"
                            type="date"
                            value={filters.endDate}
                            onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="md:col-span-2 flex items-center justify-end gap-2">
                        {hasFilters && (
                            <Button
                                variant="outline"
                                onClick={clearFilters}
                                className="h-[42px] w-full text-gray-700 border-gray-300 hover:bg-gray-50"
                            >
                                <X size={14} className="mr-1" /> Clear
                            </Button>
                        )}
                    </div>
                </div>
            </Card>

            {/* Register Sessions Table */}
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
                            <Table columns={columns} data={sessions} />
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
