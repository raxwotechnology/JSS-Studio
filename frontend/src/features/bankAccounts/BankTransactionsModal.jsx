import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
    ArrowDownLeft,
    ArrowUpRight,
    Landmark,
    Receipt,
    X,
} from 'lucide-react';

import Modal from '../../components/ui/Modal';
import Badge from '../../components/ui/Badge';
import Button from '../../components/ui/Button';
import api from '../../api/axios';

const fmt = (n) =>
    new Intl.NumberFormat('en-LK', {
        style: 'currency',
        currency: 'LKR',
        minimumFractionDigits: 2,
    }).format(n || 0);

const fmtDate = (d) =>
    d
        ? new Date(d).toLocaleDateString('en-LK', {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
          })
        : '—';

const statusVariant = {
    confirmed: 'success',
    cleared: 'success',
    paid: 'success',
    completed: 'success',
    pending: 'warning',
    bounced: 'danger',
    cancelled: 'danger',
};

const sourceBadgeVariant = {
    payment_in: 'success',
    transfer_in: 'info',
    payment_out: 'warning',
    expense: 'danger',
    transfer_out: 'default',
};

export default function BankTransactionsModal({ isOpen, onClose, account }) {
    const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'in' | 'out'
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

    useEffect(() => {
        if (isOpen) {
            setTypeFilter('all');
            setStartDate('');
            setEndDate('');
        }
    }, [isOpen, account?._id]);

    const { data, isLoading } = useQuery({
        queryKey: ['bank-account-transactions', account?._id, typeFilter, startDate, endDate],
        queryFn: async () => {
            const params = {};
            if (typeFilter !== 'all') params.type = typeFilter;
            if (startDate) params.startDate = startDate;
            if (endDate) params.endDate = endDate;
            const res = await api.get(`/bank-accounts/${account._id}/transactions`, { params });
            return res.data;
        },
        enabled: isOpen && !!account?._id,
    });

    const payload = data?.data;
    const summary = payload?.summary || {};
    const transactions = payload?.transactions || [];
    const hasDateFilter = Boolean(startDate || endDate);

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={account ? `${account.accountName} — Transactions` : 'Bank Transactions'}
            size="2xl"
        >
            <div className="p-6 space-y-5">
                {/* Account Header Banner */}
                {account && (
                    <div className="rounded-xl bg-[#0F2744] text-white p-4 flex flex-wrap items-center justify-between gap-4 border-b-4 border-[#EA6A12]">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                                <Landmark size={20} className="text-orange-300" />
                            </div>
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="text-base font-bold truncate">{account.accountName}</h3>
                                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-white/15 text-orange-200">
                                        {account.category}
                                    </span>
                                </div>
                                <p className="text-xs text-slate-300 mt-0.5">
                                    {account.bankName}
                                    {account.branchName ? ` • ${account.branchName}` : ''}
                                    {' • '}
                                    <span className="font-mono">{account.accountNumber}</span>
                                </p>
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">
                                Current Balance
                            </p>
                            <p className="text-xl font-black text-white">
                                {fmt(summary.currentBalance ?? account.currentBalance)}
                            </p>
                        </div>
                    </div>
                )}

                {/* KPI Summary Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                        <p className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                            <ArrowDownLeft size={14} /> Total Money In
                        </p>
                        <p className="text-lg font-extrabold text-emerald-800 mt-0.5">
                            {fmt(summary.totalIn)}
                        </p>
                    </div>
                    <div className="rounded-xl border border-red-200 bg-red-50/60 p-3.5">
                        <p className="text-xs font-medium text-red-700 flex items-center gap-1">
                            <ArrowUpRight size={14} /> Total Money Out
                        </p>
                        <p className="text-lg font-extrabold text-red-800 mt-0.5">
                            {fmt(summary.totalOut)}
                        </p>
                    </div>
                    <div className="rounded-xl border border-gray-200 bg-gray-50 p-3.5">
                        <p className="text-xs font-medium text-gray-600">Net Flow</p>
                        <p
                            className={`text-lg font-extrabold mt-0.5 ${
                                (summary.netFlow || 0) >= 0 ? 'text-[#0F2744]' : 'text-red-700'
                            }`}
                        >
                            {(summary.netFlow || 0) >= 0 ? '+' : ''}
                            {fmt(summary.netFlow)}
                        </p>
                    </div>
                </div>

                {/* Filter Bar */}
                <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
                    <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5">
                        {[
                            { id: 'all', label: 'All' },
                            { id: 'in', label: 'Money In' },
                            { id: 'out', label: 'Money Out' },
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setTypeFilter(tab.id)}
                                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-primary-200 ${
                                    typeFilter === tab.id
                                        ? 'bg-[#0F2744] text-white shadow-sm'
                                        : 'text-gray-600 hover:bg-gray-200/70'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <div className="flex flex-wrap items-end gap-2">
                        <div>
                            <label className="block text-[11px] font-medium text-gray-500 mb-0.5">From</label>
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary-200"
                            />
                        </div>
                        <div>
                            <label className="block text-[11px] font-medium text-gray-500 mb-0.5">To</label>
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary-200"
                            />
                        </div>
                        {hasDateFilter && (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                    setStartDate('');
                                    setEndDate('');
                                }}
                            >
                                <X size={13} className="mr-1" /> Clear
                            </Button>
                        )}
                    </div>
                </div>

                {/* Transactions Table */}
                {isLoading ? (
                    <div className="py-14 text-center text-sm text-gray-500 border border-gray-200 rounded-xl">
                        Loading transactions...
                    </div>
                ) : transactions.length === 0 ? (
                    <div className="py-14 text-center border border-dashed border-gray-200 rounded-xl bg-gray-50/50">
                        <Receipt size={34} className="mx-auto mb-2 text-gray-300" />
                        <p className="text-sm font-semibold text-gray-700">No transactions yet</p>
                        <p className="text-xs text-gray-400 mt-1">
                            Payments, expenses, and fund transfers linked to this bank account will appear here.
                        </p>
                    </div>
                ) : (
                    <div className="border border-gray-200 rounded-xl overflow-x-auto max-h-[380px]">
                        <table className="min-w-[780px] w-full divide-y divide-gray-200 text-sm">
                            <thead className="bg-gray-50 text-xs font-semibold text-gray-600 uppercase sticky top-0 z-10">
                                <tr>
                                    <th className="px-4 py-2.5 text-left">Date</th>
                                    <th className="px-4 py-2.5 text-left">Ref #</th>
                                    <th className="px-4 py-2.5 text-left">Type</th>
                                    <th className="px-4 py-2.5 text-left">Party / Details</th>
                                    <th className="px-4 py-2.5 text-left">Method</th>
                                    <th className="px-4 py-2.5 text-center">Status</th>
                                    <th className="px-4 py-2.5 text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 bg-white">
                                {transactions.map((t) => {
                                    const isIn = t.direction === 'in';
                                    return (
                                        <tr key={t._id} className="hover:bg-gray-50">
                                            <td className="px-4 py-2.5 text-xs text-gray-600 whitespace-nowrap">
                                                {fmtDate(t.date)}
                                            </td>
                                            <td className="px-4 py-2.5 font-mono text-xs font-medium text-gray-900 whitespace-nowrap">
                                                {t.reference}
                                            </td>
                                            <td className="px-4 py-2.5 whitespace-nowrap">
                                                <Badge variant={sourceBadgeVariant[t.category] || 'default'} size="sm">
                                                    {t.source}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-2.5 text-xs max-w-[240px]">
                                                <p className="font-medium text-gray-900 truncate">{t.party}</p>
                                                {t.details && (
                                                    <p className="text-[11px] text-gray-500 truncate">{t.details}</p>
                                                )}
                                            </td>
                                            <td className="px-4 py-2.5 text-xs capitalize text-gray-600 whitespace-nowrap">
                                                {String(t.method || '').replace('_', ' ')}
                                            </td>
                                            <td className="px-4 py-2.5 text-center whitespace-nowrap">
                                                <Badge variant={statusVariant[t.status] || 'default'} size="sm">
                                                    {t.status}
                                                </Badge>
                                            </td>
                                            <td
                                                className={`px-4 py-2.5 text-right text-xs font-bold whitespace-nowrap ${
                                                    isIn ? 'text-emerald-700' : 'text-red-600'
                                                }`}
                                            >
                                                {isIn ? '+' : '-'}
                                                {fmt(t.amount)}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-gray-200">
                    <span className="text-xs text-gray-500">
                        {transactions.length} transaction{transactions.length === 1 ? '' : 's'} shown
                    </span>
                    <Button variant="primary" onClick={onClose}>
                        Close
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
