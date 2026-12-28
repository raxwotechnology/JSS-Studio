import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
    Banknote,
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
    Building2,
} from 'lucide-react';

import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Badge from '../../components/ui/Badge';
import { useSupplierOutstanding } from './useSuppliers';

const statusVariant = {
    active: 'success',
    inactive: 'default',
    on_hold: 'warning',
    blacklisted: 'danger',
};

const billStatusVariant = {
    paid: 'success',
    partially_paid: 'warning',
    unpaid: 'default',
    overdue: 'danger',
    disputed: 'danger',
    cancelled: 'default',
};

const paymentStatusVariant = {
    confirmed: 'success',
    cleared: 'success',
    pending: 'warning',
    bounced: 'danger',
    cancelled: 'default',
    refunded: 'info',
};

const categoryLabels = {
    raw_material: 'Raw Material',
    packaging: 'Packaging',
    services: 'Services',
    equipment: 'Equipment',
    finished_goods: 'Finished Goods',
    multiple: 'Multiple',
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

export default function SupplierViewModal({
    isOpen,
    onClose,
    supplierId,
    initialTab = 'outstanding',
    onEdit,
    onPay,
    canManage = false,
}) {
    const [activeTab, setActiveTab] = useState(initialTab);
    const [showSettledBills, setShowSettledBills] = useState(false);

    const { data, isLoading } = useSupplierOutstanding(supplierId, isOpen);

    useEffect(() => {
        if (isOpen) {
            setActiveTab(initialTab || 'outstanding');
            setShowSettledBills(false);
        }
    }, [isOpen, supplierId, initialTab]);

    const payload = data?.data;
    const supplier = payload?.supplier;
    const summary = payload?.summary || {};
    const unpaidBills = payload?.unpaidBills || [];
    const allBills = payload?.bills || [];
    const payments = payload?.payments || [];

    const displayedBills = showSettledBills ? allBills : unpaidBills;
    const agingBuckets = summary.agingBuckets || {};
    const hasAging = Object.values(agingBuckets).some((v) => v > 0);

    const tabs = [
        { id: 'outstanding', label: `Outstanding Details (${unpaidBills.length})` },
        { id: 'payments', label: `Payment Records (${payments.length})` },
        { id: 'info', label: 'Supplier Info' },
    ];

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={supplier ? supplier.displayName : 'Supplier Details'}
            size="2xl"
        >
            {isLoading || !supplier ? (
                <div className="py-16 text-center text-gray-500">Loading supplier details...</div>
            ) : (
                <div>
                    {/* Top Banner */}
                    <div className="px-6 py-4 bg-gray-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-lg font-semibold text-gray-900">
                                    {supplier.displayName}
                                </h3>
                                <Badge variant={statusVariant[supplier.status]}>{supplier.status}</Badge>
                                <Badge>{categoryLabels[supplier.category] || supplier.category}</Badge>
                            </div>
                            {supplier.companyName && supplier.companyName !== supplier.displayName && (
                                <p className="text-sm text-gray-500">{supplier.companyName}</p>
                            )}
                        </div>

                        {canManage && (
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => onEdit?.(supplier)}
                                >
                                    <Edit size={15} className="mr-1.5" /> Edit Supplier
                                </Button>
                                {summary.outstanding > 0 && (
                                    <Button
                                        variant="primary"
                                        size="sm"
                                        onClick={() => onPay?.({ ...supplier, outstanding: summary.outstanding, outstandingSummary: summary })}
                                    >
                                        <Banknote size={15} className="mr-1.5" /> Pay Outstanding
                                    </Button>
                                )}
                            </div>
                        )}
                    </div>

                    {/* KPI Summary Cards */}
                    <div className="px-6 py-4 grid grid-cols-2 lg:grid-cols-4 gap-3 border-b border-gray-200">
                        <div className="rounded-lg border border-gray-200 p-3.5 bg-white">
                            <p className="text-xs text-gray-500">Total Billed</p>
                            <p className="text-lg font-bold text-gray-900 mt-0.5">{fmt(summary.totalBilled)}</p>
                            {summary.openingBalance > 0 && (
                                <p className="text-[11px] text-gray-500 mt-0.5">
                                    + Opening: {fmt(summary.openingBalance)}
                                </p>
                            )}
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
                            {summary.advanceCredit > 0 && (
                                <p className="text-[11px] text-blue-700 mt-0.5">
                                    Advance credit: {fmt(summary.advanceCredit)}
                                </p>
                            )}
                        </div>

                        <div className="rounded-lg border border-gray-200 p-3.5 bg-white">
                            <p className="text-xs text-gray-500">Unpaid Bills</p>
                            <p className="text-lg font-bold text-gray-900 mt-0.5">{summary.unpaidBillsCount || 0}</p>
                            {summary.overdueBillsCount > 0 ? (
                                <p className="text-[11px] text-red-600 font-medium mt-0.5 flex items-center gap-1">
                                    <AlertTriangle size={12} /> {summary.overdueBillsCount} overdue ({fmt(summary.overdueAmount)})
                                </p>
                            ) : (
                                <p className="text-[11px] text-gray-500 mt-0.5">No overdue bills</p>
                            )}
                        </div>
                    </div>

                    {/* Aging Breakdown (if unpaid bills exist) */}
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
                                {/* Opening Balance Line */}
                                {summary.openingBalance > 0 && (
                                    <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3.5 flex flex-wrap items-center justify-between gap-3">
                                        <div>
                                            <p className="text-sm font-medium text-blue-900">Opening Balance</p>
                                            <p className="text-xs text-blue-700">
                                                Initial outstanding balance set for this supplier
                                            </p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-sm font-semibold text-blue-900">
                                                {fmt(summary.openingBalance)}
                                            </p>
                                            {summary.unallocatedPaid > 0 && (
                                                <p className="text-xs text-green-700">
                                                    Paid toward balance: -{fmt(Math.min(summary.openingBalance, summary.unallocatedPaid))}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                )}

                                {allBills.length > 0 && (
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-sm font-semibold text-gray-700">
                                            {showSettledBills ? 'All Supplier Bills' : 'Unpaid / Partially Paid Bills'}
                                        </h4>
                                        <button
                                            type="button"
                                            onClick={() => setShowSettledBills((v) => !v)}
                                            className="text-xs font-medium text-primary-600 hover:underline"
                                        >
                                            {showSettledBills
                                                ? 'Show unpaid only'
                                                : `Show all bills (${allBills.length})`}
                                        </button>
                                    </div>
                                )}

                                {displayedBills.length === 0 ? (
                                    summary.openingBalance > 0 && summary.outstanding > 0 ? (
                                        <p className="text-sm text-gray-500 text-center py-6">
                                            No bill documents recorded yet. Outstanding balance comes from the Opening Balance above.
                                        </p>
                                    ) : (
                                        <div className="py-10 text-center text-gray-500">
                                            <CheckCircle2 size={32} className="mx-auto mb-2 text-green-500" />
                                            <p className="font-medium text-gray-700">All clear!</p>
                                            <p className="text-xs mt-1">No outstanding bills for this supplier.</p>
                                        </div>
                                    )
                                ) : (
                                    <div className="overflow-x-auto border border-gray-200 rounded-lg">
                                        <table className="min-w-full divide-y divide-gray-200 text-sm">
                                            <thead className="bg-gray-50 text-xs font-medium text-gray-500 uppercase">
                                                <tr>
                                                    <th className="px-4 py-2.5 text-left">Bill #</th>
                                                    <th className="px-4 py-2.5 text-left">Supplier Inv #</th>
                                                    <th className="px-4 py-2.5 text-left">Bill Date</th>
                                                    <th className="px-4 py-2.5 text-left">Due Date</th>
                                                    <th className="px-4 py-2.5 text-left">Status</th>
                                                    <th className="px-4 py-2.5 text-right">Total</th>
                                                    <th className="px-4 py-2.5 text-right">Paid</th>
                                                    <th className="px-4 py-2.5 text-right">Balance Due</th>
                                                    <th className="px-4 py-2.5 text-center">View</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100 bg-white">
                                                {displayedBills.map((b) => (
                                                    <tr key={b._id} className="hover:bg-gray-50">
                                                        <td className="px-4 py-2.5 font-mono text-xs font-medium text-gray-900">
                                                            {b.billNumber}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-xs text-gray-600">
                                                            {b.supplierInvoiceNumber || '—'}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-xs text-gray-600">
                                                            {fmtDate(b.billDate)}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-xs text-gray-600">
                                                            <span>{fmtDate(b.dueDate)}</span>
                                                            {b.daysPastDue > 0 && b.paymentStatus !== 'paid' && (
                                                                <span className="block text-[11px] text-red-600 font-medium">
                                                                    {b.daysPastDue}d overdue
                                                                </span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-2.5">
                                                            <Badge variant={billStatusVariant[b.paymentStatus]} size="sm">
                                                                {b.paymentStatus?.replace('_', ' ')}
                                                            </Badge>
                                                        </td>
                                                        <td className="px-4 py-2.5 text-right text-xs text-gray-700">
                                                            {fmt(b.grandTotal)}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-right text-xs text-green-700">
                                                            {fmt(b.amountPaid)}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-right text-xs font-semibold text-gray-900">
                                                            {fmt(b.balanceDue)}
                                                        </td>
                                                        <td className="px-4 py-2.5 text-center">
                                                            <Link
                                                                to={`/bills/${b._id}`}
                                                                onClick={onClose}
                                                                className="inline-flex items-center text-primary-600 hover:text-primary-800"
                                                                title="Open Bill"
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
                                            Once you pay this supplier&apos;s outstanding balance, payment records will appear here.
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
                                                            {p.notes && (
                                                                <span className="block text-[11px] text-gray-400 truncate max-w-[160px]" title={p.notes}>
                                                                    {p.notes}
                                                                </span>
                                                            )}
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
                                                                <span className="text-gray-500">Opening / General Balance</span>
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
                                            <Building2 size={16} className="text-gray-400" /> Basic Information
                                        </h4>
                                        <div className="grid grid-cols-2 gap-2 text-xs">
                                            <span className="text-gray-500">Display Name</span>
                                            <span className="font-medium text-gray-900">{supplier.displayName}</span>
                                            <span className="text-gray-500">Type</span>
                                            <span className="capitalize text-gray-900">{supplier.type}</span>
                                            {supplier.companyName && (
                                                <>
                                                    <span className="text-gray-500">Company Name</span>
                                                    <span className="text-gray-900">{supplier.companyName}</span>
                                                </>
                                            )}
                                            <span className="text-gray-500">Category</span>
                                            <span className="text-gray-900">{categoryLabels[supplier.category] || supplier.category}</span>
                                            <span className="text-gray-500">Status</span>
                                            <span className="capitalize text-gray-900">{supplier.status}</span>
                                            <span className="text-gray-500">Opening Balance</span>
                                            <span className="text-gray-900 font-medium">{fmt(supplier.openingBalance || 0)}</span>
                                            {supplier.taxRegistrationNumber && (
                                                <>
                                                    <span className="text-gray-500">VAT / Tax Reg</span>
                                                    <span className="text-gray-900">{supplier.taxRegistrationNumber}</span>
                                                </>
                                            )}
                                            {supplier.businessRegistrationNumber && (
                                                <>
                                                    <span className="text-gray-500">Business Reg</span>
                                                    <span className="text-gray-900">{supplier.businessRegistrationNumber}</span>
                                                </>
                                            )}
                                        </div>
                                    </div>

                                    {supplier.notes && (
                                        <div className="rounded-lg border border-gray-200 p-4">
                                            <h4 className="font-semibold text-gray-800 mb-2">Notes</h4>
                                            <p className="text-xs text-gray-700 whitespace-pre-line">{supplier.notes}</p>
                                        </div>
                                    )}
                                </div>

                                <div className="space-y-4">
                                    <div className="rounded-lg border border-gray-200 p-4 space-y-2.5">
                                        <h4 className="font-semibold text-gray-800 flex items-center gap-2">
                                            <User size={16} className="text-gray-400" /> Primary Contact
                                        </h4>
                                        <div className="grid grid-cols-2 gap-2 text-xs">
                                            <span className="text-gray-500">Name</span>
                                            <span className="text-gray-900">{supplier.primaryContact?.name || '—'}</span>
                                            <span className="text-gray-500 flex items-center gap-1">
                                                <Mail size={12} /> Email
                                            </span>
                                            <span className="text-gray-900 break-all">{supplier.primaryContact?.email || '—'}</span>
                                            <span className="text-gray-500 flex items-center gap-1">
                                                <Phone size={12} /> Phone
                                            </span>
                                            <span className="text-gray-900">{supplier.primaryContact?.phone || '—'}</span>
                                            <span className="text-gray-500">Mobile</span>
                                            <span className="text-gray-900">{supplier.primaryContact?.mobile || '—'}</span>
                                        </div>
                                    </div>

                                    <div className="rounded-lg border border-gray-200 p-4 space-y-2.5">
                                        <h4 className="font-semibold text-gray-800 flex items-center gap-2">
                                            <MapPin size={16} className="text-gray-400" /> Address
                                        </h4>
                                        {supplier.billingAddress?.line1 || supplier.billingAddress?.line2 || supplier.billingAddress?.city || supplier.billingAddress?.postalCode ? (
                                            <div className="text-xs text-gray-900 space-y-0.5">
                                                {supplier.billingAddress?.line1 && <p>{supplier.billingAddress.line1}</p>}
                                                {supplier.billingAddress?.line2 && <p>{supplier.billingAddress.line2}</p>}
                                                <p>
                                                    {[supplier.billingAddress?.city, supplier.billingAddress?.postalCode]
                                                        .filter(Boolean)
                                                        .join(', ')}
                                                </p>
                                                {supplier.billingAddress?.country && (
                                                    <p className="text-gray-500">{supplier.billingAddress.country}</p>
                                                )}
                                            </div>
                                        ) : (
                                            <p className="text-xs text-gray-400">No address added.</p>
                                        )}
                                    </div>

                                    <div className="rounded-lg border border-gray-200 p-4 space-y-2.5">
                                        <h4 className="font-semibold text-gray-800">Bank Details</h4>
                                        {supplier.bankDetails?.bankName || supplier.bankDetails?.accountNumber ? (
                                            <div className="grid grid-cols-2 gap-2 text-xs">
                                                <span className="text-gray-500">Bank</span>
                                                <span className="text-gray-900">{supplier.bankDetails?.bankName || '—'}</span>
                                                <span className="text-gray-500">Branch</span>
                                                <span className="text-gray-900">{supplier.bankDetails?.branchName || '—'}</span>
                                                <span className="text-gray-500">Account Name</span>
                                                <span className="text-gray-900">{supplier.bankDetails?.accountName || '—'}</span>
                                                <span className="text-gray-500">Account Number</span>
                                                <span className="text-gray-900 font-mono">{supplier.bankDetails?.accountNumber || '—'}</span>
                                                {supplier.bankDetails?.swiftCode && (
                                                    <>
                                                        <span className="text-gray-500">SWIFT Code</span>
                                                        <span className="text-gray-900 font-mono">{supplier.bankDetails.swiftCode}</span>
                                                    </>
                                                )}
                                            </div>
                                        ) : (
                                            <p className="text-xs text-gray-400">No bank details added.</p>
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
