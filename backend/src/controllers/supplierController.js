import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import Supplier from '../models/Supplier.js';
import Bill from '../models/Bill.js';
import Payment from '../models/Payment.js';
import { updateBillAging } from './billController.js';

const buildEmptySummary = (openingBalance = 0) => ({
    openingBalance: +Number(openingBalance || 0).toFixed(2),
    totalBilled: 0,
    billBalanceDue: 0,
    totalPaid: 0,
    unallocatedPaid: 0,
    outstanding: +Number(openingBalance || 0).toFixed(2),
    advanceCredit: 0,
    unpaidBillsCount: 0,
    overdueBillsCount: 0,
    overdueAmount: 0,
    isOverdue: false,
});

const computeSummary = (openingBalance, billStats, payStats) => {
    const opening = +(Number(openingBalance || 0)).toFixed(2);
    const totalBilled = +(Number(billStats?.totalBilled || 0)).toFixed(2);
    const billBalanceDue = +(Number(billStats?.balanceDue || 0)).toFixed(2);
    const totalPaid = +(Number(payStats?.totalPaid || 0)).toFixed(2);
    const unallocatedPaid = +(Number(payStats?.unallocatedPaid || 0)).toFixed(2);
    const grossOutstanding = +(opening + billBalanceDue).toFixed(2);
    const outstanding = +Math.max(0, grossOutstanding - unallocatedPaid).toFixed(2);
    const advanceCredit = +Math.max(0, unallocatedPaid - grossOutstanding).toFixed(2);
    const unpaidBillsCount = billStats?.unpaidCount || 0;
    const overdueBillsCount = billStats?.overdueCount || 0;
    const overdueAmount = +(Number(billStats?.overdueAmount || 0)).toFixed(2);

    return {
        openingBalance: opening,
        totalBilled,
        billBalanceDue,
        totalPaid,
        unallocatedPaid,
        outstanding,
        advanceCredit,
        unpaidBillsCount,
        overdueBillsCount,
        overdueAmount,
        isOverdue: overdueBillsCount > 0,
    };
};

export const createSupplier = asyncHandler(async (req, res) => {
    const payload = { ...req.body, createdBy: req.user._id };
    const supplier = await Supplier.create(payload);
    res.status(201).json({ success: true, data: supplier });
});

export const getSuppliers = asyncHandler(async (req, res) => {
    await updateBillAging();

    const {
        search, category, status,
        page = 1, limit = 20,
        sortBy = 'createdAt', sortOrder = 'desc',
    } = req.query;

    const filter = {};

    if (search) {
        filter.$or = [
            { displayName: { $regex: search, $options: 'i' } },
            { companyName: { $regex: search, $options: 'i' } },
            { supplierCode: { $regex: search, $options: 'i' } },
            { 'primaryContact.phone': { $regex: search, $options: 'i' } },
            { 'primaryContact.mobile': { $regex: search, $options: 'i' } },
            { 'primaryContact.email': { $regex: search, $options: 'i' } },
            { 'primaryContact.name': { $regex: search, $options: 'i' } },
        ];
    }
    if (category) filter.category = category;
    if (status) filter.status = status;

    const skip = (Number(page) - 1) * Number(limit);
    const sortObj = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

    const [suppliers, total] = await Promise.all([
        Supplier.find(filter).sort(sortObj).skip(skip).limit(Number(limit)),
        Supplier.countDocuments(filter),
    ]);

    const supplierIds = suppliers.map((s) => s._id);

    const [billAgg, paymentAgg] = supplierIds.length > 0
        ? await Promise.all([
            Bill.aggregate([
                {
                    $match: {
                        supplierId: { $in: supplierIds },
                        deletedAt: null,
                        status: { $ne: 'cancelled' },
                        paymentStatus: { $ne: 'cancelled' },
                    },
                },
                {
                    $group: {
                        _id: '$supplierId',
                        totalBilled: { $sum: '$grandTotal' },
                        balanceDue: {
                            $sum: {
                                $cond: [
                                    { $in: ['$paymentStatus', ['unpaid', 'partially_paid', 'overdue']] },
                                    '$balanceDue',
                                    0,
                                ],
                            },
                        },
                        unpaidCount: {
                            $sum: {
                                $cond: [
                                    { $in: ['$paymentStatus', ['unpaid', 'partially_paid', 'overdue']] },
                                    1,
                                    0,
                                ],
                            },
                        },
                        overdueCount: {
                            $sum: {
                                $cond: [{ $eq: ['$paymentStatus', 'overdue'] }, 1, 0],
                            },
                        },
                        overdueAmount: {
                            $sum: {
                                $cond: [{ $eq: ['$paymentStatus', 'overdue'] }, '$balanceDue', 0],
                            },
                        },
                    },
                },
            ]),
            Payment.aggregate([
                {
                    $match: {
                        supplierId: { $in: supplierIds },
                        direction: 'paid',
                        deletedAt: null,
                        status: { $nin: ['cancelled', 'bounced'] },
                    },
                },
                {
                    $group: {
                        _id: '$supplierId',
                        totalPaid: { $sum: '$amount' },
                        unallocatedPaid: { $sum: '$unallocatedAmount' },
                    },
                },
            ]),
        ])
        : [[], []];

    const billMap = new Map(billAgg.map((b) => [String(b._id), b]));
    const payMap = new Map(paymentAgg.map((p) => [String(p._id), p]));

    const enriched = suppliers.map((s) => {
        const obj = s.toObject();
        const sid = String(s._id);
        const summary = computeSummary(s.openingBalance || 0, billMap.get(sid), payMap.get(sid));
        return {
            ...obj,
            outstanding: summary.outstanding,
            outstandingSummary: summary,
        };
    });

    res.json({
        success: true,
        count: enriched.length,
        total,
        page: Number(page),
        totalPages: Math.ceil(total / Number(limit)),
        data: enriched,
    });
});

