import asyncHandler from 'express-async-handler';
import Payroll from '../models/Payroll.js';
import Employee from '../models/Employee.js';
import Expense from '../models/Expense.js';
import BankAccount from '../models/BankAccount.js';
import Loan from '../models/Loan.js';
import Advance from '../models/Advance.js';
import Overtime from '../models/Overtime.js';
import LeaveRequest from '../models/LeaveRequest.js';
import Attendance from '../models/Attendance.js';
import {
    countWorkingDays,
    getEmployeeMonthAttendance,
    computeEmployeePayslipSnapshot,
} from '../services/payrollSyncService.js';

/**
 * POST /api/payroll/process
 * Process monthly payroll — generate payslips for all active employees
 */
export const processPayroll = asyncHandler(async (req, res) => {
    const { periodMonth, periodYear, includeEmployeeIds, overtimeRatePerHour = 0 } = req.body;

    if (!periodMonth || !periodYear) {
        res.status(400); throw new Error('periodMonth and periodYear are required');
    }

    // Check if payroll for this period already exists
    const existing = await Payroll.findOne({ periodMonth, periodYear, deletedAt: null });
    if (existing && existing.status !== 'draft') {
        res.status(400); throw new Error(`Payroll for ${periodMonth}/${periodYear} already ${existing.status}`);
    }

    // Delete old draft if exists
    if (existing) await Payroll.deleteOne({ _id: existing._id });

    // Get active employees
    const filter = { status: { $in: ['active', 'on_leave', 'probation'] } };
    if (includeEmployeeIds?.length) filter._id = { $in: includeEmployeeIds };

    const employees = await Employee.find(filter).populate('salaryStructureId');
    if (employees.length === 0) {
        res.status(400); throw new Error('No active employees found for payroll');
    }

    const workingDays = await countWorkingDays(periodYear, periodMonth);

    const payslips = [];

    for (const emp of employees) {
        if (!emp.basicSalary || emp.basicSalary <= 0) continue; // skip if no basic salary set

        const snap = await computeEmployeePayslipSnapshot({
            emp,
            year: periodYear,
            month: periodMonth,
            workingDays,
            overtimeRatePerHour,
        });
        payslips.push(snap);
    }

    const periodStartDate = new Date(periodYear, periodMonth - 1, 1);
    const periodEndDate = new Date(periodYear, periodMonth, 0);

    const payroll = new Payroll({
        periodMonth, periodYear, periodStartDate, periodEndDate,
        payslips,
        status: 'processed',
        processedAt: new Date(),
        processedBy: req.user._id,
        createdBy: req.user._id,
    });
    await payroll.save();

    res.status(201).json({ success: true, data: payroll });
});

export const getPayrolls = asyncHandler(async (req, res) => {
    const { year, status, page = 1, limit = 12 } = req.query;
    const filter = {};
    if (year) filter.periodYear = Number(year);
    if (status) filter.status = status;

    const skip = (Number(page) - 1) * Number(limit);

    const [list, total] = await Promise.all([
        Payroll.find(filter)
            .select('-payslips') // exclude payslips for list view
            .sort({ periodYear: -1, periodMonth: -1 })
            .skip(skip).limit(Number(limit)),
        Payroll.countDocuments(filter),
    ]);

    res.json({
        success: true, count: list.length, total,
        page: Number(page), totalPages: Math.ceil(total / Number(limit)),
        data: list,
    });
});

export const getPayrollById = asyncHandler(async (req, res) => {
    const p = await Payroll.findById(req.params.id)
        .populate('processedBy', 'firstName lastName')
        .populate('approvedBy', 'firstName lastName')
        .populate('paidBy', 'firstName lastName')
        .populate('bankAccountId', 'accountName bankName accountNumber');
    if (!p) { res.status(404); throw new Error('Payroll not found'); }
    res.json({ success: true, data: p });
});

export const approvePayroll = asyncHandler(async (req, res) => {
    const p = await Payroll.findById(req.params.id);
    if (!p) { res.status(404); throw new Error('Payroll not found'); }
    if (p.status !== 'processed') {
        res.status(400); throw new Error(`Cannot approve payroll with status '${p.status}'`);
    }
    p.status = 'approved';
    p.approvedBy = req.user._id;
    p.approvedAt = new Date();
    await p.save();
    res.json({ success: true, data: p });
});

