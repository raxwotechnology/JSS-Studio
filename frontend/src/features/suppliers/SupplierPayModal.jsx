import { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Banknote, CheckCircle2 } from 'lucide-react';

import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Textarea from '../../components/ui/Textarea';
import Badge from '../../components/ui/Badge';
import api from '../../api/axios';
import { useSupplierOutstanding } from './useSuppliers';
import { useRecordSupplierDebtPayment } from '../payments/usePayments';

const fmt = (n) =>
    new Intl.NumberFormat('en-LK', {
        style: 'currency',
        currency: 'LKR',
        minimumFractionDigits: 2,
    }).format(n || 0);

const methodOptions = [
    { value: 'cash', label: 'Cash' },
    { value: 'bank_transfer', label: 'Bank Transfer' },
    { value: 'cheque', label: 'Cheque' },
    { value: 'card', label: 'Card' },
    { value: 'mobile_wallet', label: 'Mobile Wallet' },
    { value: 'other', label: 'Other' },
];

export default function SupplierPayModal({ isOpen, onClose, supplier, onSuccess }) {
    const supplierId = supplier?._id;
    const { data, isLoading } = useSupplierOutstanding(supplierId, isOpen);
    const { data: bankAccountsData } = useQuery({
        queryKey: ['bank-accounts'],
        queryFn: async () => (await api.get('/bank-accounts')).data,
        enabled: isOpen,
    });

    const payMutation = useRecordSupplierDebtPayment();

    const summary = data?.data?.summary || supplier?.outstandingSummary || {};
    const unpaidBills = data?.data?.unpaidBills || [];
    const totalOutstanding = summary.outstanding ?? supplier?.outstanding ?? 0;
    const bankAccounts = bankAccountsData?.data || [];

    const [amount, setAmount] = useState('');
    const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
    const [method, setMethod] = useState('cash');
    const [bankAccountId, setBankAccountId] = useState('');
    const [bankName, setBankName] = useState('');
    const [transactionReference, setTransactionReference] = useState('');
    const [chequeNumber, setChequeNumber] = useState('');
    const [chequeDate, setChequeDate] = useState('');
    const [notes, setNotes] = useState('');

    useEffect(() => {
        if (isOpen) {
            setAmount('');
            setPaymentDate(new Date().toISOString().split('T')[0]);
            setMethod('cash');
            setBankAccountId('');
            setBankName('');
            setTransactionReference('');
            setChequeNumber('');
            setChequeDate('');
            setNotes('');
        }
    }, [isOpen, supplierId]);

    // Sort oldest first for FIFO preview (matches backend)
    const fifoPreview = useMemo(() => {
        const payAmt = Number(amount || 0);
        if (payAmt <= 0) return { bills: [], towardOpening: 0 };

        const sorted = [...unpaidBills].sort(
            (a, b) => new Date(a.billDate || a.createdAt) - new Date(b.billDate || b.createdAt)
        );

        let remaining = payAmt;
        const bills = [];
        for (const bill of sorted) {
            if (remaining <= 0) break;
            const alloc = Math.min(remaining, Number(bill.balanceDue || 0));
            if (alloc > 0) {
                bills.push({
                    billNumber: bill.billNumber,
                    balanceDue: bill.balanceDue,
                    allocated: +alloc.toFixed(2),
                });
                remaining = +(remaining - alloc).toFixed(2);
            }
        }

        return { bills, towardOpening: remaining };
    }, [amount, unpaidBills]);

    const handlePayFull = () => {
        if (totalOutstanding > 0) {
            setAmount(String(+totalOutstanding.toFixed(2)));
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const numericAmount = Number(amount);

        if (!numericAmount || numericAmount <= 0) {
            toast.error('Please enter a valid payment amount');
            return;
        }
        if (numericAmount > +(totalOutstanding + 0.01).toFixed(2)) {
            toast.error(`Amount cannot exceed outstanding balance (${fmt(totalOutstanding)})`);
            return;
        }
        if (method === 'cheque' && !chequeNumber.trim()) {
            toast.error('Please enter the cheque number');
            return;
        }

        try {
            const res = await payMutation.mutateAsync({
                supplierId,
                amount: numericAmount,
                method,
                paymentDate,
                bankAccountId: bankAccountId || undefined,
                bankName: bankName || undefined,
                transactionReference: transactionReference || undefined,
                chequeNumber: method === 'cheque' ? chequeNumber.trim() : undefined,
                chequeDate: method === 'cheque' && chequeDate ? chequeDate : undefined,
                notes: notes || undefined,
            });
            if (onSuccess) {
                onSuccess(res.data);
            } else {
                onClose();
            }
        } catch { }
    };

    const bankOptions = bankAccounts.map((a) => ({
        value: a._id,
        label: `${a.accountName} (${a.bankName}) — ${fmt(a.currentBalance)}`,
    }));

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={`Pay Outstanding — ${supplier?.displayName || ''}`}
            size="lg"
        >
            <form onSubmit={handleSubmit}>
                <div className="p-6 space-y-5">
                    {/* Outstanding Summary Banner */}
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-amber-700">
                                Total Outstanding Balance
                            </p>
                            <p className="text-2xl font-bold text-amber-900 mt-0.5">
                                {isLoading ? 'Loading...' : fmt(totalOutstanding)}
                            </p>
                            {!isLoading && (summary.billBalanceDue > 0 || summary.openingBalance > 0) && (
                                <p className="text-xs text-amber-700 mt-1">
                                    {summary.billBalanceDue > 0 && `Bills Due: ${fmt(summary.billBalanceDue)}`}
                                    {summary.billBalanceDue > 0 && summary.openingBalance > 0 && ' • '}
                                    {summary.openingBalance > 0 && `Opening Balance: ${fmt(summary.openingBalance)}`}
                                    {summary.unallocatedPaid > 0 && ` • Previously Paid (Unallocated): -${fmt(summary.unallocatedPaid)}`}
                                </p>
                            )}
                        </div>
                        {totalOutstanding > 0 && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handlePayFull}
                            >
                                Pay Full Amount
                            </Button>
                        )}
                    </div>

                    {!isLoading && totalOutstanding <= 0 ? (
                        <div className="py-8 text-center text-green-700">
                            <CheckCircle2 className="mx-auto mb-2" size={32} />
                            <p className="font-medium">No outstanding balance for this supplier.</p>
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Input
                                    label="Payment Amount (LKR)"
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    max={totalOutstanding || undefined}
                                    required
                                    placeholder="0.00"
                                    value={amount}
                                    onChange={(e) => setAmount(e.target.value)}
                                />
                                <Input
                                    label="Payment Date"
                                    type="date"
                                    required
                                    value={paymentDate}
                                    onChange={(e) => setPaymentDate(e.target.value)}
                                />
                            </div>

                            <Select
                                label="Payment Method"
                                required
                                options={methodOptions}
                                value={method}
                                onChange={(e) => setMethod(e.target.value)}
                            />

                            {method === 'cheque' && (
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <Input
                                        label="Cheque Number"
                                        required
                                        value={chequeNumber}
                                        onChange={(e) => setChequeNumber(e.target.value)}
                                    />
                                    <Input
                                        label="Cheque Date"
                                        type="date"
                                        value={chequeDate}
                                        onChange={(e) => setChequeDate(e.target.value)}
                                    />
                                    <Input
                                        label="Bank Name"
                                        value={bankName}
                                        onChange={(e) => setBankName(e.target.value)}
                                    />
                                </div>
                            )}

                            {(method === 'bank_transfer' || method === 'card' || method === 'mobile_wallet') && (
                                <div className="space-y-4">
                                    {bankOptions.length > 0 && (
                                        <Select
                                            label="Bank Account (optional)"
                                            placeholder="Select account to deduct balance..."
                                            options={bankOptions}
                                            value={bankAccountId}
                                            onChange={(e) => setBankAccountId(e.target.value)}
                                        />
                                    )}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <Input
                                            label="Bank Name (optional)"
                                            value={bankName}
                                            onChange={(e) => setBankName(e.target.value)}
                                        />
                                        <Input
                                            label="Transaction Reference (optional)"
                                            value={transactionReference}
                                            onChange={(e) => setTransactionReference(e.target.value)}
                                        />
                                    </div>
                                </div>
                            )}

                            <Textarea
                                label="Notes (optional)"
                                rows={2}
                                placeholder="e.g. Partial settlement / Receipt ref..."
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                            />

                            {/* FIFO Allocation Preview */}
                            {(fifoPreview.bills.length > 0 || fifoPreview.towardOpening > 0) && (
                                <div className="rounded-lg border border-gray-200 bg-gray-50 p-3.5">
                                    <p className="text-xs font-semibold text-gray-700 mb-2">
                                        Allocation Preview (Oldest bills settled first)
                                    </p>
                                    <div className="space-y-1.5 text-xs">
                                        {fifoPreview.bills.map((b) => (
                                            <div key={b.billNumber} className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <Badge variant="info" size="sm">{b.billNumber}</Badge>
                                                    <span className="text-gray-500">Due: {fmt(b.balanceDue)}</span>
                                                </div>
                                                <span className="font-medium text-gray-900">{fmt(b.allocated)}</span>
                                            </div>
                                        ))}
                                        {fifoPreview.towardOpening > 0 && (
                                            <div className="flex items-center justify-between pt-1 border-t border-gray-200">
                                                <span className="text-gray-600">Applied to Opening / Supplier Balance</span>
                                                <span className="font-medium text-gray-900">{fmt(fifoPreview.towardOpening)}</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>

                <div className="flex justify-end items-center gap-2 px-6 py-4 border-t border-gray-200 bg-gray-50">
                    <Button variant="outline" type="button" onClick={onClose} disabled={payMutation.isPending}>
                        Cancel
                    </Button>
                    {totalOutstanding > 0 && (
                        <Button type="submit" variant="primary" loading={payMutation.isPending}>
                            <Banknote size={16} className="mr-1.5" /> Record Payment
                        </Button>
                    )}
                </div>
            </form>
        </Modal>
    );
}
