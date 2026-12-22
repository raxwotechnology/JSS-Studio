import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import BankAccount from '../models/BankAccount.js';
import Payment from '../models/Payment.js';
import Expense from '../models/Expense.js';
import FundTransfer from '../models/FundTransfer.js';

export const createBankAccount = asyncHandler(async (req, res) => {
    const account = await BankAccount.create({ ...req.body, createdBy: req.user._id });
    res.status(201).json({ success: true, data: account });
});

export const getBankAccounts = asyncHandler(async (req, res) => {
    const { category, isActive } = req.query;
    const filter = {};
    if (category) filter.category = category;
    if (isActive) filter.isActive = isActive === 'true';

    const accounts = await BankAccount.find(filter).sort({ accountName: 1 });
    res.json({ success: true, data: accounts });
});

export const updateBankAccount = asyncHandler(async (req, res) => {
    const account = await BankAccount.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!account) { res.status(404); throw new Error('Account not found'); }
    res.json({ success: true, data: account });
});

export const deleteBankAccount = asyncHandler(async (req, res) => {
    const account = await BankAccount.findById(req.params.id);
    if (!account) { res.status(404); throw new Error('Account not found'); }
    
    // Check if account has transactions before deleting? 
    // For now, soft delete or just delete.
    await account.deleteOne();
    res.json({ success: true, message: 'Account deleted' });
});

export const getBankAccountById = asyncHandler(async (req, res) => {
    const account = await BankAccount.findById(req.params.id);
    if (!account) { res.status(404); throw new Error('Account not found'); }
    res.json({ success: true, data: account });
});

export const getBankAccountTransactions = asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400);
        throw new Error('Invalid bank account ID');
    }

    const account = await BankAccount.findById(id);
    if (!account) {
        res.status(404);
        throw new Error('Bank account not found');
    }

    const { type, startDate, endDate } = req.query;
    const fromDate = startDate ? new Date(startDate) : null;
    const toDate = endDate ? new Date(`${endDate}T23:59:59.999Z`) : null;

    const buildDateMatch = (field) => {
        if (!fromDate && !toDate) return {};
        const range = {};
        if (fromDate && !Number.isNaN(fromDate.getTime())) range.$gte = fromDate;
        if (toDate && !Number.isNaN(toDate.getTime())) range.$lte = toDate;
        return Object.keys(range).length > 0 ? { [field]: range } : {};
    };

    const [payments, expenses, transfers] = await Promise.all([
        Payment.find({
            bankAccountId: account._id,
            ...buildDateMatch('paymentDate'),
        }).sort({ paymentDate: -1, createdAt: -1 }),
        Expense.find({
            bankAccountId: account._id,
            ...buildDateMatch('date'),
        }).sort({ date: -1, createdAt: -1 }),
        FundTransfer.find({
            $or: [{ fromBankAccountId: account._id }, { toBankAccountId: account._id }],
            ...buildDateMatch('transferDate'),
        })
            .populate('fromBankAccountId', 'accountName bankName accountNumber')
            .populate('toBankAccountId', 'accountName bankName accountNumber')
            .sort({ transferDate: -1, createdAt: -1 }),
    ]);

    const txns = [];

    payments.forEach((p) => {
        const isIn = p.direction === 'received';
        const isVoid = ['cancelled', 'bounced'].includes(p.status);
        txns.push({
            _id: `pay-${p._id}`,
            recordId: p._id,
            date: p.paymentDate || p.createdAt,
            createdAt: p.createdAt,
            reference: p.paymentNumber || '—',
            source: isIn ? 'Customer Payment' : 'Supplier Payment',
            category: isIn ? 'payment_in' : 'payment_out',
            direction: isIn ? 'in' : 'out',
            party: p.partyName || (isIn ? 'Customer' : 'Supplier'),
            method: p.method || '—',
            details: p.chequeNumber
                ? `Cheque: ${p.chequeNumber}`
                : p.transactionReference || p.notes || '',
            status: p.status || 'confirmed',
            amount: Number(p.amount || 0),
            countsInTotals: !isVoid,
        });
    });

    expenses.forEach((e) => {
        const isVoid = e.status === 'cancelled';
        txns.push({
            _id: `exp-${e._id}`,
            recordId: e._id,
            date: e.date || e.createdAt,
            createdAt: e.createdAt,
            reference: e.expenseNumber || '—',
            source: 'Expense',
            category: 'expense',
            direction: 'out',
            party: e.category || 'Expense',
            method: e.paymentMethod || '—',
            details: e.chequeNumber
                ? `Cheque: ${e.chequeNumber}${e.description ? ` • ${e.description}` : ''}`
                : e.description || e.reference || '',
            status: e.status || 'paid',
            amount: Number(e.amount || 0),
            countsInTotals: !isVoid,
        });
    });

    transfers.forEach((t) => {
        const isOut = String(t.fromBankAccountId?._id || t.fromBankAccountId) === String(account._id);
        const isVoid = t.status === 'cancelled';
        const counterparty = isOut ? t.toBankAccountId : t.fromBankAccountId;
        txns.push({
            _id: `trf-${t._id}-${isOut ? 'out' : 'in'}`,
            recordId: t._id,
            date: t.transferDate || t.createdAt,
            createdAt: t.createdAt,
            reference: t.transferNumber || '—',
            source: isOut ? 'Transfer Out' : 'Transfer In',
            category: isOut ? 'transfer_out' : 'transfer_in',
            direction: isOut ? 'out' : 'in',
            party: counterparty?.accountName
                ? `${isOut ? 'To' : 'From'}: ${counterparty.accountName} (${counterparty.bankName || ''})`
                : isOut
                ? 'To Another Account'
                : 'From Another Account',
            method: 'transfer',
            details: t.reference || t.notes || '',
            status: t.status || 'completed',
            amount: Number(t.amount || 0),
            countsInTotals: !isVoid,
        });
    });

    const filtered = type === 'in' || type === 'out'
        ? txns.filter((t) => t.direction === type)
        : txns;

    filtered.sort((a, b) => {
        const da = new Date(a.date).getTime() - new Date(b.date).getTime();
        if (da !== 0) return -da;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    const totalIn = +txns
        .filter((t) => t.direction === 'in' && t.countsInTotals)
        .reduce((s, t) => s + t.amount, 0)
        .toFixed(2);
    const totalOut = +txns
        .filter((t) => t.direction === 'out' && t.countsInTotals)
        .reduce((s, t) => s + t.amount, 0)
        .toFixed(2);

    res.json({
        success: true,
        data: {
            account,
            summary: {
                currentBalance: account.currentBalance || 0,
                totalIn,
                totalOut,
                netFlow: +(totalIn - totalOut).toFixed(2),
                transactionCount: filtered.length,
            },
            transactions: filtered,
        },
    });
});