export const markPayrollPaid = asyncHandler(async (req, res) => {
    const p = await Payroll.findById(req.params.id);
    if (!p) { res.status(404); throw new Error('Payroll not found'); }
    if (p.status !== 'approved') {
        res.status(400); throw new Error('Payroll must be approved before marking paid');
    }

    const {
        paymentMethod = 'bank_transfer',
        bankAccountId,
        transactionReference,
        bankName,
        chequeNumber,
        chequeDate,
        paymentDate,
    } = req.body || {};

    const paidAtDate = paymentDate ? new Date(paymentDate) : new Date();
    const resolvedMethod = ['cash', 'bank_transfer', 'cheque', 'card'].includes(paymentMethod)
        ? paymentMethod
        : 'bank_transfer';

    p.status = 'paid';
    p.paidAt = paidAtDate;
    p.paidBy = req.user._id;
    p.paymentMethod = resolvedMethod;
    if (bankAccountId) p.bankAccountId = bankAccountId;
    if (transactionReference) p.paymentReference = transactionReference.trim();
    if (bankName) p.bankName = bankName.trim();
    if (chequeNumber) p.chequeNumber = chequeNumber.trim();
    if (chequeDate) p.chequeDate = new Date(chequeDate);

    p.payslips.forEach((ps) => {
        ps.paymentStatus = 'paid';
        ps.paidAt = paidAtDate;
        if (transactionReference) ps.paymentReference = transactionReference.trim();
    });
    await p.save();

    // Update Loan balances & mark Advances deducted for this payroll period
    for (const ps of p.payslips) {
        if ((ps.loanDeducted || 0) > 0) {
            const activeLoans = await Loan.find({
                employeeId: ps.employeeId,
                status: { $in: ['approved', 'active'] },
                remainingBalance: { $gt: 0 },
                $or: [
                    { startYear: { $lt: p.periodYear } },
                    { startYear: p.periodYear, startMonth: { $lte: p.periodMonth } },
                ],
            }).sort({ createdAt: 1 });

            for (const loan of activeLoans) {
                const inst = Math.min(loan.monthlyInstallment || 0, loan.remainingBalance || 0);
                if (inst <= 0) continue;
                loan.remainingBalance = +Math.max(0, loan.remainingBalance - inst).toFixed(2);
                loan.paidInstallments = (loan.paidInstallments || 0) + 1;
                loan.status = loan.remainingBalance <= 0 ? 'completed' : 'active';
                await loan.save();
            }
        }

        if ((ps.advanceDeducted || 0) > 0) {
            await Advance.updateMany(
                {
                    employeeId: ps.employeeId,
                    status: 'approved',
                    deductYear: p.periodYear,
                    deductMonth: p.periodMonth,
                },
                { $set: { status: 'deducted' } }
            );
        }
    }

    // Auto-create Expense record & deduct from BankAccount (if selected / non-cash)
    try {
        const totalNetPay = +p.payslips.reduce((sum, ps) => sum + (ps.netPay || 0), 0).toFixed(2);
        if (totalNetPay > 0) {
            let resolvedBankId = bankAccountId || null;
            if (!resolvedBankId && ['bank_transfer', 'cheque', 'card'].includes(resolvedMethod)) {
                const defaultAcc = await BankAccount.findOne({ category: 'payment', isActive: true });
                if (defaultAcc) resolvedBankId = defaultAcc._id;
            }

            if (resolvedBankId) {
                const bankAcc = await BankAccount.findById(resolvedBankId);
                if (bankAcc) {
                    bankAcc.currentBalance = +(bankAcc.currentBalance - totalNetPay).toFixed(2);
                    await bankAcc.save();
                }
            }

            await Expense.create({
                date: paidAtDate,
                category: 'Salary',
                amount: totalNetPay,
                paymentMethod: resolvedMethod,
                bankAccountId: resolvedBankId || undefined,
                bankName: bankName || undefined,
                chequeNumber: chequeNumber || undefined,
                chequeDate: chequeDate ? new Date(chequeDate) : undefined,
                reference: transactionReference || p.payrollNumber,
                description: `Payroll ${p.payrollNumber} — ${p.periodMonth}/${p.periodYear} (${p.payslips.length} employees)`,
                status: 'paid',
                createdBy: req.user._id,
            });
        }
    } catch (expErr) {
        console.warn('Could not auto-create salary expense:', expErr.message);
    }

    const populated = await Payroll.findById(p._id)
        .populate('processedBy', 'firstName lastName')
        .populate('approvedBy', 'firstName lastName')
        .populate('paidBy', 'firstName lastName')
        .populate('bankAccountId', 'accountName bankName accountNumber');

    res.json({ success: true, data: populated });
});

