import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
    Edit,
    ExternalLink,
    FileText,
    Receipt,
    CheckCircle2,
    AlertTriangle,
    User,
    Phone,
    Mail,
    MapPin,
    Ban,
} from 'lucide-react';

import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import { useCustomerOutstanding } from './useCustomers';

const statusVariant = {
    active: 'success',
    inactive: 'default',
    prospect: 'info',
    on_hold: 'warning',
    blacklisted: 'danger',
};

const invoiceStatusVariant = {
    paid: 'success',
    partially_paid: 'warning',
    unpaid: 'default',
    overdue: 'danger',
    cancelled: 'default',
    written_off: 'default',
};

const paymentStatusVariant = {
    confirmed: 'success',
    cleared: 'success',
    pending: 'warning',
    bounced: 'danger',
    cancelled: 'default',
    refunded: 'info',
};

const methodLabels = {
    cash: 'Cash',
    bank_transfer: 'Bank Transfer',
    cheque: 'Cheque',
    card: 'Card',
    mobile_wallet: 'Mobile Wallet',
    other: 'Other',
};

const agingLabels = {
    current: 'Current',
    '1_30': '1–30 Days',
    '31_60': '31–60 Days',
    '61_90': '61–90 Days',
    '91_plus': '91+ Days',
};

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

