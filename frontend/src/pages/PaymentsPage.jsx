import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Eye, Trash2, Receipt, X } from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Select from '../components/ui/Select';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Pagination from '../components/ui/Pagination';
import EmptyState from '../components/ui/EmptyState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import { usePayments, useDeletePayment } from '../features/payments/usePayments';
import { useAuthStore } from '../store/authStore';

const statusVariant = {
    cleared: 'success',
    completed: 'success',
    deposited: 'info',
    pending: 'warning',
    bounced: 'danger',
    cancelled: 'danger',
};

const methodLabels = {
    cash: 'Cash',
    cheque: 'Cheque',
    bank_transfer: 'Bank Transfer',
    card: 'Card',
    mobile_wallet: 'Mobile Wallet',
};

export default function PaymentsPage() {
    const navigate = useNavigate();
    const { user } = useAuthStore();
    const canDelete = ['admin', 'manager', 'accountant'].includes(user?.role);
    const deleteMutation = useDeletePayment();
    const [deleting, setDeleting] = useState(null);

    const [filters, setFilters] = useState({
        search: '',
        direction: '',
        method: '',
        status: '',
        startDate: '',
        endDate: '',
        page: 1,
        limit: 15,
    });

    const queryParams = useMemo(() => {
        const p = {
            page: filters.page,
            limit: filters.limit,
        };
        if (filters.search?.trim()) p.search = filters.search.trim();
        if (filters.direction) p.direction = filters.direction;
        if (filters.method) p.method = filters.method;
        if (filters.status) p.status = filters.status;
        if (filters.startDate) p.startDate = filters.startDate;
        if (filters.endDate) p.endDate = `${filters.endDate}T23:59:59.999Z`;
        return p;
    }, [filters]);

    const { data, isLoading } = usePayments(queryParams);

    const payments = data?.data || [];
    const total = data?.total || 0;
    const totalPages = data?.totalPages || 1;

    const hasActiveFilters = Boolean(
        filters.search || filters.direction || filters.method || filters.status || filters.startDate || filters.endDate
    );

    const formatMoney = (n) =>
        new Intl.NumberFormat('en-LK', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        }).format(Number(n) || 0);

    const fmtDate = (d) =>
        d
            ? new Date(d).toLocaleDateString('en-US', {
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
              })
            : '—';

    const { receivedTotal, paidTotal, netTotal } = useMemo(() => {
        let received = 0;
        let paid = 0;
        payments.forEach((p) => {
            const amt = Number(p.amount) || 0;
            if (p.direction === 'received') received += amt;
            else paid += amt;
        });
        return { receivedTotal: received, paidTotal: paid, netTotal: received - paid };
    }, [payments]);

    const columns = [
        {
            key: 'paymentNumber',
            label: 'Ref #',
            width: '120px',
            render: (r) => (
                <span className="text-sm font-medium text-gray-900 tabular-nums whitespace-nowrap">
                    {r.paymentNumber}
                </span>
            ),
        },
        {
            key: 'direction',
            label: 'Type',
            width: '90px',
            render: (r) => (
                <Badge variant={r.direction === 'received' ? 'success' : 'info'}>
                    {r.direction === 'received' ? 'IN' : 'OUT'}
                </Badge>
            ),
        },
        {
            key: 'paymentDate',
            label: 'Date',
            render: (r) => (
                <span className="text-sm text-gray-700 tabular-nums whitespace-nowrap">
                    {fmtDate(r.paymentDate)}
                </span>
            ),
        },
        {
            key: 'party',
            label: 'Party',
            render: (r) => {
                const code = r.customerId?.customerCode || r.supplierId?.supplierCode;
                return (
                    <div className="min-w-0">
                        <p className="text-[15px] font-normal text-gray-900 whitespace-nowrap">
                            {r.partyName || r.customerId?.displayName || r.supplierId?.displayName || '—'}
                        </p>
                        {code && <p className="text-xs text-gray-500 tabular-nums">{code}</p>}
                    </div>
                );
            },
        },
        {
            key: 'method',
            label: 'Method',
            render: (r) => (
                <span className="text-sm text-gray-800 whitespace-nowrap">
                    {methodLabels[r.method] || String(r.method || '').replace(/_/g, ' ')}
                </span>
            ),
        },
        {
            key: 'amount',
            label: 'Amount',
            render: (r) => (
                <span
                    className={`text-sm font-semibold tabular-nums whitespace-nowrap ${
                        r.direction === 'received' ? 'text-green-600' : 'text-red-600'
                    }`}
                >
                    {r.direction === 'received' ? '+' : '-'}LKR {formatMoney(r.amount)}
                </span>
            ),
        },
        {
            key: 'status',
            label: 'Status',
            render: (r) => (
                <Badge variant={statusVariant[r.status] || 'default'}>
                    {String(r.status || '—').replace(/_/g, ' ')}
                </Badge>
            ),
        },
        {
            key: 'actions',
            label: 'Actions',
            width: '100px',
            render: (r) => (
                <div className="flex items-center justify-end gap-1">
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/payments/${r._id}`);
                        }}
                        className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded-md transition"
                        title="View Payment"
                    >
                        <Eye size={16} />
                    </button>
                    {canDelete && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                setDeleting(r);
                            }}
                            className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-md transition"
                            title="Delete Payment"
                            disabled={deleteMutation.isPending}
                        >
                            <Trash2 size={16} />
                        </button>
                    )}
                </div>
            ),
        },
    ];

    const subtitleParts = [
        filters.search ? `Search: ${filters.search}` : null,
        filters.direction ? `Type: ${filters.direction === 'received' ? 'Received (IN)' : 'Paid Out (OUT)'}` : 'All Types',
        filters.method ? `Method: ${methodLabels[filters.method] || filters.method}` : 'All Methods',
        filters.status ? `Status: ${filters.status}` : 'All Statuses',
        filters.startDate || filters.endDate
            ? `Period: ${filters.startDate || '...'} to ${filters.endDate || '...'}`
            : null,
    ].filter(Boolean);

    const exportSummary = [
        { label: 'Showing Payments', value: payments.length },
        { label: 'Total Payments', value: total },
        { label: 'Total Received (shown)', value: `LKR ${formatMoney(receivedTotal)}` },
        { label: 'Total Paid Out (shown)', value: `LKR ${formatMoney(paidTotal)}` },
        { label: 'Net Cash Flow (shown)', value: `LKR ${formatMoney(netTotal)}` },
    ];

    const exportSections = [
        {
            title: 'Payments',
            headers: ['Ref #', 'Type', 'Date', 'Party', 'Party Code', 'Method', 'Amount (LKR)', 'Status', 'Recorded By'],
            rows: payments.map((r) => [
                r.paymentNumber || '',
                r.direction === 'received' ? 'IN (Received)' : 'OUT (Paid)',
                fmtDate(r.paymentDate),
                r.partyName || r.customerId?.displayName || r.supplierId?.displayName || '',
                r.customerId?.customerCode || r.supplierId?.supplierCode || '',
                methodLabels[r.method] || String(r.method || '').replace(/_/g, ' '),
                (r.direction === 'received' ? 1 : -1) * Number(r.amount || 0),
                String(r.status || '').replace(/_/g, ' '),
                r.receivedBy ? `${r.receivedBy.firstName || ''} ${r.receivedBy.lastName || ''}`.trim() : '',
            ]),
        },
    ];

    return (
        <div>
            <PageHeader
                title="Payments"
                description="Customer payments received and supplier payments made"
                actions={
                    <>
                        <ReportExportButtons
                            title="Payments Report"
                            subtitle={subtitleParts.join(' | ')}
                            filename="payments-report"
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={payments.length === 0}
                        />
                        <Button variant="primary" onClick={() => navigate('/payments/new')}>
                            <Plus size={16} className="mr-1.5" /> Record Payment
                        </Button>
                    </>
                }
            />

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total Payments</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{total}</p>
                    <p className="text-xs opacity-75 mt-0.5">All records</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Received (IN)</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">
                        LKR {formatMoney(receivedTotal)}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">On this page</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-red-50 text-red-700 border-red-200 min-w-0">
                    <p className="text-xs font-medium">Paid Out (OUT)</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">
                        LKR {formatMoney(paidTotal)}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">On this page</p>
                </div>
                <div className={`border rounded-lg p-3.5 min-w-0 ${netTotal >= 0 ? 'bg-indigo-50 text-indigo-700 border-indigo-200' : 'bg-red-100 text-red-800 border-red-300'}`}>
                    <p className="text-xs font-medium">Net Cash Flow</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">
                        {netTotal < 0 ? '-' : ''}LKR {formatMoney(Math.abs(netTotal))}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">Received − Paid</p>
                </div>
            </div>

            <Card>
                <div className="p-4 border-b border-gray-200 flex flex-wrap gap-3 items-end">
                    <div className="flex-[2] min-w-[220px]">
                        <label htmlFor="payment-search" className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Search
                        </label>
                        <input
                            id="payment-search"
                            type="text"
                            placeholder="Phone, name or payment #..."
                            value={filters.search}
                            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                            className="w-full h-[40px] px-3 text-[13px] border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:border-primary-500 focus:ring-primary-200"
                        />
                    </div>
                    <div className="flex-1 min-w-[140px]">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Type
                        </label>
                        <Select
                            placeholder="All Types"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={[
                                { value: 'received', label: 'Received (IN)' },
                                { value: 'paid', label: 'Paid Out (OUT)' },
                            ]}
                            value={filters.direction}
                            onChange={(e) => setFilters((f) => ({ ...f, direction: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="flex-1 min-w-[140px]">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Method
                        </label>
                        <Select
                            placeholder="All Methods"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={[
                                { value: 'cash', label: 'Cash' },
                                { value: 'cheque', label: 'Cheque' },
                                { value: 'bank_transfer', label: 'Bank Transfer' },
                                { value: 'card', label: 'Card' },
                                { value: 'mobile_wallet', label: 'Mobile Wallet' },
                            ]}
                            value={filters.method}
                            onChange={(e) => setFilters((f) => ({ ...f, method: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="flex-1 min-w-[140px]">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Status
                        </label>
                        <Select
                            placeholder="All Statuses"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={[
                                { value: 'cleared', label: 'Cleared' },
                                { value: 'pending', label: 'Pending' },
                                { value: 'deposited', label: 'Deposited' },
                                { value: 'bounced', label: 'Bounced' },
                                { value: 'cancelled', label: 'Cancelled' },
                            ]}
                            value={filters.status}
                            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="flex-1 min-w-[150px]">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Start Date
                        </label>
                        <input
                            type="date"
                            className="w-full h-[40px] px-3 border border-gray-300 rounded-lg text-[13px] text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                            value={filters.startDate}
                            onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="flex-1 min-w-[150px]">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            End Date
                        </label>
                        <input
                            type="date"
                            className="w-full h-[40px] px-3 border border-gray-300 rounded-lg text-[13px] text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                            value={filters.endDate}
                            onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value, page: 1 }))}
                        />
                    </div>
                    {hasActiveFilters && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-[40px] shrink-0"
                            onClick={() =>
                                setFilters((f) => ({
                                    ...f,
                                    search: '',
                                    direction: '',
                                    method: '',
                                    status: '',
                                    startDate: '',
                                    endDate: '',
                                    page: 1,
                                }))
                            }
                        >
                            <X size={14} className="mr-1" /> Clear
                        </Button>
                    )}
                </div>

                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading payments...</div>
                ) : payments.length === 0 ? (
                    <EmptyState
                        icon={Receipt}
                        title="No payments found"
                        description={
                            hasActiveFilters
                                ? 'No payments match the selected filters'
                                : 'Record customer or supplier payments'
                        }
                        action={
                            <Button variant="primary" onClick={() => navigate('/payments/new')}>
                                <Plus size={16} className="mr-1.5" /> Record Payment
                            </Button>
                        }
                    />
                ) : (
                    <>
                        <Table columns={columns} data={payments} onRowClick={(r) => navigate(`/payments/${r._id}`)} />
                        <Pagination
                            page={filters.page}
                            totalPages={totalPages}
                            total={total}
                            onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))}
                        />
                    </>
                )}
            </Card>

            <ConfirmDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                onConfirm={async () => {
                    await deleteMutation.mutateAsync(deleting._id);
                    setDeleting(null);
                }}
                title="Delete Payment"
                message={`Delete payment ${deleting?.paymentNumber || ''} (LKR ${formatMoney(deleting?.amount)})? Linked invoice/bill allocations and bank balance adjustments will be reversed.`}
                variant="danger"
                loading={deleteMutation.isPending}
            />
        </div>
    );
}