/**
 * GET /api/payroll/epf-etf
 * EPF (8% Employee / 12% Employer) & ETF (3% Employer) statutory report
 */
export const getEpfEtfReport = asyncHandler(async (req, res) => {
    const year = Number(req.query.year) || new Date().getFullYear();
    const month = req.query.month ? Number(req.query.month) : null;

    const filter = {
        periodYear: year,
        status: { $in: ['processed', 'approved', 'paid', 'closed'] },
    };
    if (month && month >= 1 && month <= 12) {
        filter.periodMonth = month;
    }

    const payrolls = await Payroll.find(filter).sort({ periodMonth: 1 });
    const empIds = [...new Set(payrolls.flatMap((p) => p.payslips.map((ps) => String(ps.employeeId))))];
    const employees = await Employee.find({ _id: { $in: empIds } })
        .select('firstName lastName employeeCode epfNumber departmentId epfEtfEnrolled')
        .populate('departmentId', 'name');
    const empMap = new Map(employees.map((e) => [String(e._id), e]));

    const entries = [];
    let totalEpfEmployee = 0;
    let totalEpfEmployer = 0;
    let totalEtf = 0;
    let totalGross = 0;

    for (const p of payrolls) {
        for (const ps of p.payslips) {
            const emp = empMap.get(String(ps.employeeId));
            const epfEmp = Number(ps.epfEmployeeContribution || 0);
            const epfEmpr = Number(ps.epfEmployerContribution || 0);
            const etf = Number(ps.etfContribution || 0);
            const gross = Number(ps.grossEarnings || 0);

            totalEpfEmployee += epfEmp;
            totalEpfEmployer += epfEmpr;
            totalEtf += etf;
            totalGross += gross;

            entries.push({
                payrollId: p._id,
                payrollNumber: p.payrollNumber,
                payrollStatus: p.status,
                periodMonth: p.periodMonth,
                periodYear: p.periodYear,
                employeeId: ps.employeeId,
                employeeCode: ps.employeeCode || emp?.employeeCode || '',
                employeeName: ps.employeeName || `${emp?.firstName || ''} ${emp?.lastName || ''}`.trim(),
                department: emp?.departmentId?.name || '—',
                epfNumber: emp?.epfNumber || '—',
                epfEtfEnrolled: emp?.epfEtfEnrolled !== false,
                basicSalary: ps.basicSalary || 0,
                grossEarnings: gross,
                epfEmployee: epfEmp,
                epfEmployer: epfEmpr,
                totalEpf: +(epfEmp + epfEmpr).toFixed(2),
                etf,
                totalStatutory: +(epfEmp + epfEmpr + etf).toFixed(2),
            });
        }
    }

    res.json({
        success: true,
        data: {
            year,
            month,
            summary: {
                totalRecords: entries.length,
                totalGross: +totalGross.toFixed(2),
                totalEpfEmployee: +totalEpfEmployee.toFixed(2),
                totalEpfEmployer: +totalEpfEmployer.toFixed(2),
                totalEpf: +(totalEpfEmployee + totalEpfEmployer).toFixed(2),
                totalEtf: +totalEtf.toFixed(2),
                grandTotalPayable: +(totalEpfEmployee + totalEpfEmployer + totalEtf).toFixed(2),
            },
            entries,
        },
    });
});

/**
 * GET /api/payroll/payments
 * Lists all payroll salary disbursements
 */
