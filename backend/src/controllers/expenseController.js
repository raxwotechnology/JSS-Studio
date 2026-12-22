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
    const { category, startDate, endDate, page = 1, limit = 20 } = req.query;
    const filter = {};

    if (category) filter.category = category;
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
