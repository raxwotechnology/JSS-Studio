import asyncHandler from 'express-async-handler';
import mongoose from 'mongoose';
import SalesOrder from '../models/SalesOrder.js';
import Invoice from '../models/Invoice.js';
import Payment from '../models/Payment.js';
import Customer from '../models/Customer.js';
import Supplier from '../models/Supplier.js';
import Product from '../models/Product.js';
import StockItem from '../models/StockItem.js';
import StockMovement from '../models/StockMovement.js';
import PurchaseOrder from '../models/PurchaseOrder.js';
import GoodsReceiptNote from '../models/GoodsReceiptNote.js';
import Bill from '../models/Bill.js';
import ProductionOrder from '../models/ProductionOrder.js';
import BillOfMaterials from '../models/BillOfMaterials.js';
import RepairOrder from '../models/RepairOrder.js';
import CustomerReturn from '../models/CustomerReturn.js';
import SupplierReturn from '../models/SupplierReturn.js';
import DamageRecord from '../models/DamageRecord.js';
import CreditNote from '../models/CreditNote.js';
import Expense from '../models/Expense.js';
import BankAccount from '../models/BankAccount.js';
import FundTransfer from '../models/FundTransfer.js';
import Cheque from '../models/Cheque.js';
import PosSession from '../models/PosSession.js';
import Employee from '../models/Employee.js';
import Attendance from '../models/Attendance.js';
import LeaveRequest from '../models/LeaveRequest.js';
import Loan from '../models/Loan.js';
import Advance from '../models/Advance.js';
import Payroll from '../models/Payroll.js';
import User from '../models/User.js';
import { updateInvoiceAging } from './invoiceController.js';
import { updateBillAging } from './billController.js';
import { agg, count, runBatched } from '../utils/batchQueries.js';

const parseDateRange = (query = {}) => {
    const now = new Date();
    const start = query.startDate
        ? new Date(`${String(query.startDate).slice(0, 10)}T00:00:00.000Z`)
        : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
    const end = query.endDate
        ? new Date(`${String(query.endDate).slice(0, 10)}T23:59:59.999Z`)
        : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999));

    const validStart = Number.isNaN(start.getTime())
        ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
        : start;
    const validEnd = Number.isNaN(end.getTime()) ? now : end;

    const durationMs = Math.max(24 * 60 * 60 * 1000, validEnd.getTime() - validStart.getTime());
    const prevEnd = new Date(validStart.getTime() - 1);
    const prevStart = new Date(prevEnd.getTime() - durationMs);

    return { start: validStart, end: validEnd, prevStart, prevEnd };
};

const getBranchContext = async (branchIdRaw) => {
    if (!branchIdRaw || !mongoose.Types.ObjectId.isValid(branchIdRaw)) {
        return { isBranchFiltered: false, branchObjId: null, customerIds: null, salesOrderIds: null, poIds: null };
    }
    const branchObjId = new mongoose.Types.ObjectId(branchIdRaw);
    const [customers, salesOrders, pos] = await Promise.all([
        Customer.find({ deletedAt: null, branchId: branchObjId }).select('_id').lean(),
        SalesOrder.find({ deletedAt: null, sourceWarehouseId: branchObjId }).select('_id').lean(),
        PurchaseOrder.find({ deletedAt: null, 'deliverTo.warehouseId': branchObjId }).select('_id').lean(),
    ]);
    return {
        isBranchFiltered: true,
        branchObjId,
        customerIds: customers.map((c) => c._id),
        salesOrderIds: salesOrders.map((s) => s._id),
        poIds: pos.map((p) => p._id),
    };
};

const calcGrowth = (curr, prev) => {
    if (!prev || prev === 0) return 0;
    return +(((curr - prev) / Math.abs(prev)) * 100).toFixed(1);
};

/**
 * GET /api/reports/dashboard/kpis?startDate=&endDate=&branchId=
 * Comprehensive ERP dashboard metrics covering every module
 */
