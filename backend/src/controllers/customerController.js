import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import Customer from '../models/Customer.js';
import Invoice from '../models/Invoice.js';
import Payment from '../models/Payment.js';
import SalesOrder from '../models/SalesOrder.js';

const getLatestDate = (...dates) => {
    let latest = null;
    for (const d of dates) {
        if (!d) continue;
        const dt = new Date(d);
        if (Number.isNaN(dt.getTime())) continue;
        if (!latest || dt > latest) latest = dt;
    }
    return latest;
};

export const createCustomer = asyncHandler(async (req, res) => {
    // Clean up empty string ID fields
    const payload = { ...req.body, createdBy: req.user._id };
    if (!payload.customerGroupId) delete payload.customerGroupId;
    if (!payload.assignedSalesRep) delete payload.assignedSalesRep;
    if (!payload.branchId) delete payload.branchId;

    const customer = await Customer.create(payload);
    const populated = await Customer.findById(customer._id)
        .populate('customerGroupId', 'name code color')
        .populate('assignedSalesRep', 'firstName lastName')
        .populate('branchId', 'name warehouseCode');
    res.status(201).json({ success: true, data: populated });
});

export const getCustomers = asyncHandler(async (req, res) => {
    const {
        search, customerGroupId, status, assignedSalesRep,
        branchId, customerType, paymentTermsType, hasOutstanding, city,
        onCreditHold, isOverdue,
        page = 1, limit = 20,
        sortBy = 'createdAt', sortOrder = 'desc',
    } = req.query;

    const filter = {};

    if (search) {
        filter.$or = [
            { displayName: { $regex: search, $options: 'i' } },
            { companyName: { $regex: search, $options: 'i' } },
            { customerCode: { $regex: search, $options: 'i' } },
            { 'primaryContact.phone': { $regex: search, $options: 'i' } },
            { 'primaryContact.mobile': { $regex: search, $options: 'i' } },
            { 'primaryContact.email': { $regex: search, $options: 'i' } },
        ];
    }
    if (customerGroupId) filter.customerGroupId = customerGroupId;
    if (status) filter.status = status;
    if (assignedSalesRep) filter.assignedSalesRep = assignedSalesRep;
    if (branchId) filter.branchId = branchId;
    if (customerType) filter.customerType = customerType;
    if (paymentTermsType) filter['paymentTerms.type'] = paymentTermsType;
    if (city) filter['billingAddress.city'] = { $regex: city, $options: 'i' };
    if (hasOutstanding === 'true') filter['creditStatus.currentBalance'] = { $gt: 0 };
    if (hasOutstanding === 'false') {
        filter.$and = [
            ...(filter.$and || []),
            {
                $or: [
                    { 'creditStatus.currentBalance': { $lte: 0 } },
                    { 'creditStatus.currentBalance': { $exists: false } },
                ],
            },
        ];
    }
    if (onCreditHold !== undefined && onCreditHold !== '') filter['creditStatus.onCreditHold'] = onCreditHold === 'true';
    if (isOverdue !== undefined && isOverdue !== '') filter['creditStatus.isOverdue'] = isOverdue === 'true';

    const skip = (Number(page) - 1) * Number(limit);
    const sortObj = { [sortBy]: sortOrder === 'asc' ? 1 : -1 };

    const [customers, total] = await Promise.all([
        Customer.find(filter)
            .populate('customerGroupId', 'name code color')
            .populate('assignedSalesRep', 'firstName lastName')
            .populate('branchId', 'name warehouseCode')
            .sort(sortObj)
            .skip(skip)
            .limit(Number(limit)),
        Customer.countDocuments(filter),
    ]);

    let enrichedCustomers = customers;
    if (customers.length > 0) {
        const customerIds = customers.map((c) => c._id);
        const [lastInvoices, lastOrders, lastPayments] = await Promise.all([
            Invoice.aggregate([
                {
                    $match: {
                        customerId: { $in: customerIds },
                        deletedAt: null,
                        status: { $ne: 'cancelled' },
                        paymentStatus: { $ne: 'cancelled' },
                    },
                },
                { $group: { _id: '$customerId', lastDate: { $max: '$invoiceDate' } } },
            ]),
            SalesOrder.aggregate([
                {
                    $match: {
                        customerId: { $in: customerIds },
                        deletedAt: null,
                        status: { $ne: 'cancelled' },
                    },
                },
                { $group: { _id: '$customerId', lastDate: { $max: '$orderDate' } } },
            ]),
            Payment.aggregate([
                {
                    $match: {
                        customerId: { $in: customerIds },
                        direction: 'received',
                        deletedAt: null,
                        status: { $nin: ['cancelled', 'bounced'] },
                    },
                },
                { $group: { _id: '$customerId', lastDate: { $max: '$paymentDate' } } },
            ]),
        ]);

        const invoiceMap = new Map(lastInvoices.map((r) => [String(r._id), r.lastDate]));
        const orderMap = new Map(lastOrders.map((r) => [String(r._id), r.lastDate]));
        const paymentMap = new Map(lastPayments.map((r) => [String(r._id), r.lastDate]));

        enrichedCustomers = customers.map((c) => {
            const obj = c.toObject();
            const key = String(c._id);
            const lastVisit = getLatestDate(
                invoiceMap.get(key),
                orderMap.get(key),
                paymentMap.get(key),
                obj.analytics?.lastOrderDate,
                obj.analytics?.lastPaymentDate
            );
            return { ...obj, lastVisit };
        });
    }

    res.json({
        success: true,
        count: enrichedCustomers.length,
        total,
        page: Number(page),
        totalPages: Math.ceil(total / Number(limit)),
        data: enrichedCustomers,
    });
});