export default function CustomerViewModal({
    isOpen,
    onClose,
    customerId,
    onEdit,
    canManage = false,
}) {
    const [activeTab, setActiveTab] = useState('outstanding');
    const [showSettledInvoices, setShowSettledInvoices] = useState(false);

    const { data, isLoading } = useCustomerOutstanding(customerId, isOpen);

    useEffect(() => {
        if (isOpen) {
            setActiveTab('outstanding');
            setShowSettledInvoices(false);
        }
    }, [isOpen, customerId]);

    const payload = data?.data;
    const customer = payload?.customer;
    const summary = payload?.summary || {};
    const unpaidInvoices = payload?.unpaidInvoices || [];
    const allInvoices = payload?.invoices || [];
    const payments = payload?.payments || [];

    const displayedInvoices = showSettledInvoices ? allInvoices : unpaidInvoices;
    const agingBuckets = summary.agingBuckets || {};
    const hasAging = Object.values(agingBuckets).some((v) => v > 0);

    const tabs = [
        { id: 'outstanding', label: `Outstanding Details (${unpaidInvoices.length})` },
        { id: 'payments', label: `Payment Records (${payments.length})` },
        { id: 'info', label: 'Customer Info' },
    ];

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={customer ? customer.displayName : 'Customer Details'}
            size="2xl"
        >
            {isLoading || !customer ? (
                <div className="py-16 text-center text-gray-500">Loading customer details...</div>
            ) : (
                <div>
                    {/* Top Banner */}
                    <div className="px-6 py-4 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-lg font-semibold text-gray-900">
                                    {customer.displayName}
                                </h3>
                                <Badge variant={statusVariant[customer.status]}>{customer.status}</Badge>
                                <Badge variant="info" size="sm">
                                    {customer.customerType === 'company' ? 'Company' : 'Individual'}
                                </Badge>
                                {customer.creditStatus?.onCreditHold && (
                                    <Badge variant="danger" size="sm">
                                        <Ban size={12} className="mr-1" /> Credit Hold
                                    </Badge>
                                )}
                            </div>
                            {customer.companyName && customer.companyName !== customer.displayName && (
                                <p className="text-sm text-gray-500">{customer.companyName}</p>
                            )}
                        </div>

                        {canManage && (
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => onEdit?.(customer)}
                            >
                                <Edit size={15} className="mr-1.5" /> Edit Customer
                            </Button>
                        )}
                    </div>

                    {/* KPI Summary Cards */}
                    <div className="px-6 py-4 grid grid-cols-2 lg:grid-cols-4 gap-3 border-b border-gray-200">
                        <div className="rounded-lg border border-gray-200 p-3.5 bg-white">
                            <p className="text-xs text-gray-500">Total Invoiced</p>
                            <p className="text-lg font-bold text-gray-900 mt-0.5">{fmt(summary.totalInvoiced)}</p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                                {allInvoices.length} invoice{allInvoices.length === 1 ? '' : 's'}
                            </p>
                        </div>

                        <div className="rounded-lg border border-green-200 p-3.5 bg-green-50/50">
                            <p className="text-xs text-green-700">Total Paid</p>
                            <p className="text-lg font-bold text-green-800 mt-0.5">{fmt(summary.totalPaid)}</p>
                            <p className="text-[11px] text-green-700 mt-0.5">
                                {payments.length} payment{payments.length === 1 ? '' : 's'}
                            </p>
                        </div>

                        <div
                            className={`rounded-lg border p-3.5 ${
                                summary.isOverdue
                                    ? 'border-red-200 bg-red-50/60'
                                    : summary.outstanding > 0
                                    ? 'border-amber-200 bg-amber-50/60'
                                    : 'border-green-200 bg-green-50/40'
                            }`}
                        >
                            <p
                                className={`text-xs ${
                                    summary.isOverdue
                                        ? 'text-red-700'
                                        : summary.outstanding > 0
                                        ? 'text-amber-700'
                                        : 'text-green-700'
                                }`}
                            >
                                Outstanding Balance
                            </p>
                            <p
                                className={`text-lg font-bold mt-0.5 ${
                                    summary.isOverdue
                                        ? 'text-red-800'
                                        : summary.outstanding > 0
                                        ? 'text-amber-900'
                                        : 'text-green-800'
                                }`}
                            >
                                {fmt(summary.outstanding)}
                            </p>
                        </div>

                        <div className="rounded-lg border border-gray-200 p-3.5 bg-white">
                            <p className="text-xs text-gray-500">Unpaid Invoices</p>
                            <p className="text-lg font-bold text-gray-900 mt-0.5">{summary.unpaidInvoicesCount || 0}</p>
                            {summary.overdueInvoicesCount > 0 ? (
                                <p className="text-[11px] text-red-600 font-medium mt-0.5 flex items-center gap-1">
                                    <AlertTriangle size={12} /> {summary.overdueInvoicesCount} overdue ({fmt(summary.overdueAmount)})
                                </p>
                            ) : (
                                <p className="text-[11px] text-gray-500 mt-0.5">No overdue invoices</p>
                            )}
                        </div>
                    </div>

                    {/* Aging Breakdown */}
                    {hasAging && (
                        <div className="px-6 py-3 bg-gray-50/70 border-b border-gray-200">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-2">
                                Outstanding Aging Breakdown
                            </p>
                            <div className="grid grid-cols-5 gap-2">
                                {Object.entries(agingLabels).map(([key, label]) => (
                                    <div
                                        key={key}
                                        className="rounded border border-gray-200 bg-white px-2.5 py-1.5 text-center"
                                    >
                                        <p className="text-[11px] text-gray-500">{label}</p>
                                        <p
                                            className={`text-xs font-semibold mt-0.5 ${
                                                agingBuckets[key] > 0 && key !== 'current'
                                                    ? 'text-red-600'
                                                    : 'text-gray-900'
                                            }`}
                                        >
                                            {fmt(agingBuckets[key] || 0)}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Tabs */}
                    <div className="border-b border-gray-200 px-6 flex gap-1">
                        {tabs.map((t) => (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => setActiveTab(t.id)}
                                className={`px-4 py-3 text-sm font-medium border-b-2 transition ${
                                    activeTab === t.id
                                        ? 'border-primary-600 text-primary-600'
                                        : 'border-transparent text-gray-500 hover:text-gray-700'
                                }`}
                            >
                                {t.label}
                            </button>
                        ))}
                    </div>

                    {/* Tab Body */}
                    <div className="p-6">
                        {activeTab === 'outstanding' && (
                            <div className="space-y-4">
                                {allInvoices.length > 0 && (
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-sm font-semibold text-gray-700">
                                            {showSettledInvoices ? 'All Customer Invoices' : 'Unpaid / Partially Paid Invoices'}
                                        </h4>
                                        <button
                                            type="button"
                                            onClick={() => setShowSettledInvoices((v) => !v)}
                                            className="text-xs font-medium text-primary-600 hover:underline"
                                        >
                                            {showSettledInvoices
                                                ? 'Show unpaid only'
                                                : `Show all invoices (${allInvoices.length})`}
                                        </button>
                                    </div>
                                )}

                                {displayedInvoices.length === 0 ? (
                                    <div className="py-10 text-center text-gray-500">
                                        <CheckCircle2 size={32} className="mx-auto mb-2 text-green-500" />
                                        <p className="font-medium text-gray-700">All clear!</p>
                                        <p className="text-xs mt-1">No outstanding invoices for this customer.</p>
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto border border-gray-200 rounded-lg">
                                        <table className="min-w-full divide-y divide-gray-200 text-sm">
                                            <thead className="bg-gray-50 text-xs font-medium text-gray-500 uppercase">
                                                <tr>
                                                    <th className="px-4 py-2.5 text-left">Invoice #</th>
                                                    <th className="px-4 py-2.5 text-left">Invoice Date</th>
                                                    <th className="px-4 py-2.5 text-left">Due Date</th>
                                                    <th className="px-4 py-2.5 text-left">Status</th>
                                                    <th className="px-4 py-2.5 text-right">Total</th>
                                                    <th className="px-4 py-2.5 text-right">Paid</th>
                                                    <th className="px-4 py-2.5 text-right">Balance Due</th>
                                                    <th className="px-4 py-2.5 text-center">View</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100 bg-white">
                                                {displayedInvoices.map((inv) => (
                                                    <tr key={inv._id} className="hover:bg-gray-50">
                                                        <td className="px-4 py-2.5 font-mono text-xs font-medium text-gray-900">
                                                            {inv.invoiceNumber}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-xs text-gray-600">
                                                            {fmtDate(inv.invoiceDate)}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-xs text-gray-600">
                                                            <span>{fmtDate(inv.dueDate)}</span>
                                                            {inv.daysPastDue > 0 && inv.paymentStatus !== 'paid' && (
                                                                <span className="block text-[11px] text-red-600 font-medium">
                                                                    {inv.daysPastDue}d overdue
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-2.5">
                                                            <Badge variant={invoiceStatusVariant[inv.paymentStatus]} size="sm">
                                                                {inv.paymentStatus?.replace('_', ' ')}
                                                            </Badge>
                                                        </td>
                                                        <td className="px-4 py-2.5 text-right text-xs text-gray-700">
                                                            {fmt(inv.grandTotal)}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-right text-xs text-green-700">
                                                            {fmt(inv.amountPaid)}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-right text-xs font-semibold text-gray-900">
                                                            {fmt(inv.balanceDue)}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-center">
                                                            <Link
                                                                to={`/invoices/${inv._id}`}
                                                                onClick={onClose}
                                                                className="inline-flex items-center text-primary-600 hover:text-primary-800"
                                                                title="Open Invoice"
                                                            >
                                                                <ExternalLink size={14} />
                                                            </Link>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        )}

                        {activeTab === 'payments' && (
                            <div>
                                {payments.length === 0 ? (
                                    <div className="py-10 text-center text-gray-500">
                                        <Receipt size={32} className="mx-auto mb-2 text-gray-300" />
                                        <p className="font-medium text-gray-700">No payments recorded yet</p>
                                        <p className="text-xs mt-1">
                                            Payments received from this customer will appear here.
                                        </p>
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto border border-gray-200 rounded-lg">
                                        <table className="min-w-full divide-y divide-gray-200 text-sm">
                                            <thead className="bg-gray-50 text-xs font-medium text-gray-500 uppercase">
                                                <tr>
                                                    <th className="px-4 py-2.5 text-left">Payment #</th>
                                                    <th className="px-4 py-2.5 text-left">Date</th>
                                                    <th className="px-4 py-2.5 text-left">Method</th>
                                                    <th className="px-4 py-2.5 text-left">Reference</th>
                                                    <th className="px-4 py-2.5 text-left">Applied To</th>
                                                    <th className="px-4 py-2.5 text-left">Status</th>
                                                    <th className="px-4 py-2.5 text-right">Amount</th>
                                                    <th className="px-4 py-2.5 text-center">View</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100 bg-white">
                                                {payments.map((p) => (
                                                    <tr key={p._id} className="hover:bg-gray-50">
                                                        <td className="px-4 py-2.5 font-mono text-xs font-medium text-gray-900">
                                                            {p.paymentNumber}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-xs text-gray-600">
                                                            {fmtDate(p.paymentDate)}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-xs text-gray-700">
                                                            {methodLabels[p.method] || p.method}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-xs text-gray-600">
                                                            {p.chequeNumber
                                                                ? `Cheque: ${p.chequeNumber}`
                                                                : p.transactionReference || p.bankName || '—'}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-xs">
                                                            {p.allocations?.length > 0 ? (
                                                                <div className="flex flex-wrap gap-1">
                                                                    {p.allocations.map((a, idx) => (
                                                                        <Badge key={idx} variant="info" size="sm">
                                                                            {a.documentNumber}: {fmt(a.amount)}
                                                                        </Badge>
                                                                    ))}
                                                                </div>
                                                            ) : (
                                                                <span className="text-gray-500">Advance / General</span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-2.5">
                                                            <Badge variant={paymentStatusVariant[p.status]} size="sm">
                                                                {p.status}
                                                            </Badge>
                                                        </td>
                                                        <td className="px-4 py-2.5 text-right text-xs font-semibold text-green-700">
                                                            {fmt(p.amount)}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-center">
                                                            <Link
                                                                to={`/payments/${p._id}`}
                                                                onClick={onClose}
                                                                className="inline-flex items-center text-primary-600 hover:text-primary-800"
                                                                title="View Payment Record"
                                                            >
                                                                <FileText size={14} />
                                                            </Link>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        )}

                        {activeTab === 'info' && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
                                <div className="space-y-4">
                                    <div className="rounded-lg border border-gray-200 p-4 space-y-2.5">
                                        <h4 className="font-semibold text-gray-800 flex items-center gap-2">
                                            <User size={16} className="text-gray-400" /> Contact Details
                                        </h4>
                                        <div className="grid grid-cols-2 gap-2 text-xs">
                                            <span className="text-gray-500">Customer Name</span>
                                            <span className="font-medium text-gray-900">{customer.displayName}</span>
                                            <span className="text-gray-500">Branch</span>
                                            <span className="text-gray-900">{customer.branchId?.name || '—'}</span>
                                            <span className="text-gray-500">Type</span>
                                            <span className="capitalize text-gray-900">{customer.customerType}</span>
                                            {customer.companyName && (
                                                <>
                                                    <span className="text-gray-500">Company Name</span>
                                                    <span className="text-gray-900">{customer.companyName}</span>
                                                </>
                                            )}
                                            <span className="text-gray-500 flex items-center gap-1">
                                                <Phone size={12} /> Phone
                                            </span>
                                            <span className="text-gray-900">{customer.primaryContact?.phone || '—'}</span>
                                            <span className="text-gray-500">Mobile</span>
                                            <span className="text-gray-900">{customer.primaryContact?.mobile || '—'}</span>
                                            <span className="text-gray-500 flex items-center gap-1">
                                                <Mail size={12} /> Email
                                            </span>
                                            <span className="text-gray-900 break-all">{customer.primaryContact?.email || '—'}</span>
                                            <span className="text-gray-500">Registered Date</span>
                                            <span className="text-gray-900">{fmtDate(customer.createdAt)}</span>
                                            <span className="text-gray-500">Last Visit</span>
                                            <span className="text-gray-900">
                                                {fmtDate(
                                                    summary.lastVisit ??
                                                        customer.analytics?.lastOrderDate ??
                                                        customer.analytics?.lastPaymentDate
                                                )}
                                            </span>
                                        </div>
                                    </div>

                                    {customer.notes && (
                                        <div className="rounded-lg border border-gray-200 p-4">
                                            <h4 className="font-semibold text-gray-800 mb-2">Notes</h4>
                                            <p className="text-xs text-gray-700 whitespace-pre-line">{customer.notes}</p>
                                        </div>
                                    )}
                                </div>

                                <div className="space-y-4">
                                    <div className="rounded-lg border border-gray-200 p-4 space-y-2.5">
                                        <h4 className="font-semibold text-gray-800 flex items-center gap-2">
                                            <MapPin size={16} className="text-gray-400" /> Address
                                        </h4>
                                        {customer.billingAddress?.line1 || customer.billingAddress?.line2 || customer.billingAddress?.city || customer.billingAddress?.postalCode ? (
                                            <div className="text-xs text-gray-900 space-y-0.5">
                                                {customer.billingAddress?.line1 && <p>{customer.billingAddress.line1}</p>}
                                                {customer.billingAddress?.line2 && <p>{customer.billingAddress.line2}</p>}
                                                <p>
                                                    {[customer.billingAddress?.city, customer.billingAddress?.postalCode]
                                                        .filter(Boolean)
                                                        .join(', ')}
                                                </p>
                                                {customer.billingAddress?.country && (
                                                    <p className="text-gray-500">{customer.billingAddress.country}</p>
                                                )}
                                            </div>
                                        ) : (
                                            <p className="text-xs text-gray-400">No address added.</p>
                                        )}
                                    </div>

                                    <div className="rounded-lg border border-gray-200 p-4 space-y-2.5">
                                        <h4 className="font-semibold text-gray-800">Payment &amp; Credit</h4>
                                        <div className="grid grid-cols-2 gap-2 text-xs">
                                            <span className="text-gray-500">Payment Terms</span>
                                            <span className="uppercase text-gray-900 font-medium">
                                                {customer.paymentTerms?.type || 'cod'}
                                            </span>
                                            {customer.paymentTerms?.type === 'credit' && (
                                                <>
                                                    <span className="text-gray-500">Credit Days</span>
                                                    <span className="text-gray-900">{customer.paymentTerms.creditDays || 0} days</span>
                                                    <span className="text-gray-500">Credit Limit</span>
                                                    <span className="text-gray-900">{fmt(customer.paymentTerms.creditLimit || 0)}</span>
                                                </>
                                            )}
                                            <span className="text-gray-500">Status</span>
                                            <span className="capitalize text-gray-900">{customer.status}</span>
                                        </div>
                                        {customer.creditStatus?.onCreditHold && customer.creditStatus?.creditHoldReason && (
                                            <p className="text-xs text-red-600 pt-2 border-t border-gray-100">
                                                Hold reason: {customer.creditStatus.creditHoldReason}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </Modal>
    );
}
