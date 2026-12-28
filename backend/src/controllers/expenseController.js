import asyncHandler from 'express-async-handler';
import Expense from '../models/Expense.js';
import PosSession from '../models/PosSession.js';
import BankAccount from '../models/BankAccount.js';

export const createExpense = asyncHandler(async (req, res) => {
    const payload = { ...req.body, createdBy: req.user._id };
    if (!payload.bankAccountId) delete payload.bankAccountId;
    if (!payload.chequeDate) delete payload.chequeDate;
    if (!payload.bankName) delete payload.bankName;
    if (!payload.chequeNumber) delete payload.chequeNumber;
    if (!payload.reference) delete payload.reference;

    const expense = new Expense(payload);

    let bankAccount = null;
    if (expense.bankAccountId) {
        bankAccount = await BankAccount.findById(expense.bankAccountId);
    } else if (['card', 'bank_transfer', 'cheque'].includes(expense.paymentMethod)) {
        bankAccount = await BankAccount.findOne({ category: 'payment', isActive: true });
    }

    if (bankAccount) {
        expense.bankAccountId = bankAccount._id;
        bankAccount.currentBalance = +(bankAccount.currentBalance - Number(expense.amount || 0)).toFixed(2);
        await bankAccount.save();
    }

    if (expense.paymentMethod === 'cash') {
        // Find active POS session for this user to deduct cash
        const activeSession = await PosSession.findOne({ userId: req.user._id, status: 'open' });
        if (activeSession) {
            expense.posSessionId = activeSession._id;
            activeSession.cashExpenses = +(Number(activeSession.cashExpenses || 0) + Number(expense.amount || 0)).toFixed(2);
            await activeSession.save();
        }
    }

    await expense.save();
    const populated = await Expense.findById(expense._id)
        .populate('createdBy', 'firstName lastName')
        .populate('bankAccountId', 'accountName bankName accountNumber');
    res.status(201).json({ success: true, data: populated });
});

export const getExpenses = asyncHandler(async (req, res) => {
    const { category, paymentMethod, startDate, endDate, page = 1, limit = 20 } = req.query;
    const filter = {};

    if (category) filter.category = category;
    if (paymentMethod) filter.paymentMethod = paymentMethod;
    if (startDate || endDate) {
        filter.date = {};
        if (startDate) filter.date.$gte = new Date(startDate);
        if (endDate) filter.date.$lte = new Date(endDate);
    }

    const skip = (Number(page) - 1) * Number(limit);
    const [expenses, total] = await Promise.all([
        Expense.find(filter)
            .sort({ date: -1, createdAt: -1 })
            .skip(skip)
            .limit(Number(limit))
            .populate('createdBy', 'firstName lastName')
            .populate('bankAccountId', 'accountName bankName accountNumber'),
        Expense.countDocuments(filter),
    ]);

    res.json({
        success: true,
        count: expenses.length,
        total,
        page: Number(page),
        totalPages: Math.ceil(total / Number(limit)),
        data: expenses
    });
});

export const updateExpense = asyncHandler(async (req, res) => {
    const expense = await Expense.findById(req.params.id);
    if (!expense) { res.status(404); throw new Error('Expense not found'); }

    // 1. Reverse previous bank balance / cash register impact
    if (expense.bankAccountId) {
        const oldBank = await BankAccount.findById(expense.bankAccountId);
        if (oldBank) {
            oldBank.currentBalance = +(oldBank.currentBalance + Number(expense.amount || 0)).toFixed(2);
            await oldBank.save();
        }
    }
    if (expense.paymentMethod === 'cash' && expense.posSessionId) {
        const oldSession = await PosSession.findById(expense.posSessionId);
        if (oldSession && oldSession.status === 'open') {
            oldSession.cashExpenses = Math.max(
                0,
                +(Number(oldSession.cashExpenses || 0) - Number(expense.amount || 0)).toFixed(2)
            );
            await oldSession.save();
        }
    }

    // 2. Update fields
    const payload = { ...req.body };
    expense.date = payload.date ? new Date(payload.date) : expense.date;
    if (payload.category !== undefined) expense.category = payload.category;
    if (payload.amount !== undefined) expense.amount = Number(payload.amount);
    if (payload.paymentMethod !== undefined) expense.paymentMethod = payload.paymentMethod;
    expense.description = payload.description ?? expense.description;
    expense.reference = payload.reference || undefined;
    expense.bankName = payload.bankName || undefined;
    expense.chequeNumber = payload.paymentMethod === 'cheque' ? (payload.chequeNumber || undefined) : undefined;
    expense.chequeDate = payload.paymentMethod === 'cheque' && payload.chequeDate ? new Date(payload.chequeDate) : undefined;
    expense.bankAccountId = undefined;
    expense.posSessionId = undefined;

    // 3. Re-apply bank balance / cash register impact
    if (['card', 'bank_transfer', 'cheque'].includes(expense.paymentMethod)) {
        let newBank = null;
        if (payload.bankAccountId) {
            newBank = await BankAccount.findById(payload.bankAccountId);
        } else {
            newBank = await BankAccount.findOne({ category: 'payment', isActive: true });
        }
        if (newBank) {
            expense.bankAccountId = newBank._id;
            newBank.currentBalance = +(newBank.currentBalance - Number(expense.amount || 0)).toFixed(2);
            await newBank.save();
        }
    } else if (expense.paymentMethod === 'cash') {
        const activeSession = await PosSession.findOne({ userId: req.user._id, status: 'open' });
        if (activeSession) {
            expense.posSessionId = activeSession._id;
            activeSession.cashExpenses = +(Number(activeSession.cashExpenses || 0) + Number(expense.amount || 0)).toFixed(2);
            await activeSession.save();
        }
    }

    await expense.save();
    const populated = await Expense.findById(expense._id)
        .populate('createdBy', 'firstName lastName')
        .populate('bankAccountId', 'accountName bankName accountNumber');
    res.json({ success: true, data: populated });
});

export const deleteExpense = asyncHandler(async (req, res) => {
    const expense = await Expense.findById(req.params.id);
    if (!expense) { res.status(404); throw new Error('Expense not found'); }

    if (expense.bankAccountId) {
        const bankAcc = await BankAccount.findById(expense.bankAccountId);
        if (bankAcc) {
            bankAcc.currentBalance = +(bankAcc.currentBalance + expense.amount).toFixed(2);
            await bankAcc.save();
        }
    }

    if (expense.paymentMethod === 'cash' && expense.posSessionId) {
        const session = await PosSession.findById(expense.posSessionId);
        if (session && session.status === 'open') {
            session.cashExpenses -= expense.amount;
            await session.save();
        }
    }

    expense.deletedAt = new Date();
    await expense.save();

    res.json({ success: true, message: 'Expense deleted' });
});

export const getExpenseCategories = asyncHandler(async (req, res) => {
    const categories = await Expense.distinct('category', { deletedAt: null });
    res.json({ success: true, data: categories.filter(Boolean).sort() });
});