export const getSupplierById = asyncHandler(async (req, res) => {
    const supplier = await Supplier.findById(req.params.id)
        .populate('createdBy', 'firstName lastName')
        .populate('updatedBy', 'firstName lastName');
    if (!supplier) { res.status(404); throw new Error('Supplier not found'); }
    res.json({ success: true, data: supplier });
});

export const getSupplierOutstanding = asyncHandler(async (req, res) => {
    await updateBillAging();

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400);
        throw new Error('Invalid supplier ID');
    }

    const supplier = await Supplier.findById(id)
        .populate('createdBy', 'firstName lastName')
        .populate('updatedBy', 'firstName lastName');
    if (!supplier) { res.status(404); throw new Error('Supplier not found'); }

    const [bills, payments] = await Promise.all([
        Bill.find({
            supplierId: supplier._id,
            status: { $ne: 'cancelled' },
            paymentStatus: { $ne: 'cancelled' },
        })
            .sort({ billDate: -1, createdAt: -1 }),
        Payment.find({
            supplierId: supplier._id,
            direction: 'paid',
        })
            .populate('receivedBy', 'firstName lastName')
            .populate('createdBy', 'firstName lastName')
            .populate('bankAccountId', 'accountName bankName')
            .sort({ paymentDate: -1, createdAt: -1 }),
    ]);

    const unpaidBills = bills.filter((b) =>
        ['unpaid', 'partially_paid', 'overdue'].includes(b.paymentStatus) && b.balanceDue > 0
    );

    const activePayments = payments.filter((p) => !['cancelled', 'bounced'].includes(p.status));

    const billStats = {
        totalBilled: bills.reduce((s, b) => s + (b.grandTotal || 0), 0),
        balanceDue: unpaidBills.reduce((s, b) => s + (b.balanceDue || 0), 0),
        unpaidCount: unpaidBills.length,
        overdueCount: unpaidBills.filter((b) => b.paymentStatus === 'overdue').length,
        overdueAmount: unpaidBills
            .filter((b) => b.paymentStatus === 'overdue')
            .reduce((s, b) => s + (b.balanceDue || 0), 0),
    };

    const payStats = {
        totalPaid: activePayments.reduce((s, p) => s + (p.amount || 0), 0),
        unallocatedPaid: activePayments.reduce((s, p) => s + (p.unallocatedAmount || 0), 0),
    };

    const agingBuckets = { current: 0, '1_30': 0, '31_60': 0, '61_90': 0, '91_plus': 0 };
    unpaidBills.forEach((b) => {
        const key = b.agingBucket in agingBuckets ? b.agingBucket : 'current';
        agingBuckets[key] = +(agingBuckets[key] + (b.balanceDue || 0)).toFixed(2);
    });

    const summary = {
        ...(supplier ? computeSummary(supplier.openingBalance || 0, billStats, payStats) : buildEmptySummary(0)),
        agingBuckets,
    };

    res.json({
        success: true,
        data: {
            supplier,
            summary,
            unpaidBills,
            bills,
            payments,
        },
    });
});

export const updateSupplier = asyncHandler(async (req, res) => {
    const supplier = await Supplier.findByIdAndUpdate(
        req.params.id,
        { ...req.body, updatedBy: req.user._id },
        { new: true, runValidators: true }
    );
    if (!supplier) { res.status(404); throw new Error('Supplier not found'); }
    res.json({ success: true, data: supplier });
});

export const deleteSupplier = asyncHandler(async (req, res) => {
    const supplier = await Supplier.findById(req.params.id);
    if (!supplier) { res.status(404); throw new Error('Supplier not found'); }
    supplier.deletedAt = new Date();
    supplier.status = 'inactive';
    await supplier.save();
    res.json({ success: true, message: 'Supplier deleted' });
});