import {
    salesReportsApi,
    inventoryReportsApi,
    productionReportsApi,
    returnsReportsApi,
    financialReportsApi,
    hrReportsApi,
} from './reportsApi';
import { exportReportToPdf, exportReportToExcel } from '../../utils/reportExport';

const fmt = (n) =>
    new Intl.NumberFormat('en-LK', {
        style: 'currency',
        currency: 'LKR',
        minimumFractionDigits: 2,
    }).format(n || 0);

const fmtNum = (n) =>
    new Intl.NumberFormat('en-LK', { maximumFractionDigits: 2 }).format(n || 0);

export async function downloadQuickReportPdf(reportKey, options) {
    return downloadQuickReport(reportKey, 'pdf', options);
}

export async function downloadQuickReportExcel(reportKey, options) {
    return downloadQuickReport(reportKey, 'excel', options);
}

const LANDSCAPE_REPORTS = [
    'sales-by-product', 'sales-by-customer', 'stock-valuation', 'stock-movement', 'production', 'hr',
];

export const quickReportOrientation = (reportKey) =>
    (LANDSCAPE_REPORTS.includes(reportKey) ? 'landscape' : 'portrait');

async function downloadQuickReport(reportKey, format, { startDate, endDate, company = {}, page }) {
    const runExport = async (payload) => {
        if (format === 'excel') {
            return exportReportToExcel({
                title: payload.title,
                subtitle: payload.subtitle,
                filename: payload.filename,
                companyName: company.name || 'JSS Studio',
                summary: payload.summary || [],
                sheets: (payload.sections || []).map((sec, i) => ({
                    name: sec.title || `Data${i + 1}`,
                    headers: sec.headers || [],
                    rows: sec.rows || [],
                })),
            });
        }
        return exportReportToPdf({ ...payload, company, page });
    };
    const year = new Date(endDate || Date.now()).getFullYear();
    const periodLabel = `Period: ${startDate} to ${endDate}`;

    switch (reportKey) {
        case 'sales-summary': {
            const [summaryRes, trendRes] = await Promise.all([
                salesReportsApi.summary({ startDate, endDate }),
                salesReportsApi.trend({ startDate, endDate, groupBy: 'day' }),
            ]);
            const s = summaryRes?.data;
            if (!s) throw new Error('No sales summary data available');
            await runExport({
                title: 'Sales Summary Report',
                subtitle: periodLabel,
                filename: `sales-summary-${startDate}-to-${endDate}`,
                company,
                summary: [
                    { label: 'Total Orders', value: s.orders?.totalOrders || 0 },
                    { label: 'Gross Order Value', value: fmt(s.orders?.totalValue) },
                    { label: 'Invoiced', value: fmt(s.invoices?.total) },
                    { label: 'Collected', value: fmt(s.payments?.collected) },
                ],
                sections: [
                    {
                        title: 'Order Trend',
                        headers: ['Period', 'Order Count', 'Orders Value (LKR)'],
                        rows: (trendRes?.data || []).map((t) => [t.label, t.count, Number(t.total || 0).toFixed(2)]),
                    },
                    {
                        title: 'Status Breakdown',
                        headers: ['Status', 'Count', 'Value (LKR)'],
                        rows: (s.statusBreakdown || []).map((st) => [st._id, st.count, Number(st.value || 0).toFixed(2)]),
                    },
                ],
            });
            return;
        }

        case 'sales-by-product': {
            const res = await salesReportsApi.byProduct({ startDate, endDate, limit: 100 });
            const products = res?.data || [];
            if (products.length === 0) throw new Error('No product sales data for this period');
            const totalRev = products.reduce((s, p) => s + (p.netRevenue || 0), 0);
            const totalQty = products.reduce((s, p) => s + (p.quantitySold || 0), 0);
            await runExport({
                title: 'Sales by Product Report',
                subtitle: periodLabel,
                filename: `sales-by-product-${startDate}-to-${endDate}`,
                company,
                summary: [
                    { label: 'Products Sold', value: products.length },
                    { label: 'Total Qty Sold', value: fmtNum(totalQty) },
                    { label: 'Total Net Revenue', value: fmt(totalRev) },
                ],
                sections: [{
                    title: 'Sales by Product',
                    headers: ['#', 'Code', 'Product', 'Qty Sold', 'Avg Price (LKR)', 'Gross Rev. (LKR)', 'Discount (LKR)', 'Net Rev. (LKR)', 'Orders'],
                    rows: products.map((p, idx) => [
                        idx + 1,
                        p.productCode,
                        p.productName,
                        p.quantitySold,
                        Number(p.avgPrice || 0).toFixed(2),
                        Number(p.grossRevenue || 0).toFixed(2),
                        Number(p.totalDiscount || 0).toFixed(2),
                        Number(p.netRevenue || 0).toFixed(2),
                        p.orderCount,
                    ]),
                }],
            });
            return;
        }

        case 'sales-by-customer': {
            const res = await salesReportsApi.byCustomer({ startDate, endDate, limit: 100 });
            const customers = res?.data || [];
            if (customers.length === 0) throw new Error('No customer sales data for this period');
            const totalOrdered = customers.reduce((s, c) => s + (c.totalOrdered || 0), 0);
            const totalPaid = customers.reduce((s, c) => s + (c.paid || 0), 0);
            const totalOut = customers.reduce((s, c) => s + (c.outstanding || 0), 0);
            await runExport({
                title: 'Sales by Customer Report',
                subtitle: periodLabel,
                filename: `sales-by-customer-${startDate}-to-${endDate}`,
                company,
                summary: [
                    { label: 'Customers', value: customers.length },
                    { label: 'Total Ordered', value: fmt(totalOrdered) },
                    { label: 'Paid', value: fmt(totalPaid) },
                    { label: 'Outstanding', value: fmt(totalOut) },
                ],
                sections: [{
                    title: 'Sales by Customer',
                    headers: ['#', 'Code', 'Customer', 'Orders', 'Total Ordered (LKR)', 'Avg Order (LKR)', 'Invoiced (LKR)', 'Paid (LKR)', 'Outstanding (LKR)'],
                    rows: customers.map((c, idx) => [
                        idx + 1,
                        c.customerCode,
                        c.customerName,
                        c.orderCount,
                        Number(c.totalOrdered || 0).toFixed(2),
                        Number(c.avgOrderValue || 0).toFixed(2),
                        Number(c.invoiced || 0).toFixed(2),
                        Number(c.paid || 0).toFixed(2),
                        Number(c.outstanding || 0).toFixed(2),
                    ]),
                }],
            });
            return;
        }

        case 'stock-valuation': {
            const res = await inventoryReportsApi.valuation();
            const report = res?.data;
            if (!report || !(report.items || []).length) throw new Error('No stock valuation data available');
            await runExport({
                title: 'Stock Valuation Report',
                subtitle: 'All Warehouses',
                filename: 'stock-valuation',
                company,
                summary: [
                    { label: 'Total Stock Value', value: fmt(report.summary?.totalValue) },
                    { label: 'Total Units', value: fmtNum(report.summary?.totalUnits) },
                    { label: 'Stock Items', value: report.summary?.productCount || 0 },
                ],
                sections: [{
                    title: 'Inventory Valuation Details',
                    headers: ['Code', 'Product Name', 'Type', 'Warehouse', 'On Hand', 'Reserved', 'Available', 'Cost/Unit (LKR)', 'Total Value (LKR)'],
                    rows: (report.items || []).map((r) => [
                        r.productCode,
                        r.productName,
                        r.productType,
                        r.warehouseName,
                        r.onHand,
                        r.reserved,
                        r.available,
                        Number(r.costPerUnit || 0).toFixed(2),
                        Number(r.totalValue || 0).toFixed(2),
                    ]),
                }],
            });
            return;
        }

        case 'slow-fast-movers': {
            const res = await inventoryReportsApi.slowFastMovers({ days: 90 });
            const report = res?.data;
            if (!report) throw new Error('No ABC analysis data available');
            const items = [
                ...(report.classification?.A || []),
                ...(report.classification?.B || []),
                ...(report.classification?.C || []),
                ...(report.classification?.D || []),
            ];
            if (items.length === 0) throw new Error('No product movement items found');
            await runExport({
                title: 'Slow & Fast Movers (ABC Analysis)',
                subtitle: 'Analysis Period: Last 90 days',
                filename: 'abc-movers-90d',
                company,
                summary: [
                    { label: 'Fast Movers (A)', value: report.summary?.fastMovers || 0 },
                    { label: 'Medium (B)', value: report.summary?.mediumMovers || 0 },
                    { label: 'Slow (C)', value: report.summary?.slowMovers || 0 },
                    { label: 'Dead Stock (D)', value: report.summary?.deadStock || 0 },
                ],
                sections: [{
                    title: 'ABC Classification',
                    headers: ['Code', 'Product Name', 'Class', 'Units Sold', 'Revenue (LKR)', 'Cumulative %'],
                    rows: items.map((r) => [
                        r.productCode,
                        r.productName,
                        r.abcClass,
                        r.unitsSold,
                        Number(r.revenue || 0).toFixed(2),
                        r.cumulativePercent ? `${r.cumulativePercent}%` : '—',
                    ]),
                }],
            });
            return;
        }

        case 'low-stock': {
            const res = await inventoryReportsApi.lowStock();
            const items = res?.data || [];
            if (items.length === 0) throw new Error('All stock levels are healthy — no low stock items');
            await runExport({
                title: 'Low Stock Alerts Report',
                subtitle: `${items.length} product(s) below reorder level`,
                filename: 'low-stock-alerts',
                company,
                summary: [
                    { label: 'Low Stock Items', value: items.length },
                    { label: 'Critical Items', value: items.filter((i) => i.isCritical).length },
                ],
                sections: [{
                    title: 'Products Requiring Reorder',
                    headers: ['Code', 'Product Name', 'Type', 'Available', 'Reorder At', 'Min Stock', 'Shortage'],
                    rows: items.map((r) => [
                        r.productCode,
                        r.productName,
                        r.productType,
                        r.available,
                        r.reorderLevel,
                        r.minimumStock,
                        r.shortage,
                    ]),
                }],
            });
            return;
        }

        case 'stock-movement': {
            const res = await inventoryReportsApi.movement({ startDate, endDate, limit: 200 });
            const movements = res?.data || [];
            if (movements.length === 0) throw new Error('No stock movements for this period');
            await runExport({
                title: 'Stock Movement Audit Log',
                subtitle: periodLabel,
                filename: `stock-movements-${startDate}-to-${endDate}`,
                company,
                summary: [{ label: 'Total Movements', value: movements.length }],
                sections: [{
                    title: 'Stock Movements',
                    headers: ['Date', 'Ref', 'Product', 'Warehouse', 'Type', 'Dir', 'Qty', 'Balance', 'Source', 'By'],
                    rows: movements.map((r) => [
                        new Date(r.createdAt).toLocaleString('en-LK', { dateStyle: 'short', timeStyle: 'short' }),
                        r.movementNumber,
                        r.productId?.name || r.productName,
                        r.warehouseId?.name || '—',
                        r.movementType?.replace(/_/g, ' '),
                        r.direction?.toUpperCase(),
                        r.quantity,
                        r.balanceAfter,
                        r.sourceDocument?.number || '—',
                        r.performedBy ? `${r.performedBy.firstName} ${r.performedBy.lastName}` : '—',
                    ]),
                }],
            });
            return;
        }

        case 'production': {
            const [sumRes, prodRes, wasteRes] = await Promise.all([
                productionReportsApi.summary({ startDate, endDate }),
                productionReportsApi.byProduct({ startDate, endDate }),
                productionReportsApi.wastage({ startDate, endDate }),
            ]);
            const s = sumRes?.data?.summary;
            const byProduct = prodRes?.data || [];
            const wastage = wasteRes?.data;
            if (!s && byProduct.length === 0) throw new Error('No production data for this period');
            await runExport({
                title: 'Production Summary Report',
                subtitle: periodLabel,
                filename: `production-report-${startDate}-to-${endDate}`,
                company,
                summary: s ? [
                    { label: 'Production Orders', value: s.totalOrders || 0 },
                    { label: 'Units Produced', value: s.totalProducedQty || 0 },
                    { label: 'Yield %', value: `${s.yieldPercent || 0}%` },
                    { label: 'Total Cost', value: fmt(s.totalActualCost) },
                ] : [],
                sections: [
                    ...(byProduct.length ? [{
                        title: 'Production by Product',
                        headers: ['Code', 'Product', 'Orders', 'Planned Qty', 'Produced', 'Yield %', 'Avg Cost (LKR)', 'Total Cost (LKR)'],
                        rows: byProduct.map((r) => [
                            r.productCode, r.productName, r.orderCount, r.totalPlanned,
                            r.totalProduced, `${r.yieldPercent}%`, Number(r.avgCostPerUnit || 0).toFixed(2), Number(r.totalActualCost || 0).toFixed(2),
                        ]),
                    }] : []),
                    ...(wastage?.byProduct?.length ? [{
                        title: 'Production Wastage',
                        headers: ['Product', 'Code', 'Incidents', 'Qty Lost', 'Value Lost (LKR)'],
                        rows: wastage.byProduct.map((w) => [w.productName, w.productCode, w.count, w.totalQuantity, Number(w.totalValue || 0).toFixed(2)]),
                    }] : []),
                ],
            });
            return;
        }

        case 'returns-damages': {
            const [retRes, dmgRes] = await Promise.all([
                returnsReportsApi.summary({ startDate, endDate }),
                returnsReportsApi.damages({ startDate, endDate }),
            ]);
            const r = retRes?.data;
            const d = dmgRes?.data;
            if (!r && !d) throw new Error('No returns or damages data for this period');
            await runExport({
                title: 'Returns & Damages Report',
                subtitle: periodLabel,
                filename: `returns-damages-${startDate}-to-${endDate}`,
                company,
                summary: r ? [
                    { label: 'Total Returns', value: r.summary?.totalReturns || 0 },
                    { label: 'Return Value', value: fmt(r.summary?.totalValue) },
                    { label: 'Total Refunded', value: fmt(r.summary?.totalRefunded) },
                    { label: 'Damage Value Lost', value: fmt(d?.summary?.totalValue || 0) },
                ] : [],
                sections: [
                    ...(r?.byCustomer?.length ? [{
                        title: 'Top Customers by Returns',
                        headers: ['Code', 'Customer', 'Return Count', 'Total Value (LKR)'],
                        rows: r.byCustomer.map((c) => [c.customerCode, c.customerName, c.returnCount, Number(c.totalValue || 0).toFixed(2)]),
                    }] : []),
                    ...(r?.byReason?.length ? [{
                        title: 'Returns by Reason',
                        headers: ['Reason', 'Count'],
                        rows: r.byReason.map((x) => [x._id?.replace(/_/g, ' ') || 'Other', x.count]),
                    }] : []),
                ],
            });
            return;
        }

        case 'financial': {
            const res = await financialReportsApi.snapshot({ startDate, endDate });
            const report = res?.data;
            if (!report) throw new Error('No financial data available');
            await runExport({
                title: 'Profit & Loss Report',
                subtitle: periodLabel,
                filename: `profit-and-loss-${startDate}-to-${endDate}`,
                company,
                summary: [
                    { label: 'Total Revenue', value: fmt(report.revenue) },
                    { label: 'Total Expenses', value: fmt(report.expenses) },
                    { label: 'Gross Profit', value: fmt(report.grossProfit) },
                    { label: 'Net Cash Flow', value: fmt(report.netCashFlow) },
                ],
                sections: [{
                    title: 'Financial Summary',
                    headers: ['Line Item', 'Amount (LKR)'],
                    rows: [
                        ['Total Revenue (Invoiced)', Number(report.revenue || 0).toFixed(2)],
                        ['Total Expenses (Billed)', Number(report.expenses || 0).toFixed(2)],
                        ['Gross Profit', Number(report.grossProfit || 0).toFixed(2)],
                        ['Total Collected', Number(report.collected || 0).toFixed(2)],
                        ['Total Paid', Number(report.paid || 0).toFixed(2)],
                        ['Net Cash Flow', Number(report.netCashFlow || 0).toFixed(2)],
                    ],
                }],
            });
            return;
        }

        case 'hr': {
            const [headRes, attRes] = await Promise.all([
                hrReportsApi.headcount(),
                hrReportsApi.attendance({ startDate, endDate }),
            ]);
            const head = headRes?.data;
            const att = attRes?.data;
            if (!head && !att) throw new Error('No HR report data available');
            await runExport({
                title: 'HR & Payroll Summary Report',
                subtitle: `Attendance: ${startDate} to ${endDate} | Year: ${year}`,
                filename: `hr-report-${year}`,
                company,
                summary: head ? [
                    { label: 'Total Employees', value: head.total || 0 },
                    { label: 'Departments', value: head.byDepartment?.length || 0 },
                    { label: 'Active', value: head.byStatus?.find((s) => s._id === 'active')?.count || 0 },
                ] : [],
                sections: [
                    ...(head?.byDepartment?.length ? [{
                        title: 'Headcount by Department',
                        headers: ['Department', 'Headcount'],
                        rows: head.byDepartment.map((d) => [d.name || 'Unassigned', d.count]),
                    }] : []),
                    ...(att?.byEmployee?.length ? [{
                        title: 'Attendance Summary',
                        headers: ['Code', 'Employee', 'Present', 'Absent', 'Late', 'Leave', 'Half Day', 'OT Hours'],
                        rows: att.byEmployee.map((r) => [
                            r.employeeCode, r.employeeName, r.present, r.absent, r.late, r.leave, r.halfDay,
                            ((r.totalOvertimeMinutes || 0) / 60).toFixed(1),
                        ]),
                    }] : []),
                ],
            });
            return;
        }

        default:
            throw new Error('Unknown report type');
    }
}