export const getPayrollPayments = asyncHandler(async (req, res) => {
    const year = req.query.year ? Number(req.query.year) : null;
    const filter = { status: { $in: ['paid', 'closed'] } };
    if (year) filter.periodYear = year;

    const payrolls = await Payroll.find(filter)
        .select('-payslips')
        .populate('bankAccountId', 'accountName bankName accountNumber')
        .populate('paidBy', 'firstName lastName')
        .populate('approvedBy', 'firstName lastName')
        .sort({ paidAt: -1, periodYear: -1, periodMonth: -1 });

    const totalPaid = +payrolls.reduce((s, p) => s + (p.totalNetPay || 0), 0).toFixed(2);
    const totalEmployeesPaid = payrolls.reduce((s, p) => s + (p.totalEmployees || 0), 0);

    res.json({
        success: true,
        data: {
            summary: {
                totalPayrolls: payrolls.length,
                totalPaid,
                totalEmployeesPaid,
            },
            payments: payrolls,
        },
    });
});


export const getEmployeePayslip = asyncHandler(async (req, res) => {
    const { payrollId, employeeId } = req.params;
    const p = await Payroll.findById(payrollId);
    if (!p) { res.status(404); throw new Error('Payroll not found'); }

    const payslip = p.payslips.find((ps) => ps.employeeId.toString() === employeeId);
    if (!payslip) { res.status(404); throw new Error('Payslip not found for this employee'); }

    const employee = await Employee.findById(employeeId).populate('departmentId designationId');

    res.json({
        success: true,
        data: {
            payslip,
            payroll: {
                payrollNumber: p.payrollNumber,
                periodMonth: p.periodMonth,
                periodYear: p.periodYear,
                periodStartDate: p.periodStartDate,
                periodEndDate: p.periodEndDate,
            },
            employee: {
                firstName: employee?.firstName,
                lastName: employee?.lastName,
                employeeCode: employee?.employeeCode,
                department: employee?.departmentId?.name,
                designation: employee?.designationId?.name,
                epfNumber: employee?.epfNumber,
                bankDetails: employee?.bankDetails,
            },
        },
    });
});

/**
 * Preview calculation for a single employee (doesn't save)
 */
export const previewPayslip = asyncHandler(async (req, res) => {
    const { employeeId, periodMonth, periodYear, overtimeRatePerHour = 0 } = req.body;

    const emp = await Employee.findById(employeeId).populate('salaryStructureId');
    if (!emp) { res.status(404); throw new Error('Employee not found'); }

    const workingDays = await countWorkingDays(periodYear, periodMonth);
    const [attendance, calc] = await Promise.all([
        getEmployeeMonthAttendance(emp._id, periodYear, periodMonth),
        computeEmployeePayslipSnapshot({ emp, year: periodYear, month: periodMonth, workingDays, overtimeRatePerHour }),
    ]);

    res.json({
        success: true,
        data: { employee: emp, workingDays, attendance, calculation: calc },
    });
});

/**
 * GET /api/payroll/my
 * Get payslips belonging to the currently logged-in employee
 */
export const getMyPayslips = asyncHandler(async (req, res) => {
    const emp = await Employee.findOne({ userId: req.user._id });
    if (!emp) {
        return res.json({ success: true, data: [] });
    }

    const payrolls = await Payroll.find({
        'payslips.employeeId': emp._id,
        status: { $in: ['processed', 'approved', 'paid', 'closed'] },
    }).sort({ periodYear: -1, periodMonth: -1 });

    const mySlips = payrolls.map((pr) => {
        const slip = pr.payslips.find((p) => p.employeeId.toString() === emp._id.toString());
        return {
            payrollId: pr._id,
            payrollNumber: pr.payrollNumber,
            periodMonth: pr.periodMonth,
            periodYear: pr.periodYear,
            payrollStatus: pr.status,
            employeeId: emp._id,
            ...slip?.toObject?.(),
        };
    });

    res.json({ success: true, data: mySlips });
});

/**
 * GET /api/payroll/employee-history/:employeeId
 * Full financial & payroll history for a single employee
 */
