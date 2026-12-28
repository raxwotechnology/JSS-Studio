import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DollarSign, Search, X, Calendar, FileText, Plus, Eye, CheckCircle2, Clock } from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Textarea from '../components/ui/Textarea';
import Table from '../components/ui/Table';
import Pagination from '../components/ui/Pagination';
import EmptyState from '../components/ui/EmptyState';
import { useCreditSales, useCreditNotes, useRecordCreditSalePayment } from '../features/returns/useReturns';
import { customersApi } from '../features/customers/customersApi';
import api from '../api/axios';

const cnStatusVariant = {
    issued: 'info',
    partially_applied: 'warning',
    fully_applied: 'success',
    cancelled: 'default',
};

export default function CreditNotesPage() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();

    const [activeTab, setActiveTab] = useState('credit_sales');
    const [salesFilters, setSalesFilters] = useState({
        paymentStatus: '',
        search: '',
        startDate: '',
        endDate: '',
        page: 1,
        limit: 15,
    });
    const [notesFilters, setNotesFilters] = useState({
        status: '',
        page: 1,
        limit: 15,
    });

    const { data: creditSalesData, isLoading: isLoadingSales } = useCreditSales(salesFilters);
    const { data: allSalesSummaryData } = useCreditSales({ limit: 1000, page: 1 });
    const { data: creditNotesData, isLoading: isLoadingNotes } = useCreditNotes(notesFilters);
    const { data: allNotesSummaryData } = useCreditNotes({ limit: 1000, page: 1 });
    const recordPaymentMutation = useRecordCreditSalePayment();

    const sales = creditSalesData?.data || [];
    const notes = creditNotesData?.data || [];
    const allSales = allSalesSummaryData?.data || [];
    const allNotes = allNotesSummaryData?.data || [];

    const salesSummary = {
        totalAmount: allSales.reduce((s, r) => s + (r.grandTotal || 0), 0),
        totalCount: allSales.length,
        paidAmount: allSales.reduce((s, r) => s + (r.amountPaid || 0), 0),
        paidCount: allSales.filter((r) => r.paymentStatus === 'paid').length,
        balanceAmount: allSales.reduce((s, r) => s + (r.balanceDue || 0), 0),
        pendingCount: allSales.filter((r) => ['unpaid', 'partially_paid', 'overdue'].includes(r.paymentStatus)).length,
    };

    const notesSummary = {
        totalAmount: allNotes.reduce((s, r) => s + (r.amount || 0), 0),
        totalCount: allNotes.length,
        appliedAmount: allNotes.reduce((s, r) => s + ((r.amount || 0) - (r.remainingAmount || 0)), 0),
        appliedCount: allNotes.filter((r) => r.status === 'fully_applied').length,
        remainingAmount: allNotes.reduce((s, r) => s + (r.remainingAmount || 0), 0),
        activeCount: allNotes.filter((r) => ['issued', 'partially_applied'].includes(r.status)).length,
    };

    // Payment Modal
    const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
    const [selectedInvoice, setSelectedInvoice] = useState(null);
    const [paymentAmount, setPaymentAmount] = useState('');
    const [paymentMethod, setPaymentMethod] = useState('cash');
    const [bankAccountId, setBankAccountId] = useState('');
    const [transactionReference, setTransactionReference] = useState('');

    // New Credit Note Modal
    const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
    const [noteForm, setNoteForm] = useState({
        customerId: '',
        amount: '',
        reason: 'other',
        description: '',
    });

    const { data: bankAccountsData } = useQuery({
        queryKey: ['bank-accounts'],
        queryFn: async () => (await api.get('/bank-accounts')).data,
        enabled: isPaymentModalOpen,
    });
    const bankAccounts = bankAccountsData?.data || [];
    const bankOptions = bankAccounts.map((a) => ({
        value: a._id,
        label: `${a.accountName} (${a.bankName})`,
    }));

    const { data: customersData } = useQuery({
        queryKey: ['customers', 'credit-note-select'],
        queryFn: () => customersApi.list({ limit: 500 }),
        enabled: isNoteModalOpen,
    });
    const customerOptions = (customersData?.data || []).map((c) => ({
        value: c._id,
        label: c.displayName,
    }));

    const createNoteMutation = useMutation({
        mutationFn: async (payload) => (await api.post('/credit-notes', payload)).data,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['creditNotes'] });
            queryClient.invalidateQueries({ queryKey: ['customers'] });
            toast.success('Credit note created');
            setIsNoteModalOpen(false);
            setNoteForm({ customerId: '', amount: '', reason: 'other', description: '' });
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to create credit note'),
    });

    const fmt = (n) =>
        new Intl.NumberFormat('en-LK', {
            style: 'currency',
            currency: 'LKR',
            minimumFractionDigits: 2,
        }).format(n || 0);
    const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-LK') : '—');

    const handleRecordPayment = async () => {
        const numericAmount = Number(paymentAmount);
        if (!numericAmount || numericAmount <= 0) {
            toast.error('Please enter a valid payment amount');
            return;
        }
        if (numericAmount > +(selectedInvoice.balanceDue + 0.01).toFixed(2)) {
            toast.error(`Payment cannot exceed balance due (${fmt(selectedInvoice.balanceDue)})`);
            return;
        }

        try {
            await recordPaymentMutation.mutateAsync({
                invoiceId: selectedInvoice._id,
                data: {
                    amount: numericAmount,
                    paymentMethod,
                    transactionReference: transactionReference || undefined,
                    bankAccountId: bankAccountId || undefined,
                },
            });
            setIsPaymentModalOpen(false);
            setPaymentAmount('');
            setBankAccountId('');
            setTransactionReference('');
            setSelectedInvoice(null);
        } catch (err) {
            console.error(err);
        }
    };

    const handleCreateNote = (e) => {
        e.preventDefault();
        if (!noteForm.customerId) {
            toast.error('Please select a customer');
            return;
        }
        const numericAmount = Number(noteForm.amount);
        if (!numericAmount || numericAmount <= 0) {
            toast.error('Enter a valid amount greater than 0');
            return;
        }
        createNoteMutation.mutate({
            customerId: noteForm.customerId,
            amount: numericAmount,
            reason: noteForm.reason,
            description: noteForm.description || undefined,
        });
    };

    const creditSaleColumns = [
        { key: 'invoiceNumber', label: 'Invoice #', render: (r) => <span className="font-mono text-xs">{r.invoiceNumber}</span> },
        { key: 'invoiceDate', label: 'Date', render: (r) => fmtDate(r.invoiceDate) },
        {
            key: 'customer',
            label: 'Customer',
            render: (r) => (
                <div>
                    <p className="font-medium text-sm">{r.customerSnapshot?.name || r.customerId?.displayName}</p>
                    <p className="text-xs text-gray-500">{r.customerId?.primaryContact?.phone || '—'}</p>
                </div>
            ),
        },
        { key: 'grandTotal', label: 'Original', render: (r) => fmt(r.grandTotal) },
        { key: 'amountPaid', label: 'Paid', render: (r) => fmt(r.amountPaid) },
        { key: 'balanceDue', label: 'Balance', render: (r) => <span className="font-bold text-red-600">{fmt(r.balanceDue)}</span> },
        {
            key: 'paymentStatus',
            label: 'Status',
            render: (r) => (
                <Badge variant={r.paymentStatus === 'paid' ? 'success' : r.paymentStatus === 'partially_paid' ? 'warning' : 'danger'}>
                    {r.paymentStatus?.replace(/_/g, ' ')}
                </Badge>
            ),
        },
        {
            key: 'actions',
            label: '',
            width: '90px',
            render: (r) => (
                <div className="flex gap-1 justify-end">
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/invoices/${r._id}`);
                        }}
                        className="p-1.5 hover:bg-blue-50 text-blue-600 rounded"
                        title="View Invoice"
                    >
                        <Eye size={16} />
                    </button>
                    {r.paymentStatus !== 'paid' && (
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                setSelectedInvoice(r);
                                setPaymentAmount(r.balanceDue);
                                setPaymentMethod('cash');
                                setBankAccountId('');
                                setTransactionReference('');
                                setIsPaymentModalOpen(true);
                            }}
                            className="p-1.5 hover:bg-green-100 text-green-600 rounded"
                            title="Record Payment"
                        >
                            <DollarSign size={16} />
                        </button>
                    )}
                </div>
            ),
        },
    ];

    const creditNoteColumns = [
        { key: 'creditNoteNumber', label: 'CN #', render: (r) => <span className="font-mono text-xs font-medium">{r.creditNoteNumber}</span> },
        { key: 'issueDate', label: 'Date', render: (r) => fmtDate(r.issueDate) },
        { key: 'customer', label: 'Customer', render: (r) => r.customerSnapshot?.name || r.customerId?.displayName || '—' },
        { key: 'reason', label: 'Reason', render: (r) => <Badge>{r.reason?.replace(/_/g, ' ')}</Badge> },
        { key: 'amount', label: 'Amount', render: (r) => fmt(r.amount) },
        { key: 'remainingAmount', label: 'Remaining', render: (r) => <span className="font-semibold text-indigo-700">{fmt(r.remainingAmount)}</span> },
        { key: 'status', label: 'Status', render: (r) => <Badge variant={cnStatusVariant[r.status]}>{r.status?.replace(/_/g, ' ')}</Badge> },
        {
            key: 'actions',
            label: '',
            width: '60px',
            render: (r) => (
                <button
                    onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/credit-notes/${r._id}`);
                    }}
                    className="p-1.5 hover:bg-blue-50 text-blue-600 rounded"
                    title="View Credit Note"
                >
                    <Eye size={16} />
                </button>
            ),
        },
    ];

    return (
        <div>
            <PageHeader
                title="Credit Payments"
                description="Manage credit notes and customer credit sales (Naya Potha)"
                actions={
                    activeTab === 'credit_notes' && (
                        <Button variant="primary" onClick={() => setIsNoteModalOpen(true)}>
                            <Plus size={16} className="mr-1.5" /> New Credit Note
                        </Button>
                    )
                }
            />

            {/* Tabs */}
            <div className="flex flex-wrap gap-2 mb-5">
                <button
                    type="button"
                    onClick={() => setActiveTab('credit_sales')}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition flex items-center gap-2 ${
                        activeTab === 'credit_sales'
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
                    }`}
                >
                    <DollarSign size={16} />
                    Credit Sales (Naya Potha)
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('credit_notes')}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition flex items-center gap-2 ${
                        activeTab === 'credit_notes'
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
                    }`}
                >
                    <FileText size={16} />
                    Credit Notes
                </button>
            </div>

            {/* Summary Cards */}
            {activeTab === 'credit_sales' ? (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-5">
                    {[
                        {
                            key: '',
                            label: 'Total Credit Sales',
                            amount: salesSummary.totalAmount,
                            subtext: `${salesSummary.totalCount} total`,
                            cardClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                            iconBg: 'bg-indigo-100/80 text-indigo-700',
                            icon: DollarSign,
                            active: salesFilters.paymentStatus === '',
                        },
                        {
                            key: 'paid',
                            label: 'Collected / Paid',
                            amount: salesSummary.paidAmount,
                            subtext: `${salesSummary.paidCount} paid`,
                            cardClass: 'bg-green-50 text-green-700 border-green-200',
                            iconBg: 'bg-green-100/80 text-green-700',
                            icon: CheckCircle2,
                            active: salesFilters.paymentStatus === 'paid',
                        },
                        {
                            key: 'unpaid,partially_paid,overdue',
                            label: 'Outstanding Balance',
                            amount: salesSummary.balanceAmount,
                            subtext: `${salesSummary.pendingCount} pending`,
                            cardClass: 'bg-yellow-50 text-yellow-700 border-yellow-200',
                            iconBg: 'bg-yellow-100/80 text-yellow-700',
                            icon: Clock,
                            active: salesFilters.paymentStatus === 'unpaid,partially_paid,overdue',
                        },
                    ].map((card) => {
                        const Icon = card.icon;
                        return (
                            <button
                                key={card.label}
                                type="button"
                                onClick={() => setSalesFilters((f) => ({ ...f, paymentStatus: card.key, page: 1 }))}
                                className={`border rounded-lg p-3.5 text-left flex items-center gap-3 min-w-0 cursor-pointer transition hover:shadow-sm ${card.cardClass} ${
                                    card.active ? 'ring-2 ring-offset-1 ring-primary-500' : ''
                                }`}
                            >
                                <div className={`p-2 rounded-lg shrink-0 ${card.iconBg}`}>
                                    <Icon size={18} />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-xs font-medium truncate">{card.label}</p>
                                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate" title={fmt(card.amount)}>
                                        {fmt(card.amount)}
                                    </p>
                                    <p className="text-xs opacity-75 truncate">{card.subtext}</p>
                                </div>
                            </button>
                        );
                    })}
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-5">
                    {[
                        {
                            key: '',
                            label: 'Total Credit Notes',
                            amount: notesSummary.totalAmount,
                            subtext: `${notesSummary.totalCount} total`,
                            cardClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                            iconBg: 'bg-indigo-100/80 text-indigo-700',
                            icon: FileText,
                            active: notesFilters.status === '',
                        },
                        {
                            key: 'fully_applied',
                            label: 'Applied Credit',
                            amount: notesSummary.appliedAmount,
                            subtext: `${notesSummary.appliedCount} applied`,
                            cardClass: 'bg-green-50 text-green-700 border-green-200',
                            iconBg: 'bg-green-100/80 text-green-700',
                            icon: CheckCircle2,
                            active: notesFilters.status === 'fully_applied',
                        },
                        {
                            key: 'issued,partially_applied',
                            label: 'Remaining Credit',
                            amount: notesSummary.remainingAmount,
                            subtext: `${notesSummary.activeCount} active`,
                            cardClass: 'bg-yellow-50 text-yellow-700 border-yellow-200',
                            iconBg: 'bg-yellow-100/80 text-yellow-700',
                            icon: Clock,
                            active: notesFilters.status === 'issued,partially_applied',
                        },
                    ].map((card) => {
                        const Icon = card.icon;
                        return (
                            <button
                                key={card.label}
                                type="button"
                                onClick={() => setNotesFilters((f) => ({ ...f, status: card.key, page: 1 }))}
                                className={`border rounded-lg p-3.5 text-left flex items-center gap-3 min-w-0 cursor-pointer transition hover:shadow-sm ${card.cardClass} ${
                                    card.active ? 'ring-2 ring-offset-1 ring-primary-500' : ''
                                }`}
                            >
                                <div className={`p-2 rounded-lg shrink-0 ${card.iconBg}`}>
                                    <Icon size={18} />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-xs font-medium truncate">{card.label}</p>
                                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate" title={fmt(card.amount)}>
                                        {fmt(card.amount)}
                                    </p>
                                    <p className="text-xs opacity-75 truncate">{card.subtext}</p>
                                </div>
                            </button>
                        );
                    })}
                </div>
            )}

            {activeTab === 'credit_sales' ? (
                <>
                    {/* Filters */}
                    <Card className="p-4 mb-4">
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                            {/* Search */}
                            <div className="relative">
                                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                <input
                                    type="text"
                                    placeholder="Search invoice or customer..."
                                    value={salesFilters.search}
                                    onChange={(e) => setSalesFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                                    className="w-full pl-9 pr-8 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                />
                                {salesFilters.search && (
                                    <button
                                        type="button"
                                        onClick={() => setSalesFilters((f) => ({ ...f, search: '', page: 1 }))}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                                    >
                                        <X size={14} />
                                    </button>
                                )}
                            </div>

                            {/* Start Date */}
                            <div className="relative">
                                <Calendar size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                                <input
                                    type="date"
                                    value={salesFilters.startDate}
                                    onChange={(e) => setSalesFilters((f) => ({ ...f, startDate: e.target.value, page: 1 }))}
                                    className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                />
                            </div>

                            {/* End Date */}
                            <div className="relative">
                                <Calendar size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                                <input
                                    type="date"
                                    value={salesFilters.endDate}
                                    onChange={(e) => setSalesFilters((f) => ({ ...f, endDate: e.target.value, page: 1 }))}
                                    className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                />
                            </div>

                            {/* Payment Status */}
                            <Select
                                placeholder="All Statuses"
                                value={salesFilters.paymentStatus}
                                onChange={(e) => setSalesFilters((f) => ({ ...f, paymentStatus: e.target.value, page: 1 }))}
                                options={[
                                    { value: 'unpaid,partially_paid,overdue', label: 'All Outstanding' },
                                    { value: 'unpaid', label: 'Unpaid' },
                                    { value: 'partially_paid', label: 'Partially Paid' },
                                    { value: 'paid', label: 'Paid' },
                                    { value: 'overdue', label: 'Overdue' },
                                ]}
                            />
                        </div>

                        {(salesFilters.search || salesFilters.startDate || salesFilters.endDate || salesFilters.paymentStatus) && (
                            <div className="mt-3 pt-3 border-t">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setSalesFilters({ paymentStatus: '', search: '', startDate: '', endDate: '', page: 1, limit: 15 })}
                                >
                                    <X size={14} className="mr-1.5" />
                                    Clear All Filters
                                </Button>
                            </div>
                        )}
                    </Card>

                    <Card>
                        {isLoadingSales ? (
                            <div className="py-16 text-center text-gray-500">Loading...</div>
                        ) : sales.length === 0 ? (
                            <EmptyState
                                icon={DollarSign}
                                title="No credit sales found"
                                description="Credit invoices created from POS (selecting Credit payment) or Invoices with Credit terms will appear here automatically."
                                action={
                                    <Button variant="primary" onClick={() => navigate('/pos')}>
                                        Go to POS Terminal
                                    </Button>
                                }
                            />
                        ) : (
                            <>
                                <Table columns={creditSaleColumns} data={sales} onRowClick={(r) => navigate(`/invoices/${r._id}`)} />
                                <Pagination
                                    page={salesFilters.page}
                                    totalPages={creditSalesData?.totalPages || 1}
                                    total={creditSalesData?.total || 0}
                                    onPageChange={(p) => setSalesFilters((f) => ({ ...f, page: p }))}
                                />
                            </>
                        )}
                    </Card>
                </>
            ) : (
                <>
                    <Card className="p-4 mb-4">
                        <div className="flex flex-wrap items-center gap-3">
                            <div className="w-56">
                                <Select
                                    placeholder="All Statuses"
                                    value={notesFilters.status}
                                    onChange={(e) => setNotesFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
                                    options={[
                                        { value: 'issued', label: 'Issued' },
                                        { value: 'partially_applied', label: 'Partially Applied' },
                                        { value: 'fully_applied', label: 'Fully Applied' },
                                        { value: 'cancelled', label: 'Cancelled' },
                                    ]}
                                />
                            </div>
                            {notesFilters.status && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setNotesFilters({ status: '', page: 1, limit: 15 })}
                                    className="h-[38px]"
                                >
                                    <X size={14} className="mr-1" /> Clear
                                </Button>
                            )}
                        </div>
                    </Card>

                    <Card>
                        {isLoadingNotes ? (
                            <div className="py-16 text-center text-gray-500">Loading...</div>
                        ) : notes.length === 0 ? (
                            <EmptyState
                                icon={FileText}
                                title="No credit notes"
                                description="Issue a credit note for a customer return or balance adjustment"
                                action={
                                    <Button variant="primary" onClick={() => setIsNoteModalOpen(true)}>
                                        <Plus size={16} className="mr-1.5" /> New Credit Note
                                    </Button>
                                }
                            />
                        ) : (
                            <>
                                <Table columns={creditNoteColumns} data={notes} onRowClick={(r) => navigate(`/credit-notes/${r._id}`)} />
                                <Pagination
                                    page={notesFilters.page}
                                    totalPages={creditNotesData?.totalPages || 1}
                                    total={creditNotesData?.total || 0}
                                    onPageChange={(p) => setNotesFilters((f) => ({ ...f, page: p }))}
                                />
                            </>
                        )}
                    </Card>
                </>
            )}

            {/* Payment Modal */}
            <Modal isOpen={isPaymentModalOpen} onClose={() => setIsPaymentModalOpen(false)} title="Record Payment" size="md">
                <div className="p-6 space-y-4">
                    {selectedInvoice && (
                        <div className="bg-gray-50 p-3 rounded-lg space-y-2">
                            <div className="flex justify-between text-sm">
                                <span className="text-gray-600">Invoice:</span>
                                <span className="font-medium">{selectedInvoice.invoiceNumber}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-gray-600">Customer:</span>
                                <span className="font-medium">{selectedInvoice.customerSnapshot?.name}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                                <span className="text-gray-600">Balance Due:</span>
                                <span className="font-bold text-red-600">{fmt(selectedInvoice.balanceDue)}</span>
                            </div>
                        </div>
                    )}

                    <Input
                        label="Payment Amount (LKR)"
                        type="number"
                        step="0.01"
                        min="0"
                        max={selectedInvoice?.balanceDue}
                        value={paymentAmount}
                        onChange={(e) => setPaymentAmount(e.target.value)}
                    />

                    <Select
                        label="Payment Method"
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        options={[
                            { value: 'cash', label: 'Cash' },
                            { value: 'card', label: 'Card' },
                            { value: 'bank_transfer', label: 'Bank Transfer' },
                            { value: 'cheque', label: 'Cheque' },
                        ]}
                    />

                    {paymentMethod !== 'cash' && bankOptions.length > 0 && (
                        <Select
                            label="Bank Account (optional)"
                            placeholder="Select account..."
                            options={bankOptions}
                            value={bankAccountId}
                            onChange={(e) => setBankAccountId(e.target.value)}
                        />
                    )}

                    {paymentMethod !== 'cash' && (
                        <Input
                            label="Transaction Reference (optional)"
                            value={transactionReference}
                            onChange={(e) => setTransactionReference(e.target.value)}
                        />
                    )}
                </div>
                <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                    <Button variant="outline" onClick={() => setIsPaymentModalOpen(false)}>Cancel</Button>
                    <Button variant="primary" onClick={handleRecordPayment} loading={recordPaymentMutation.isPending}>
                        Record Payment
                    </Button>
                </div>
            </Modal>

            {/* New Credit Note Modal */}
            <Modal isOpen={isNoteModalOpen} onClose={() => setIsNoteModalOpen(false)} title="New Credit Note" size="md">
                <form onSubmit={handleCreateNote}>
                    <div className="p-6 space-y-4">
                        <Select
                            label="Customer"
                            required
                            placeholder="Select customer..."
                            options={customerOptions}
                            value={noteForm.customerId}
                            onChange={(e) => setNoteForm((f) => ({ ...f, customerId: e.target.value }))}
                        />
                        <Input
                            label="Amount (LKR)"
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            value={noteForm.amount}
                            onChange={(e) => setNoteForm((f) => ({ ...f, amount: e.target.value }))}
                        />
                        <Select
                            label="Reason"
                            value={noteForm.reason}
                            onChange={(e) => setNoteForm((f) => ({ ...f, reason: e.target.value }))}
                            options={[
                                { value: 'return', label: 'Return' },
                                { value: 'overcharge', label: 'Overcharge' },
                                { value: 'discount_adjustment', label: 'Discount Adjustment' },
                                { value: 'goodwill', label: 'Goodwill' },
                                { value: 'price_correction', label: 'Price Correction' },
                                { value: 'other', label: 'Other' },
                            ]}
                        />
                        <Textarea
                            label="Description (optional)"
                            rows={2}
                            value={noteForm.description}
                            onChange={(e) => setNoteForm((f) => ({ ...f, description: e.target.value }))}
                        />
                    </div>
                    <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                        <Button variant="outline" type="button" onClick={() => setIsNoteModalOpen(false)}>Cancel</Button>
                        <Button variant="primary" type="submit" loading={createNoteMutation.isPending}>
                            Create Credit Note
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