export const getDashboardKpis = asyncHandler(async (req, res) => {
    await Promise.all([updateInvoiceAging(), updateBillAging()]);

    const { start, end, prevStart, prevEnd } = parseDateRange(req.query);
    const branch = await getBranchContext(req.query.branchId);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    // Branch-scoped filters where schema supports branch/warehouse links
    const invoiceBranchMatch = branch.isBranchFiltered
        ? { $or: [{ customerId: { $in: branch.customerIds } }, { salesOrderIds: { $in: branch.salesOrderIds } }] }
        : {};
    const salesOrderBranchMatch = branch.isBranchFiltered ? { sourceWarehouseId: branch.branchObjId } : {};
    const customerBranchMatch = branch.isBranchFiltered ? { branchId: branch.branchObjId } : {};
    const poBranchMatch = branch.isBranchFiltered ? { 'deliverTo.warehouseId': branch.branchObjId } : {};
    const billBranchMatch = branch.isBranchFiltered
        ? { purchaseOrderIds: { $in: branch.poIds } }
        : {};
    const paymentInBranchMatch = branch.isBranchFiltered
        ? { customerId: { $in: branch.customerIds } }
        : {};
    const stockBranchMatch = branch.isBranchFiltered ? { warehouseId: branch.branchObjId } : {};
    const prodBranchMatch = branch.isBranchFiltered
        ? { $or: [{ sourceWarehouseId: branch.branchObjId }, { outputWarehouseId: branch.branchObjId }] }
        : {};
    const custReturnBranchMatch = branch.isBranchFiltered
        ? { $or: [{ returnToWarehouseId: branch.branchObjId }, { restockedToWarehouseId: branch.branchObjId }] }
        : {};
    const suppReturnBranchMatch = branch.isBranchFiltered ? { warehouseId: branch.branchObjId } : {};
    const repairBranchMatch = branch.isBranchFiltered ? { returnedToWarehouseId: branch.branchObjId } : {};
    const creditNoteBranchMatch = branch.isBranchFiltered ? { customerId: { $in: branch.customerIds } } : {};

    const [
        // Revenue / Bills / Expenses / Payments (current & previous periods)
        currInvoices, prevInvoices,
        currBills, prevBills,
        currExpenses, prevExpenses,
        currPayIn, prevPayIn,
        currPayOut, prevPayOut,
        currExpPaid, prevExpPaid,
        // Orders
        todaysOrders, periodOrders, pendingApproval, pendingDispatch,
        // Receivables & Payables (live current balances)
        arTotal, overdueAr, apTotal,
        // Customers / Suppliers / Users
        totalCustomers, newCustomers, customersOnHold,
        totalSuppliers, newSuppliers,
        activeUsers,
        // Inventory / Stock / Products
        totalProducts, stockSummaryAgg, lowStockProducts, movementAgg,
        // Procurement
        poAgg, poOpenCount, grnCount,
        // Manufacturing & Repairs
        activeProduction, completedProduction, totalBoms,
        activeRepairs, completedRepairs,
        // Returns & Damages & Credit Notes
        custReturnsAgg, suppReturnsAgg, damagesAgg, creditNotesAgg,
        // POS
        openPosCount, posAgg,
        // Finance: Bank Accounts, Transfers, Cheques
        bankAgg, bankByCategory, transferAgg, chequesAgg,
        // HR & Payroll (company-wide)
        activeEmployees, attendanceAgg, pendingLeaves, loansAgg, advancesAgg, [latestPayroll],
    ] = await runBatched(req.user._id, [
        agg(Invoice, [
            { $match: { deletedAt: null, ...invoiceBranchMatch, invoiceDate: { $gte: start, $lte: end } } },
            { $group: { _id: null, total: { $sum: '$grandTotal' }, count: { $sum: 1 } } },
        ]),
        agg(Invoice, [
            { $match: { deletedAt: null, ...invoiceBranchMatch, invoiceDate: { $gte: prevStart, $lte: prevEnd } } },
            { $group: { _id: null, total: { $sum: '$grandTotal' }, count: { $sum: 1 } } },
        ]),
        agg(Bill, [
            { $match: { deletedAt: null, ...billBranchMatch, billDate: { $gte: start, $lte: end } } },
            { $group: { _id: null, total: { $sum: '$grandTotal' }, count: { $sum: 1 } } },
        ]),
        agg(Bill, [
            { $match: { deletedAt: null, ...billBranchMatch, billDate: { $gte: prevStart, $lte: prevEnd } } },
            { $group: { _id: null, total: { $sum: '$grandTotal' } } },
        ]),
        agg(Expense, [
            { $match: { deletedAt: null, status: { $ne: 'cancelled' }, date: { $gte: start, $lte: end } } },
            { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        ]),
        agg(Expense, [
            { $match: { deletedAt: null, status: { $ne: 'cancelled' }, date: { $gte: prevStart, $lte: prevEnd } } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
        ]),
        agg(Payment, [
            { $match: { deletedAt: null, direction: 'received', ...paymentInBranchMatch, paymentDate: { $gte: start, $lte: end } } },
            { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        ]),
        agg(Payment, [
            { $match: { deletedAt: null, direction: 'received', ...paymentInBranchMatch, paymentDate: { $gte: prevStart, $lte: prevEnd } } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
        ]),
        agg(Payment, [
            { $match: { deletedAt: null, direction: 'paid', paymentDate: { $gte: start, $lte: end } } },
            { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
        ]),
        agg(Payment, [
            { $match: { deletedAt: null, direction: 'paid', paymentDate: { $gte: prevStart, $lte: prevEnd } } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
        ]),
        agg(Expense, [
            { $match: { deletedAt: null, status: 'paid', date: { $gte: start, $lte: end } } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
        ]),
        agg(Expense, [
            { $match: { deletedAt: null, status: 'paid', date: { $gte: prevStart, $lte: prevEnd } } },
            { $group: { _id: null, total: { $sum: '$amount' } } },
        ]),
        // Orders
        count(SalesOrder, { deletedAt: null, ...salesOrderBranchMatch, orderDate: { $gte: today, $lt: tomorrow } }),
        count(SalesOrder, { deletedAt: null, ...salesOrderBranchMatch, orderDate: { $gte: start, $lte: end } }),
        count(SalesOrder, { deletedAt: null, ...salesOrderBranchMatch, status: 'draft' }),
        count(SalesOrder, { deletedAt: null, ...salesOrderBranchMatch, status: 'approved' }),
        // A/R & A/P
        agg(Invoice, [
            { $match: { deletedAt: null, ...invoiceBranchMatch, paymentStatus: { $in: ['unpaid', 'partially_paid', 'overdue'] } } },
            { $group: { _id: null, total: { $sum: '$balanceDue' }, count: { $sum: 1 } } },
        ]),
        agg(Invoice, [
            { $match: { deletedAt: null, ...invoiceBranchMatch, paymentStatus: 'overdue' } },
            { $group: { _id: null, total: { $sum: '$balanceDue' }, count: { $sum: 1 } } },
        ]),
        agg(Bill, [
            { $match: { deletedAt: null, ...billBranchMatch, paymentStatus: { $in: ['unpaid', 'partially_paid', 'overdue'] } } },
            { $group: { _id: null, total: { $sum: '$balanceDue' }, count: { $sum: 1 } } },
        ]),
        // People
        count(Customer, { deletedAt: null, ...customerBranchMatch, status: 'active' }),
        count(Customer, { deletedAt: null, ...customerBranchMatch, createdAt: { $gte: start, $lte: end } }),
        count(Customer, { deletedAt: null, ...customerBranchMatch, 'creditStatus.onCreditHold': true }),
        count(Supplier, { deletedAt: null, status: 'active' }),
        count(Supplier, { deletedAt: null, createdAt: { $gte: start, $lte: end } }),
        count(User, { isActive: true }),
        // Inventory
        count(Product, { deletedAt: null }),
        agg(StockItem, [
            { $match: { ...stockBranchMatch } },
            {
                $lookup: { from: 'products', localField: 'productId', foreignField: '_id', as: 'product' },
            },
            { $unwind: '$product' },
            { $match: { 'product.deletedAt': null } },
            {
                $group: {
                    _id: null,
                    totalUnits: { $sum: '$quantities.onHand' },
                    totalValue: {
                        $sum: {
                            $multiply: [
                                '$quantities.onHand',
                                { $ifNull: ['$product.costs.standardCost', 0] },
                            ],
                        },
                    },
                },
            },
        ]),
        agg(StockItem, [
            { $match: { ...stockBranchMatch } },
            {
                $group: {
                    _id: '$productId',
                    totalAvailable: { $sum: { $subtract: ['$quantities.onHand', '$quantities.reserved'] } },
                },
            },
            { $lookup: { from: 'products', localField: '_id', foreignField: '_id', as: 'product' } },
            { $unwind: '$product' },
            {
                $match: {
                    'product.deletedAt': null,
                    'product.canBeSold': true,
                    $expr: { $lte: ['$totalAvailable', '$product.stockLevels.reorderLevel'] },
                },
            },
            {
                $project: {
                    productId: '$_id',
                    productCode: '$product.productCode',
                    productName: '$product.name',
                    available: '$totalAvailable',
                    reorderLevel: '$product.stockLevels.reorderLevel',
                },
            },
            { $limit: 12 },
        ]),
        agg(StockMovement, [
            { $match: { ...stockBranchMatch, createdAt: { $gte: start, $lte: end } } },
            { $group: { _id: '$direction', count: { $sum: 1 }, qty: { $sum: '$quantity' } } },
        ]),
        // Procurement
        agg(PurchaseOrder, [
            { $match: { deletedAt: null, ...poBranchMatch, poDate: { $gte: start, $lte: end } } },
            { $group: { _id: null, count: { $sum: 1 }, total: { $sum: '$grandTotal' } } },
        ]),
        count(PurchaseOrder, {
            deletedAt: null,
            ...poBranchMatch,
            status: { $in: ['draft', 'pending_approval', 'approved', 'sent', 'partially_received'] },
        }),
        count(GoodsReceiptNote, {
            deletedAt: null,
            ...(branch.isBranchFiltered ? { warehouseId: branch.branchObjId } : {}),
            createdAt: { $gte: start, $lte: end },
        }),
        // Manufacturing & Repairs
        count(ProductionOrder, { deletedAt: null, ...prodBranchMatch, status: 'in_progress' }),
        count(ProductionOrder, {
            deletedAt: null,
            ...prodBranchMatch,
            status: { $in: ['completed', 'partially_completed'] },
            actualEndDate: { $gte: start, $lte: end },
        }),
        count(BillOfMaterials, { deletedAt: null }),
        count(RepairOrder, {
            deletedAt: null,
            ...repairBranchMatch,
            status: { $in: ['received', 'in_progress', 'pending', 'awaiting_parts'] },
        }),
        count(RepairOrder, {
            deletedAt: null,
            ...repairBranchMatch,
            status: 'completed',
            completedAt: { $gte: start, $lte: end },
        }),
        // Returns, Damages & Credit Notes
        agg(CustomerReturn, [
            { $match: { deletedAt: null, ...custReturnBranchMatch, requestDate: { $gte: start, $lte: end } } },
            { $group: { _id: null, count: { $sum: 1 }, total: { $sum: '$totalReturnValue' } } },
        ]),
        agg(SupplierReturn, [
            { $match: { deletedAt: null, ...suppReturnBranchMatch, returnDate: { $gte: start, $lte: end } } },
            { $group: { _id: null, count: { $sum: 1 }, total: { $sum: '$totalReturnValue' } } },
        ]),
        agg(DamageRecord, [
            { $match: { deletedAt: null, ...stockBranchMatch, createdAt: { $gte: start, $lte: end } } },
            { $group: { _id: null, count: { $sum: 1 }, total: { $sum: '$totalValue' } } },
        ]),
        agg(CreditNote, [
            { $match: { deletedAt: null, ...creditNoteBranchMatch, issueDate: { $gte: start, $lte: end } } },
            { $group: { _id: null, count: { $sum: 1 }, total: { $sum: '$amount' }, remaining: { $sum: '$remainingAmount' } } },
        ]),
        // POS Sessions
        count(PosSession, { status: 'open' }),
        agg(PosSession, [
            { $match: { openedAt: { $gte: start, $lte: end } } },
            {
                $group: {
                    _id: null,
                    count: { $sum: 1 },
                    cashSales: { $sum: '$cashSales' },
                    cashExpenses: { $sum: '$cashExpenses' },
                },
            },
        ]),
        // Finance
        agg(BankAccount, [
            { $match: { deletedAt: null, isActive: true } },
            { $group: { _id: null, total: { $sum: '$currentBalance' }, count: { $sum: 1 } } },
        ]),
        agg(BankAccount, [
            { $match: { deletedAt: null, isActive: true } },
            { $group: { _id: '$category', total: { $sum: '$currentBalance' }, count: { $sum: 1 } } },
        ]),
        agg(FundTransfer, [
            { $match: { deletedAt: null, transferDate: { $gte: start, $lte: end } } },
            { $group: { _id: null, count: { $sum: 1 }, total: { $sum: '$amount' } } },
        ]),
        agg(Cheque, [
            { $match: { deletedAt: null } },
            { $group: { _id: { status: '$status', direction: '$direction' }, count: { $sum: 1 }, total: { $sum: '$amount' } } },
        ]),
        // HR & Payroll
        count(Employee, { deletedAt: null, status: 'active' }),
        agg(Attendance, [
            { $match: { date: { $gte: start, $lte: end } } },
            {
                $group: {
                    _id: '$status',
                    count: { $sum: 1 },
                    overtimeMinutes: { $sum: { $ifNull: ['$overtimeMinutes', 0] } },
                },
            },
        ]),
        count(LeaveRequest, { deletedAt: null, status: 'pending' }),
        agg(Loan, [
            {
                $group: {
                    _id: '$status',
                    count: { $sum: 1 },
                    remaining: { $sum: { $ifNull: ['$remainingBalance', 0] } },
                },
            },
        ]),
        agg(Advance, [
            {
                $group: {
                    _id: '$status',
                    count: { $sum: 1 },
                    total: { $sum: { $ifNull: ['$amount', 0] } },
                },
            },
        ]),
        agg(Payroll, [
            { $match: { deletedAt: null } },
            { $sort: { periodYear: -1, periodMonth: -1 } },
            { $limit: 1 },
            {
                $project: {
                    payrollNumber: 1, periodMonth: 1, periodYear: 1, status: 1,
                    totalNetPay: 1, totalEpfEmployee: 1, totalEpfEmployer: 1, totalEtf: 1,
                },
            },
        ]),
    ]);

    const revenueThis = currInvoices[0]?.total || 0;
    const revenuePrev = prevInvoices[0]?.total || 0;
    const billsThis = currBills[0]?.total || 0;
    const billsPrev = prevBills[0]?.total || 0;
    const generalExpThis = currExpenses[0]?.total || 0;
    const generalExpPrev = prevExpenses[0]?.total || 0;
    const expensesThis = billsThis + generalExpThis;
    const expensesPrev = billsPrev + generalExpPrev;
    const gpThis = revenueThis - expensesThis;
    const gpPrev = revenuePrev - expensesPrev;

    const collectedThis = currPayIn[0]?.total || 0;
    const collectedPrev = prevPayIn[0]?.total || 0;
    const paidThis = (currPayOut[0]?.total || 0) + (currExpPaid[0]?.total || 0);
    const paidPrev = (prevPayOut[0]?.total || 0) + (prevExpPaid[0]?.total || 0);
    const cashFlowThis = collectedThis - paidThis;
    const cashFlowPrev = collectedPrev - paidPrev;

    const moveIn = movementAgg.find((m) => m._id === 'in');
    const moveOut = movementAgg.find((m) => m._id === 'out');

    const chequePendingIn = chequesAgg.find((c) => c._id?.status === 'pending' && c._id?.direction === 'incoming');
    const chequePendingOut = chequesAgg.find((c) => c._id?.status === 'pending' && c._id?.direction === 'outgoing');
    const chequeClearedTotal = chequesAgg
        .filter((c) => c._id?.status === 'cleared')
        .reduce((s, c) => s + (c.total || 0), 0);
    const chequesBouncedCount = chequesAgg
        .filter((c) => c._id?.status === 'bounced')
        .reduce((s, c) => s + (c.count || 0), 0);

    const bankCatMap = bankByCategory.reduce((acc, row) => {
        acc[row._id] = { total: +(row.total || 0).toFixed(2), count: row.count || 0 };
        return acc;
    }, {});

    const attMap = attendanceAgg.reduce((acc, row) => {
        acc[row._id] = row.count || 0;
        return acc;
    }, {});
    const totalOtHours = +(
        attendanceAgg.reduce((s, row) => s + (row.overtimeMinutes || 0), 0) / 60
    ).toFixed(1);

    const activeLoanRow = loansAgg.filter((l) => ['approved', 'active'].includes(l._id));
    const pendingLoanCount = loansAgg.find((l) => l._id === 'pending')?.count || 0;
    const activeLoanRemaining = +activeLoanRow.reduce((s, l) => s + (l.remaining || 0), 0).toFixed(2);

    const pendingAdvRow = advancesAgg.find((a) => a._id === 'pending');
    const approvedAdvRow = advancesAgg.find((a) => a._id === 'approved');

    res.json({
        success: true,
        data: {
            filters: {
                startDate: start.toISOString().slice(0, 10),
                endDate: end.toISOString().slice(0, 10),
                branchId: branch.isBranchFiltered ? String(branch.branchObjId) : '',
                isBranchFiltered: branch.isBranchFiltered,
            },
            revenue: {
                thisMonth: +revenueThis.toFixed(2),
                lastMonth: +revenuePrev.toFixed(2),
                growth: calcGrowth(revenueThis, revenuePrev),
                invoiceCount: currInvoices[0]?.count || 0,
            },
            expenses: {
                total: +expensesThis.toFixed(2),
                billsTotal: +billsThis.toFixed(2),
                billsCount: currBills[0]?.count || 0,
                operatingTotal: +generalExpThis.toFixed(2),
                operatingCount: currExpenses[0]?.count || 0,
                growth: calcGrowth(expensesThis, expensesPrev),
            },
            grossProfit: {
                thisMonth: +gpThis.toFixed(2),
                growth: calcGrowth(gpThis, gpPrev),
            },
            cashFlow: {
                thisMonth: +cashFlowThis.toFixed(2),
                collected: +collectedThis.toFixed(2),
                collectedCount: currPayIn[0]?.count || 0,
                paid: +paidThis.toFixed(2),
                paidCount: currPayOut[0]?.count || 0,
                growth: calcGrowth(cashFlowThis, cashFlowPrev),
            },
            orders: {
                today: todaysOrders,
                thisMonth: periodOrders,
                pendingApproval,
                pendingDispatch,
            },
            receivables: {
                total: +(arTotal[0]?.total || 0).toFixed(2),
                count: arTotal[0]?.count || 0,
                overdue: +(overdueAr[0]?.total || 0).toFixed(2),
                overdueCount: overdueAr[0]?.count || 0,
            },
            payables: {
                total: +(apTotal[0]?.total || 0).toFixed(2),
                count: apTotal[0]?.count || 0,
            },
            customers: {
                total: totalCustomers,
                newThisMonth: newCustomers,
                onHold: customersOnHold,
            },
            suppliers: {
                total: totalSuppliers,
                newInPeriod: newSuppliers,
            },
            users: {
                active: activeUsers,
            },
            stock: {
                totalProducts,
                totalUnits: +(stockSummaryAgg[0]?.totalUnits || 0).toFixed(2),
                totalValue: +(stockSummaryAgg[0]?.totalValue || 0).toFixed(2),
                lowStockCount: lowStockProducts.length,
                lowStockItems: lowStockProducts,
                movementsIn: moveIn?.count || 0,
                movementsOut: moveOut?.count || 0,
            },
            procurement: {
                poCount: poAgg[0]?.count || 0,
                poValue: +(poAgg[0]?.total || 0).toFixed(2),
                openPoCount: poOpenCount,
                grnCount,
            },
            production: {
                active: activeProduction,
                completedThisMonth: completedProduction,
                totalBoms,
            },
            repairs: {
                active: activeRepairs,
                completed: completedRepairs,
            },
            returns: {
                thisMonth: custReturnsAgg[0]?.count || 0,
                value: +(custReturnsAgg[0]?.total || 0).toFixed(2),
                supplierCount: suppReturnsAgg[0]?.count || 0,
                supplierValue: +(suppReturnsAgg[0]?.total || 0).toFixed(2),
            },
            damages: {
                count: damagesAgg[0]?.count || 0,
                value: +(damagesAgg[0]?.total || 0).toFixed(2),
            },
            creditNotes: {
                count: creditNotesAgg[0]?.count || 0,
                total: +(creditNotesAgg[0]?.total || 0).toFixed(2),
                remaining: +(creditNotesAgg[0]?.remaining || 0).toFixed(2),
            },
            pos: {
                openRegisters: openPosCount,
                sessionsCount: posAgg[0]?.count || 0,
                cashSales: +(posAgg[0]?.cashSales || 0).toFixed(2),
                cashExpenses: +(posAgg[0]?.cashExpenses || 0).toFixed(2),
            },
            finance: {
                bankBalance: +(bankAgg[0]?.total || 0).toFixed(2),
                bankCount: bankAgg[0]?.count || 0,
                receivedAccounts: bankCatMap.received?.total || 0,
                paymentAccounts: bankCatMap.payment?.total || 0,
                savingAccounts: bankCatMap.saving?.total || 0,
                transfersCount: transferAgg[0]?.count || 0,
                transfersTotal: +(transferAgg[0]?.total || 0).toFixed(2),
                chequesPendingInCount: chequePendingIn?.count || 0,
                chequesPendingInTotal: +(chequePendingIn?.total || 0).toFixed(2),
                chequesPendingOutCount: chequePendingOut?.count || 0,
                chequesPendingOutTotal: +(chequePendingOut?.total || 0).toFixed(2),
                chequesClearedTotal: +chequeClearedTotal.toFixed(2),
                chequesBouncedCount,
            },
            hr: {
                activeEmployees,
                presentCount: (attMap.present || 0) + (attMap.late || 0),
                lateCount: attMap.late || 0,
                absentCount: attMap.absent || 0,
                leaveCount: attMap.leave || 0,
                overtimeHours: totalOtHours,
                pendingLeaves,
                activeLoanRemaining,
                pendingLoanCount,
                pendingAdvanceCount: pendingAdvRow?.count || 0,
                pendingAdvanceTotal: +(pendingAdvRow?.total || 0).toFixed(2),
                approvedAdvanceTotal: +(approvedAdvRow?.total || 0).toFixed(2),
                latestPayroll: latestPayroll
                    ? {
                          id: latestPayroll._id,
                          payrollNumber: latestPayroll.payrollNumber,
                          periodMonth: latestPayroll.periodMonth,
                          periodYear: latestPayroll.periodYear,
                          status: latestPayroll.status,
                          netPay: +(latestPayroll.totalNetPay || 0).toFixed(2),
                          totalEpf: +((latestPayroll.totalEpfEmployee || 0) + (latestPayroll.totalEpfEmployer || 0)).toFixed(2),
                          totalEtf: +(latestPayroll.totalEtf || 0).toFixed(2),
                      }
                    : null,
            },
        },
    });
});

/**
 * GET /api/reports/dashboard/revenue-chart?months=6&branchId=
 */
export const getRevenueChart = asyncHandler(async (req, res) => {
    const months = Number(req.query.months) || 6;
    const now = new Date();
    const startDate = new Date(now.getFullYear(), now.getMonth() - months + 1, 1);
    const branch = await getBranchContext(req.query.branchId);
    const invoiceBranchMatch = branch.isBranchFiltered
        ? { $or: [{ customerId: { $in: branch.customerIds } }, { salesOrderIds: { $in: branch.salesOrderIds } }] }
        : {};

    const [invData, expData] = await Promise.all([
        Invoice.aggregate([
            { $match: { deletedAt: null, ...invoiceBranchMatch, invoiceDate: { $gte: startDate } } },
            {
                $group: {
                    _id: { year: { $year: '$invoiceDate' }, month: { $month: '$invoiceDate' } },
                    revenue: { $sum: '$grandTotal' },
                    count: { $sum: 1 },
                },
            },
            { $sort: { '_id.year': 1, '_id.month': 1 } },
        ]),
        Expense.aggregate([
            { $match: { deletedAt: null, status: { $ne: 'cancelled' }, date: { $gte: startDate } } },
            {
                $group: {
                    _id: { year: { $year: '$date' }, month: { $month: '$date' } },
                    expenses: { $sum: '$amount' },
                },
            },
        ]),
    ]);

    const result = [];
    for (let i = 0; i < months; i++) {
        const d = new Date(now.getFullYear(), now.getMonth() - months + 1 + i, 1);
        const foundInv = invData.find((x) => x._id.year === d.getFullYear() && x._id.month === d.getMonth() + 1);
        const foundExp = expData.find((x) => x._id.year === d.getFullYear() && x._id.month === d.getMonth() + 1);
        result.push({
            year: d.getFullYear(),
            month: d.getMonth() + 1,
            monthLabel: d.toLocaleDateString('en-LK', { month: 'short', year: '2-digit' }),
            revenue: foundInv ? +foundInv.revenue.toFixed(2) : 0,
            expenses: foundExp ? +foundExp.expenses.toFixed(2) : 0,
            invoiceCount: foundInv?.count || 0,
        });
    }

    res.json({ success: true, data: result });
});

/**
 * GET /api/reports/dashboard/top-products?limit=5&startDate=&endDate=&branchId=
 */
export const getTopProducts = asyncHandler(async (req, res) => {
    const limit = Number(req.query.limit) || 10;
    const { start, end } = parseDateRange(req.query);
    const branch = await getBranchContext(req.query.branchId);
    const salesOrderBranchMatch = branch.isBranchFiltered ? { sourceWarehouseId: branch.branchObjId } : {};

    const data = await SalesOrder.aggregate([
        {
            $match: {
                deletedAt: null,
                ...salesOrderBranchMatch,
                orderDate: { $gte: start, $lte: end },
                status: { $nin: ['draft', 'cancelled'] },
            },
        },
        { $unwind: '$items' },
        {
            $group: {
                _id: '$items.productId',
                productName: { $first: '$items.productName' },
                productCode: { $first: '$items.productCode' },
                quantitySold: { $sum: '$items.orderedQuantity' },
                revenue: { $sum: { $multiply: ['$items.orderedQuantity', '$items.unitPrice'] } },
                orderCount: { $sum: 1 },
            },
        },
        { $sort: { revenue: -1 } },
        { $limit: limit },
    ]);

    res.json({ success: true, data });
});

/**
 * GET /api/reports/dashboard/top-customers?limit=5&startDate=&endDate=&branchId=
 */
export const getTopCustomers = asyncHandler(async (req, res) => {
    const limit = Number(req.query.limit) || 10;
    const { start, end } = parseDateRange(req.query);
    const branch = await getBranchContext(req.query.branchId);
    const invoiceBranchMatch = branch.isBranchFiltered
        ? { $or: [{ customerId: { $in: branch.customerIds } }, { salesOrderIds: { $in: branch.salesOrderIds } }] }
        : {};

    const data = await Invoice.aggregate([
        { $match: { deletedAt: null, ...invoiceBranchMatch, invoiceDate: { $gte: start, $lte: end } } },
        {
            $group: {
                _id: '$customerId',
                customerName: { $first: '$customerSnapshot.name' },
                customerCode: { $first: '$customerSnapshot.code' },
                totalInvoiced: { $sum: '$grandTotal' },
                totalPaid: { $sum: '$amountPaid' },
                invoiceCount: { $sum: 1 },
            },
        },
        { $sort: { totalInvoiced: -1 } },
        { $limit: limit },
    ]);

    res.json({ success: true, data });
});