export const getEmployeeFinanceHistory = asyncHandler(async (req, res) => {
    const { employeeId } = req.params;

    const employee = await Employee.findById(employeeId)
        .populate('departmentId', 'name')
        .populate('designationId', 'name')
        .populate('salaryStructureId', 'name');
    if (!employee) {
        res.status(404);
        throw new Error('Employee not found');
    }

    const [payrolls, loans, advances, overtimes, leaves, attendanceRecords] = await Promise.all([
        Payroll.find({ 'payslips.employeeId': employee._id })
            .sort({ periodYear: -1, periodMonth: -1 }),
        Loan.find({ employeeId: employee._id }).sort({ createdAt: -1 }),
        Advance.find({ employeeId: employee._id }).sort({ deductYear: -1, deductMonth: -1, createdAt: -1 }),
        Overtime.find({ employeeId: employee._id }).sort({ date: -1 }),
        LeaveRequest.find({ employeeId: employee._id }).sort({ fromDate: -1 }),
        Attendance.find({ employeeId: employee._id }).select('status lateMinutes overtimeMinutes'),
    ]);

    const payslips = [];
    let totalGrossEarned = 0;
    let totalNetPaid = 0;
    let totalDeductions = 0;
    let totalEpfEmployee = 0;
    let totalEpfEmployer = 0;
    let totalEtf = 0;
    let totalApit = 0;
    let totalLoanDeductedInPayroll = 0;
    let totalAdvanceDeductedInPayroll = 0;

    for (const pr of payrolls) {
        const slip = pr.payslips.find((p) => String(p.employeeId) === String(employee._id));
        if (!slip) continue;

        const gross = Number(slip.grossEarnings || 0);
        const ded = Number(slip.totalDeductions || 0);
        const net = Number(slip.netPay || 0);
        const epfEmp = Number(slip.epfEmployeeContribution || 0);
        const epfEmpr = Number(slip.epfEmployerContribution || 0);
        const etf = Number(slip.etfContribution || 0);
        const apit = Number(slip.apitAmount || 0);
        const loanDed = Number(slip.loanDeducted || 0);
        const advDed = Number(slip.advanceDeducted || 0);

        totalGrossEarned += gross;
        totalDeductions += ded;
        totalNetPaid += net;
        totalEpfEmployee += epfEmp;
        totalEpfEmployer += epfEmpr;
        totalEtf += etf;
        totalApit += apit;
        totalLoanDeductedInPayroll += loanDed;
        totalAdvanceDeductedInPayroll += advDed;

        payslips.push({
            payrollId: pr._id,
            payrollNumber: pr.payrollNumber,
            payrollStatus: pr.status,
            periodMonth: pr.periodMonth,
            periodYear: pr.periodYear,
            periodStartDate: pr.periodStartDate,
            periodEndDate: pr.periodEndDate,
            paidAt: slip.paidAt || pr.paidAt,
            paymentMethod: pr.paymentMethod,
            paymentReference: slip.paymentReference || pr.paymentReference,
            ...slip.toObject(),
        });
    }

    const totalLoanAmount = loans
        .filter((l) => l.status !== 'rejected')
        .reduce((s, l) => s + Number(l.amount || 0), 0);
    const totalLoanRemaining = loans
        .filter((l) => ['approved', 'active'].includes(l.status))
        .reduce((s, l) => s + Number(l.remainingBalance || 0), 0);
    const totalLoanPaid = Math.max(0, totalLoanAmount - totalLoanRemaining);

    const totalAdvancePending = advances
        .filter((a) => a.status === 'pending')
        .reduce((s, a) => s + Number(a.amount || 0), 0);
    const totalAdvanceApproved = advances
        .filter((a) => a.status === 'approved')
        .reduce((s, a) => s + Number(a.amount || 0), 0);
    const totalAdvanceDeducted = advances
        .filter((a) => a.status === 'deducted')
        .reduce((s, a) => s + Number(a.amount || 0), 0);

    const totalOvertimeHours = overtimes
        .filter((o) => o.status === 'approved')
        .reduce((s, o) => s + Number(o.hours || 0), 0);
    const totalApprovedOtAmount = overtimes
        .filter((o) => o.status === 'approved')
        .reduce((s, o) => s + Number(o.amount || 0), 0);

    const attendanceSummary = {
        totalRecords: attendanceRecords.length,
        present: 0,
        late: 0,
        halfDay: 0,
        absent: 0,
        totalLateMinutes: 0,
        totalOvertimeMinutes: 0,
    };
    for (const r of attendanceRecords) {
        if (r.status === 'present') attendanceSummary.present++;
        else if (r.status === 'late') attendanceSummary.late++;
        else if (r.status === 'half_day') attendanceSummary.halfDay++;
        else if (r.status === 'absent') attendanceSummary.absent++;
        attendanceSummary.totalLateMinutes += Number(r.lateMinutes || 0);
        attendanceSummary.totalOvertimeMinutes += Number(r.overtimeMinutes || 0);
    }

    const leaveSummary = {
        totalRequests: leaves.length,
        approvedDays: leaves
            .filter((l) => l.status === 'approved')
            .reduce((s, l) => s + Number(l.numberOfDays || 0), 0),
        pendingDays: leaves
            .filter((l) => l.status === 'pending')
            .reduce((s, l) => s + Number(l.numberOfDays || 0), 0),
        unpaidDays: leaves
            .filter((l) => l.status === 'approved' && l.leaveType === 'unpaid')
            .reduce((s, l) => s + Number(l.numberOfDays || 0), 0),
    };

    res.json({
        success: true,
        data: {
            employee: {
                _id: employee._id,
                employeeCode: employee.employeeCode,
                firstName: employee.firstName,
                lastName: employee.lastName,
                fullName: employee.fullName || `${employee.firstName} ${employee.lastName}`.trim(),
                email: employee.email,
                phone: employee.phone || employee.mobile,
                department: employee.departmentId?.name || '—',
                designation: employee.designationId?.name || '—',
                salaryStructure: employee.salaryStructureId?.name || '—',
                employmentType: employee.employmentType,
                dateOfJoining: employee.dateOfJoining,
                status: employee.status,
                basicSalary: Number(employee.basicSalary || 0),
                commissionRate: Number(employee.commissionRate || 0),
                epfEtfEnrolled: employee.epfEtfEnrolled !== false,
                epfNumber: employee.epfNumber || '',
                etfNumber: employee.etfNumber || '',
                bankDetails: employee.bankDetails || {},
                leaveBalances: employee.leaveBalances || {},
            },
            summary: {
                totalPayrolls: payslips.length,
                totalGrossEarned: +totalGrossEarned.toFixed(2),
                totalDeductions: +totalDeductions.toFixed(2),
                totalNetPaid: +totalNetPaid.toFixed(2),
                totalEpfEmployee: +totalEpfEmployee.toFixed(2),
                totalEpfEmployer: +totalEpfEmployer.toFixed(2),
                totalEpf: +(totalEpfEmployee + totalEpfEmployer).toFixed(2),
                totalEtf: +totalEtf.toFixed(2),
                totalStatutory: +(totalEpfEmployee + totalEpfEmployer + totalEtf).toFixed(2),
                totalApit: +totalApit.toFixed(2),
                totalLoanAmount: +totalLoanAmount.toFixed(2),
                totalLoanRemaining: +totalLoanRemaining.toFixed(2),
                totalLoanPaid: +totalLoanPaid.toFixed(2),
                totalLoanDeductedInPayroll: +totalLoanDeductedInPayroll.toFixed(2),
                totalAdvancePending: +totalAdvancePending.toFixed(2),
                totalAdvanceApproved: +totalAdvanceApproved.toFixed(2),
                totalAdvanceDeducted: +totalAdvanceDeducted.toFixed(2),
                totalAdvanceDeductedInPayroll: +totalAdvanceDeductedInPayroll.toFixed(2),
                totalOvertimeHours: +totalOvertimeHours.toFixed(2),
                totalApprovedOtAmount: +totalApprovedOtAmount.toFixed(2),
            },
            payslips,
            loans,
            advances,
            overtimes,
            leaves,
            attendanceSummary,
            leaveSummary,
        },
    });
});