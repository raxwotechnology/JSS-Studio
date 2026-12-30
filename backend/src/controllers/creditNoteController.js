import asyncHandler from 'express-async-handler';
import { customerPhoneConditions, phoneMatch, textMatch } from '../utils/searchFilter.js';
import mongoose from 'mongoose';
import CreditNote from '../models/CreditNote.js';
import Invoice from '../models/Invoice.js';
import Customer from '../models/Customer.js';
import { updateCustomerBalance } from './invoiceController.js';
import { runTransaction } from '../utils/runTransaction.js';
import BankAccount from '../models/BankAccount.js';

/**
 * POST /api/credit-notes — manual credit payment (not from return)
 */
export const createCreditNote = asyncHandler(async (req, res) => {
    const { customerId, amount, reason, description, invoiceId } = req.body;

    const customer = await Customer.findById(customerId);
    if (!customer) { res.status(404); throw new Error('Customer not found'); }

    const cn = new CreditNote({
        customerId: customer._id,
        customerSnapshot: { name: customer.displayName, code: customer.customerCode },
        amount,
        reason: reason || 'other',
        description,
        invoiceId,
        createdBy: req.user._id,
    });
    await cn.save();

    await updateCustomerBalance(customer._id);

    res.status(201).json({ success: true, data: cn });
});