export const getCustomerById = asyncHandler(async (req, res) => {
    const customer = await Customer.findById(req.params.id)
        .populate('customerGroupId', 'name code color defaultDiscountPercent')
        .populate('assignedSalesRep', 'firstName lastName email phone')
        .populate('branchId', 'name warehouseCode')
        .populate('createdBy', 'firstName lastName')
        .populate('updatedBy', 'firstName lastName');

    if (!customer) { res.status(404); throw new Error('Customer not found'); }
    res.json({ success: true, data: customer });
});

export const getCustomerOutstanding = asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
        res.status(400);
        throw new Error('Invalid customer ID');
    }

    const customer = await Customer.findById(id)
        .populate('customerGroupId', 'name code color defaultDiscountPercent')
        .populate('assignedSalesRep', 'firstName lastName email phone')
        .populate('branchId', 'name warehouseCode')
        .populate('createdBy', 'firstName lastName')
        .populate('updatedBy', 'firstName lastName');

    if (!customer) { res.status(404); throw new Error('Customer not found'); }

    const [invoices, payments, latestOrder] = await Promise.all([
        Invoice.find({
            customerId: customer._id,
            status: { $ne: 'cancelled' },
            paymentStatus: { $ne: 'cancelled' },
        }).sort({ invoiceDate: -1, createdAt: -1 }),
        Payment.find({
            customerId: customer._id,
            direction: 'received',
        })
            .populate('receivedBy', 'firstName lastName')
            .populate('bankAccountId', 'accountName bankName')
            .sort({ paymentDate: -1, createdAt: -1 }),
        SalesOrder.findOne({
            customerId: customer._id,
            status: { $ne: 'cancelled' },
        })
            .sort({ orderDate: -1, createdAt: -1 })
            .select('orderDate'),
    ]);

    const unpaidInvoices = invoices.filter((inv) =>
        ['unpaid', 'partially_paid', 'overdue'].includes(inv.paymentStatus) && inv.balanceDue > 0
    );

    const activePayments = payments.filter((p) => !['cancelled', 'bounced'].includes(p.status));

    const totalInvoiced = +invoices.reduce((s, inv) => s + (inv.grandTotal || 0), 0).toFixed(2);
    const totalPaid = +activePayments.reduce((s, p) => s + (p.amount || 0), 0).toFixed(2);
    const invoiceBalanceDue = +unpaidInvoices.reduce((s, inv) => s + (inv.balanceDue || 0), 0).toFixed(2);
    const overdueInvoices = unpaidInvoices.filter((inv) => inv.paymentStatus === 'overdue');
    const overdueAmount = +overdueInvoices.reduce((s, inv) => s + (inv.balanceDue || 0), 0).toFixed(2);

    const agingBuckets = { current: 0, '1_30': 0, '31_60': 0, '61_90': 0, '91_plus': 0 };
    unpaidInvoices.forEach((inv) => {
        const key = inv.agingBucket in agingBuckets ? inv.agingBucket : 'current';
        agingBuckets[key] = +(agingBuckets[key] + (inv.balanceDue || 0)).toFixed(2);
    });

    const lastVisit = getLatestDate(
        invoices[0]?.invoiceDate,
        latestOrder?.orderDate,
        activePayments[0]?.paymentDate,
        customer.analytics?.lastOrderDate,
        customer.analytics?.lastPaymentDate
    );

    res.json({
        success: true,
        data: {
            customer,
            summary: {
                totalInvoiced,
                totalPaid,
                outstanding: invoiceBalanceDue,
                unpaidInvoicesCount: unpaidInvoices.length,
                overdueInvoicesCount: overdueInvoices.length,
                overdueAmount,
                isOverdue: overdueInvoices.length > 0,
                creditLimit: customer.paymentTerms?.creditLimit || 0,
                availableCredit: customer.creditStatus?.availableCredit || 0,
                agingBuckets,
                lastVisit,
            },
            unpaidInvoices,
            invoices,
            payments,
        },
    });
});

export const updateCustomer = asyncHandler(async (req, res) => {
    const payload = { ...req.body, updatedBy: req.user._id };
    if (payload.customerGroupId === '') payload.customerGroupId = null;
    if (payload.assignedSalesRep === '') payload.assignedSalesRep = null;
    if (payload.branchId === '') payload.branchId = null;

    const customer = await Customer.findByIdAndUpdate(req.params.id, payload, {
        new: true, runValidators: true,
    })
        .populate('customerGroupId', 'name code color')
        .populate('assignedSalesRep', 'firstName lastName')
        .populate('branchId', 'name warehouseCode');

    if (!customer) { res.status(404); throw new Error('Customer not found'); }
    res.json({ success: true, data: customer });
});

export const deleteCustomer = asyncHandler(async (req, res) => {
    const customer = await Customer.findById(req.params.id);
    if (!customer) { res.status(404); throw new Error('Customer not found'); }
    customer.deletedAt = new Date();
    customer.status = 'inactive';
    await customer.save();
    res.json({ success: true, message: 'Customer deleted' });
});

// Toggle credit hold
export const toggleCreditHold = asyncHandler(async (req, res) => {
    const { reason } = req.body;
    const customer = await Customer.findById(req.params.id);
    if (!customer) { res.status(404); throw new Error('Customer not found'); }

    customer.creditStatus.onCreditHold = !customer.creditStatus.onCreditHold;
    customer.creditStatus.creditHoldReason = customer.creditStatus.onCreditHold ? reason : null;
    await customer.save();

    res.json({
        success: true,
        message: customer.creditStatus.onCreditHold ? 'Customer placed on credit hold' : 'Credit hold removed',
        data: customer,
    });
});