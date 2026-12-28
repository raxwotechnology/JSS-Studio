import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Edit, Receipt, Search, X } from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Select from '../components/ui/Select';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import ExpenseFormModal from '../features/expenses/ExpenseFormModal';
import { expensesApi } from '../features/expenses/expensesApi';

export default function ExpensesPage() {
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingExpense, setEditingExpense] = useState(null);
    const [deletingExpense, setDeletingExpense] = useState(null);
    const queryClient = useQueryClient();

    const [filters, setFilters] = useState({
        search: '',
        startDate: '',
        endDate: '',
        category: '',
        paymentMethod: '',
        page: 1,
        limit: 50,
    });

    const isSearching = Boolean(filters.search.trim());
    const { data: expensesData, isLoading } = useQuery({
        queryKey: ['expenses', filters.startDate, filters.endDate, filters.category, filters.paymentMethod, isSearching ? 1 : filters.page, isSearching ? 1000 : filters.limit],
        queryFn: () => expensesApi.list({
            page: isSearching ? 1 : filters.page,
            limit: isSearching ? 1000 : filters.limit,
            startDate: filters.startDate || undefined,
            endDate: filters.endDate ? `${filters.endDate}T23:59:59.999Z` : undefined,
            category: filters.category || undefined,
            paymentMethod: filters.paymentMethod || undefined,
        }),
    });

    const { data: categoriesData } = useQuery({
        queryKey: ['expense-categories'],
        queryFn: expensesApi.getCategories,
        staleTime: 30000,
    });

    const deleteMutation = useMutation({
        mutationFn: expensesApi.delete,
        onSuccess: () => {
            toast.success('Expense deleted');
            queryClient.invalidateQueries(['expenses']);
            queryClient.invalidateQueries(['pos-sessions', 'active']);
            queryClient.invalidateQueries(['bank-accounts']);
            setDeletingExpense(null);
        },
    });

    const rawExpenses = expensesData?.data || [];
    const total = expensesData?.total || 0;
    const allCategories = categoriesData?.data || [];

    const expenses = useMemo(() => {
        const q = filters.search.trim().toLowerCase();
        if (!q) return rawExpenses;
        return rawExpenses.filter((row) =>
            row.expenseNumber?.toLowerCase().includes(q) ||
            row.category?.toLowerCase().includes(q) ||
            row.description?.toLowerCase().includes(q) ||
            row.reference?.toLowerCase().includes(q) ||
            row.chequeNumber?.toLowerCase().includes(q) ||
            row.paymentMethod?.replace(/_/g, ' ').toLowerCase().includes(q) ||
            row.bankAccountId?.accountName?.toLowerCase().includes(q) ||
            row.bankAccountId?.bankName?.toLowerCase().includes(q)
        );
    }, [rawExpenses, filters.search]);

    const formatCurrency = (val) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR' }).format(val);

    const totalAmount = expenses.reduce((s, e) => s + (e.amount || 0), 0);

    const clearFilters = () => {
        setFilters({ search: '', startDate: '', endDate: '', category: '', paymentMethod: '', page: 1, limit: 50 });
    };

    const hasFilters = filters.search || filters.startDate || filters.endDate || filters.category || filters.paymentMethod;

    const columns = [
        { key: 'expenseNumber', label: 'Expense #', render: (row) => <span className="text-xs font-medium text-gray-800 tabular-nums whitespace-nowrap">{row.expenseNumber}</span> },
        { key: 'date', label: 'Date', render: (row) => new Date(row.date).toLocaleDateString('en-LK', { year: 'numeric', month: 'short', day: '2-digit' }) },
        {
            key: 'category', label: 'Category',
            render: (row) => (
                <span
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 cursor-pointer hover:bg-indigo-100 transition"
                    onClick={() => setFilters(f => ({ ...f, category: row.category }))}
                    title="Filter by this category"
                >
                    {row.category}
                </span>
            )
        },
        { key: 'amount', label: 'Amount', render: (row) => <span className="font-bold text-red-600">{formatCurrency(row.amount)}</span> },
        {
            key: 'paymentMethod',
            label: 'Payment',
            render: (row) => (
                <div className="space-y-0.5">
                    <Badge className="uppercase text-[10px]">
                        {row.paymentMethod?.replace('_', ' ')}
                    </Badge>
                    {row.bankAccountId?.accountName && (
                        <p className="text-[11px] text-gray-500">
                            {row.bankAccountId.accountName} ({row.bankAccountId.bankName})
                        </p>
                    )}
                    {row.chequeNumber && (
                        <p className="text-[11px] text-gray-500 tabular-nums">
                            CHQ: {row.chequeNumber}
                        </p>
                    )}
                    {!row.chequeNumber && row.reference && (
                        <p className="text-[11px] text-gray-500 tabular-nums">
                            Ref: {row.reference}
                        </p>
                    )}
                </div>
            ),
        },
        { key: 'description', label: 'Description', render: (row) => <span className="text-sm text-gray-500">{row.description || row.reference || '—'}</span> },
        {
            key: 'actions',
            label: 'Actions',
            width: '100px',
            render: (row) => (
                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        onClick={() => {
                            setEditingExpense(row);
                            setIsFormOpen(true);
                        }}
                        className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition"
                        title="Edit Expense"
                    >
                        <Edit size={16} />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeletingExpense(row)}
                        className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition"
                        title="Delete Expense"
                    >
                        <Trash2 size={16} />
                    </button>
                </div>
            )
        }
    ];

    const exportSummary = [
        { label: 'Showing Expenses', value: expenses.length },
        { label: 'Total Records', value: total },
        { label: 'Total Amount (shown)', value: formatCurrency(totalAmount) },
    ];
    const exportSections = [{
        title: 'Expenses',
        headers: ['Expense #', 'Date', 'Category', 'Amount (LKR)', 'Payment Method', 'Bank / Ref', 'Description'],
        rows: expenses.map((row) => [
            row.expenseNumber || '',
            row.date ? new Date(row.date).toLocaleDateString('en-LK') : '',
            row.category || '',
            Number(row.amount || 0).toFixed(2),
            (row.paymentMethod || '').replace('_', ' '),
            row.bankAccountId?.accountName
                ? `${row.bankAccountId.accountName} (${row.bankAccountId.bankName})`
                : row.chequeNumber
                ? `CHQ: ${row.chequeNumber}`
                : row.reference || '—',
            row.description || '',
        ]),
    }];

    const exportSubtitleParts = [
        filters.startDate || filters.endDate
            ? `${filters.startDate || 'Start'} to ${filters.endDate || 'Now'}`
            : null,
        filters.category ? `Category: ${filters.category}` : null,
        filters.paymentMethod ? `Payment: ${filters.paymentMethod.replace('_', ' ')}` : null,
    ].filter(Boolean);

    return (
        <div>
            <PageHeader
                title="Expenses"
                description="Track operating expenses and cash drawer payouts"
                actions={
                    <>
                        <ReportExportButtons
                            title="Operating Expenses Report"
                            subtitle={exportSubtitleParts.length ? exportSubtitleParts.join(' | ') : 'All Expenses'}
                            filename="expenses-report"
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={expenses.length === 0}
                        />
                        <Button variant="primary" onClick={() => { setEditingExpense(null); setIsFormOpen(true); }}>
                            <Plus size={16} className="mr-1.5" /> Record Expense
                        </Button>
                    </>
                }
            />

            {/* Summary Card */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-4">
                <div className="bg-blue-50 text-blue-700 rounded-lg border border-blue-200 p-3.5 min-w-0">
                    <p className="text-xs font-medium">Showing Expenses</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{expenses.length}</p>
                    <p className="text-xs opacity-75 mt-0.5">Current page</p>
                </div>
                <div className="bg-slate-50 text-slate-700 rounded-lg border border-slate-200 p-3.5 min-w-0">
                    <p className="text-xs font-medium">Total Records</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{total}</p>
                    <p className="text-xs opacity-75 mt-0.5">Matching filter</p>
                </div>
                <div className="bg-red-50 text-red-700 rounded-lg border border-red-200 p-3.5 min-w-0">
                    <p className="text-xs font-medium">Total Amount (shown)</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{formatCurrency(totalAmount)}</p>
                    <p className="text-xs opacity-75 mt-0.5">Expense total</p>
                </div>
            </div>

            <Card>
                {/* Filters */}
                <div className="p-4 border-b border-gray-200 flex flex-wrap lg:flex-nowrap gap-2.5 items-end">
                    <div className="flex-1 min-w-[140px]">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">Search</label>
                        <div className="relative">
                            <Search size={15} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Search..."
                                className="w-full h-[38px] pl-8 pr-2.5 border border-gray-300 rounded-lg text-[13px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                value={filters.search}
                                onChange={(e) => setFilters(f => ({ ...f, search: e.target.value, page: 1 }))}
                            />
                        </div>
                    </div>
                    <div className="w-[128px] shrink-0">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">From Date</label>
                        <input
                            type="date"
                            className="w-full h-[38px] px-2 border border-gray-300 rounded-lg text-[12px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                            value={filters.startDate}
                            onChange={(e) => setFilters(f => ({ ...f, startDate: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-[128px] shrink-0">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">To Date</label>
                        <input
                            type="date"
                            className="w-full h-[38px] px-2 border border-gray-300 rounded-lg text-[12px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                            value={filters.endDate}
                            onChange={(e) => setFilters(f => ({ ...f, endDate: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-[144px] shrink-0">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">Category</label>
                        <Select
                            placeholder="All Categories"
                            selectClassName="text-[12px] py-1.5 h-[38px]"
                            options={allCategories.map((cat) => ({ value: cat, label: cat }))}
                            value={filters.category}
                            onChange={(e) => setFilters(f => ({ ...f, category: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-[130px] shrink-0">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">Payment</label>
                        <Select
                            placeholder="All Methods"
                            selectClassName="text-[12px] py-1.5 h-[38px]"
                            options={[
                                { value: 'cash', label: 'Cash' },
                                { value: 'card', label: 'Card' },
                                { value: 'bank_transfer', label: 'Bank Transfer' },
                                { value: 'cheque', label: 'Cheque' },
                            ]}
                            value={filters.paymentMethod}
                            onChange={(e) => setFilters(f => ({ ...f, paymentMethod: e.target.value, page: 1 }))}
                        />
                    </div>
                    {hasFilters && (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={clearFilters}
                            title="Clear Filters"
                            className="h-[38px] px-2.5 shrink-0 text-red-600 border-red-200 hover:bg-red-50"
                        >
                            <X size={14} />
                        </Button>
                    )}
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setFilters(f => ({
                            ...f,
                            startDate: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0],
                            endDate: new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().split('T')[0],
                        }))}
                        className="h-[38px] px-2.5 text-xs whitespace-nowrap shrink-0"
                    >
                        This Month
                    </Button>
                </div>

                {isLoading ? (
                    <div className="py-12 text-center text-gray-500">Loading expenses...</div>
                ) : expenses.length === 0 ? (
                    <EmptyState
                        icon={Receipt}
                        title="No expenses found"
                        description={hasFilters ? 'Try adjusting your filters' : 'Record your first operating expense or cash payout.'}
                        action={!hasFilters && <Button variant="primary" onClick={() => setIsFormOpen(true)}><Plus size={16} className="mr-1.5" /> Record Expense</Button>}
                    />
                ) : (
                    <Table columns={columns} data={expenses} />
                )}
            </Card>

            <ExpenseFormModal
                isOpen={isFormOpen}
                onClose={() => {
                    setIsFormOpen(false);
                    setEditingExpense(null);
                }}
                expense={editingExpense}
            />

            <ConfirmDialog
                isOpen={!!deletingExpense}
                onClose={() => setDeletingExpense(null)}
                onConfirm={() => deleteMutation.mutate(deletingExpense._id)}
                title="Delete Expense"
                message="Are you sure you want to delete this expense? If it was a cash expense, it will be refunded to the active cash register."
                confirmText="Delete"
                variant="danger"
                loading={deleteMutation.isPending}
            />
        </div>
    );
}