export const getCreditNotes = asyncHandler(async (req, res) => {
    const { customerId, status, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (customerId) filter.customerId = customerId;
    if (status) {
        const statuses = status.split(',').map((s) => s.trim()).filter(Boolean);
        filter.status = statuses.length > 1 ? { $in: statuses } : statuses[0];
    }

    const skip = (Number(page) - 1) * Number(limit);

    const [notes, total] = await Promise.all([
        CreditNote.find(filter)
            .populate('customerId', 'displayName customerCode')
            .populate('customerReturnId', 'rmaNumber')
            .sort({ issueDate: -1 }).skip(skip).limit(Number(limit)),
        CreditNote.countDocuments(filter),
    ]);

    res.json({
        success: true, count: notes.length, total,
        page: Number(page), totalPages: Math.ceil(total / Number(limit)),
        data: notes,
    });
});

/**
 * GET /api/credit-notes/credit-sales — Get credit sales (Naya Potha)
 * Fetches unpaid/partially paid invoices with paymentMethod: 'credit_payment'
 */
export const getCreditSales = asyncHandler(async (req, res) => {
    const { customerId, paymentStatus, search, startDate, endDate, page = 1, limit = 20 } = req.query;
    const filter = {
        paymentStatus: { $in: ['unpaid', 'partially_paid', 'paid', 'overdue'] },
        deletedAt: null,
    };
    if (customerId) filter.customerId = customerId;
    if (paymentStatus) {
        const statuses = paymentStatus.split(',').map((s) => s.trim()).filter(Boolean);
        filter.paymentStatus = statuses.length > 1 ? { $in: statuses } : statuses[0];
    }

    // Date range filter
    if (startDate || endDate) {
        filter.invoiceDate = {};
        if (startDate) filter.invoiceDate.$gte = new Date(startDate);
        if (endDate) filter.invoiceDate.$lte = new Date(`${endDate}T23:59:59.999Z`);
    }

    const andConditions = [
        {
            $or: [
                { paymentMethod: 'credit_payment' },
                { 'paymentTerms.type': 'credit' },
            ],
        },
    ];

    // Search filter (invoice number or customer name)
    if (search) {
        andConditions.push({
            $or: [
                { invoiceNumber: textMatch(search) },
                { 'customerSnapshot.name': textMatch(search) },
                { 'customerSnapshot.phone': phoneMatch(search) },
                ...(await customerPhoneConditions(search)),
            ],
        });
    }

    const queryFilter = { ...filter, $and: andConditions };
    const skip = (Number(page) - 1) * Number(limit);

    const [invoices, total] = await Promise.all([
        Invoice.find(queryFilter)
            .populate('customerId', 'displayName customerCode primaryContact')
            .sort({ invoiceDate: -1 }).skip(skip).limit(Number(limit)),
        Invoice.countDocuments(queryFilter),
    ]);

    res.json({
        success: true, count: invoices.length, total,
        page: Number(page), totalPages: Math.ceil(total / Number(limit)),
        data: invoices,
    });
});

/**
 * POST /api/credit-notes/credit-sales/:invoiceId/payment
 * Record payment against a credit sale invoice
 */
export const recordCreditSalePayment = asyncHandler(async (req, res) => {
    const { amount, paymentMethod, transactionReference, bankAccountId } = req.body;
    const invoiceId = req.params.invoiceId || req.params.id;
    const numericAmount = Number(amount);

    if (!numericAmount || numericAmount <= 0) {
        res.status(400); throw new Error('Payment amount must be greater than 0');
    }

    let invoice = await Invoice.findById(invoiceId);

    if (!invoice) { res.status(404); throw new Error('Invoice not found'); }
    if (invoice.paymentMethod !== 'credit_payment' && invoice.paymentTerms?.type !== 'credit') {
        res.status(400); throw new Error('This is not a credit sale invoice');
    }
    if (invoice.paymentStatus === 'paid') {
        res.status(400); throw new Error('Invoice is already fully paid');
    }
    if (numericAmount > +(invoice.balanceDue + 0.01).toFixed(2)) {
        res.status(400); throw new Error(`Payment amount exceeds balance due (${invoice.balanceDue})`);
    }

    await runTransaction(async (session) => {
        const Payment = (await import('../models/Payment.js')).default;
        const payment = new Payment({
            direction: 'received',
            customerId: invoice.customerId,
            partyName: invoice.customerSnapshot?.name,
            amount: +numericAmount.toFixed(2),
            method: paymentMethod || 'cash',
            bankAccountId: bankAccountId || undefined,
            transactionReference: transactionReference || undefined,
            allocations: [{
                documentType: 'invoice',
                documentId: invoice._id,
                documentNumber: invoice.invoiceNumber,
                amount: +numericAmount.toFixed(2),
            }],
            status: 'cleared',
            receivedBy: req.user._id,
            createdBy: req.user._id,
        });
        await payment.save({ session });

        invoice = await Invoice.findById(invoice._id).session(session);
        invoice.amountPaid = +(invoice.amountPaid + numericAmount).toFixed(2);
        invoice.lastPaymentDate = new Date();
        await invoice.save({ session });

        if (bankAccountId && ['bank_transfer', 'card', 'mobile_wallet'].includes(paymentMethod)) {
            const bankAcc = await BankAccount.findById(bankAccountId).session(session);
            if (bankAcc) {
                bankAcc.currentBalance = +(bankAcc.currentBalance + numericAmount).toFixed(2);
                await bankAcc.save({ session });
            }
        }

        await updateCustomerBalance(invoice.customerId, session);
    });

    res.json({ success: true, message: 'Payment recorded successfully', data: invoice });
});

export const getCreditNoteById = asyncHandler(async (req, res) => {
    const cn = await CreditNote.findById(req.params.id)
        .populate('customerId', 'displayName customerCode')
        .populate('customerReturnId', 'rmaNumber')
        .populate('applications.invoiceId', 'invoiceNumber')
        .populate('applications.appliedBy', 'firstName lastName')
        .populate('createdBy', 'firstName lastName');
    if (!cn) { res.status(404); throw new Error('Credit payment not found'); }
    res.json({ success: true, data: cn });
});

/**
 * POST /api/credit-notes/:id/apply
 * Apply credit payment to an invoice
 */
export const applyCreditNote = asyncHandler(async (req, res) => {
    const { invoiceId, amount } = req.body;
    const cn = await CreditNote.findById(req.params.id);
    if (!cn) { res.status(404); throw new Error('Credit payment not found'); }
    if (cn.status === 'fully_applied' || cn.status === 'cancelled') {
        res.status(400); throw new Error(`Credit payment is ${cn.status}`);
    }
    if (amount > cn.remainingAmount) {
        res.status(400); throw new Error(`Cannot apply more than remaining (${cn.remainingAmount})`);
    }

    const invoice = await Invoice.findById(invoiceId);
    if (!invoice) { res.status(404); throw new Error('Invoice not found'); }
    if (invoice.customerId.toString() !== cn.customerId.toString()) {
        res.status(400); throw new Error('Credit payment and invoice must be for the same customer');
    }
    if (amount > invoice.balanceDue) {
        res.status(400); throw new Error(`Cannot apply more than invoice balance (${invoice.balanceDue})`);
    }

    const session = await mongoose.startSession();

    try {
        await session.withTransaction(async () => {
            cn.applications.push({
                invoiceId: invoice._id,
                invoiceNumber: invoice.invoiceNumber,
                amountApplied: amount,
                appliedBy: req.user._id,
            });
            await cn.save({ session });

            invoice.amountPaid = +(invoice.amountPaid + amount).toFixed(2);
            invoice.lastPaymentDate = new Date();
            await invoice.save({ session });
        });

        await updateCustomerBalance(cn.customerId);

        res.json({ success: true, message: 'Credit applied to invoice', data: cn });
    } finally {
        session.endSession();
    }
});