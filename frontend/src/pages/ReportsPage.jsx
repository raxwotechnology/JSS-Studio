import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    TrendingUp, Package, Factory, RotateCcw, DollarSign, Users, ArrowRight, FileText, FileSpreadsheet, Loader2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import { useCompanySettings } from '../features/settings/useSettings';
import { companyPhones } from '../utils/companyPhones';
import { choosePaper } from '../store/paperDialogStore';
import { downloadQuickReportPdf, downloadQuickReportExcel, quickReportOrientation } from '../features/reports/quickPdfExport';

const reportGroups = [
    {
        category: 'Sales',
        color: 'text-blue-600',
        bg: 'bg-blue-50',
        reports: [
            { key: 'sales-summary', title: 'Sales Summary', description: 'Overall sales metrics for a period', path: '/reports/sales', icon: TrendingUp },
            { key: 'sales-by-product', title: 'Sales by Product', description: 'Top and bottom performing products', path: '/reports/sales-by-product', icon: Package },
            { key: 'sales-by-customer', title: 'Sales by Customer', description: 'Customer revenue and outstanding balances', path: '/reports/sales-by-customer', icon: Users },
        ],
    },
    {
        category: 'Inventory',
        color: 'text-green-600',
        bg: 'bg-green-50',
        reports: [
            { key: 'stock-valuation', title: 'Stock Valuation', description: 'Total inventory value per product and warehouse', path: '/reports/stock-valuation', icon: DollarSign },
            { key: 'slow-fast-movers', title: 'Slow & Fast Movers', description: 'ABC analysis + identify dead stock', path: '/reports/slow-fast-movers', icon: TrendingUp },
            { key: 'low-stock', title: 'Low Stock Items', description: 'Products at or below reorder level', path: '/reports/inventory/low-stock', icon: Package },
            { key: 'stock-movement', title: 'Stock Movement Log', description: 'Audit trail of all stock movements', path: '/reports/stock-movement', icon: Factory },
        ],
    },
    {
        category: 'Production',
        color: 'text-purple-600',
        bg: 'bg-purple-50',
        reports: [
            { key: 'production', title: 'Production Summary', description: 'Output, yield, cost variance, wastage', path: '/reports/production', icon: Factory },
        ],
    },
    {
        category: 'Returns & Damages',
        color: 'text-orange-600',
        bg: 'bg-orange-50',
        reports: [
            { key: 'returns-damages', title: 'Returns & Damages', description: 'Return reasons, damage sources, value lost', path: '/reports/returns-damages', icon: RotateCcw },
        ],
    },
    {
        category: 'Financial',
        color: 'text-emerald-600',
        bg: 'bg-emerald-50',
        reports: [
            { key: 'financial', title: 'Financial Snapshot', description: 'Revenue vs expenses, A/R + A/P aging, cash flow', path: '/reports/financial', icon: DollarSign },
        ],
    },
    {
        category: 'Human Resources',
        color: 'text-pink-600',
        bg: 'bg-pink-50',
        reports: [
            { key: 'hr', title: 'HR Reports', description: 'Headcount, attendance, leave patterns, payroll summary', path: '/reports/hr', icon: Users },
        ],
    },
];

export default function ReportsPage() {
    const navigate = useNavigate();
    const { data: settingsRes } = useCompanySettings();

    const now = new Date();
    const [startDate, setStartDate] = useState(
        new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10)
    );
    const [endDate, setEndDate] = useState(now.toISOString().slice(0, 10));
    const [downloading, setDownloading] = useState(null); // { key, type: 'pdf' | 'excel' }

    const s = settingsRes?.data || {};
    const company = {
        name: s.companyName || 'JSS Studio',
        address: s.address || '',
        phone: companyPhones(s),
        email: s.email || 'jssstudio@gmail.com',
        logo: s.logoUrl,
    };

    const handleDownload = async (e, report, type) => {
        e.stopPropagation();
        if (downloading) return;
        setDownloading({ key: report.key, type });
        try {
            if (type === 'excel') {
                await downloadQuickReportExcel(report.key, { startDate, endDate, company });
                toast.success(`${report.title} Excel downloaded`);
            } else {
                const page = await choosePaper({
                    title: 'Download PDF',
                    confirmLabel: 'Download PDF',
                    orientation: quickReportOrientation(report.key),
                });
                if (!page) return;
                await downloadQuickReportPdf(report.key, { startDate, endDate, company, page });
                toast.success(`${report.title} PDF downloaded`);
            }
        } catch (err) {
            toast.error(err?.response?.data?.message || err?.message || `Failed to export ${report.title}`);
        } finally {
            setDownloading(null);
        }
    };

    return (
        <div className="space-y-5">
            <PageHeader
                title="Reports & Analytics"
                description="Business intelligence for your operations — open any report or download Excel / PDF directly"
                actions={
                    <div className="flex flex-wrap items-center gap-2 bg-white border border-gray-200 rounded-xl px-3 py-2 shadow-xs">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Report Period:</span>
                        <input
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="text-xs font-medium text-gray-800 border border-gray-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                        />
                        <span className="text-xs text-gray-400">to</span>
                        <input
                            type="date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="text-xs font-medium text-gray-800 border border-gray-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                        />
                    </div>
                }
            />

            <div className="space-y-6">
                {reportGroups.map((group) => (
                    <div key={group.category}>
                        <h3 className="text-sm font-bold text-gray-800 mb-3">{group.category}</h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                            {group.reports.map((r) => {
                                const isDownloadingPdf = downloading?.key === r.key && downloading?.type === 'pdf';
                                const isDownloadingExcel = downloading?.key === r.key && downloading?.type === 'excel';
                                return (
                                    <Card
                                        key={r.title}
                                        className="p-4 sm:p-5 transition-all cursor-pointer hover:shadow-md hover:-translate-y-0.5 flex flex-col justify-between gap-3"
                                        onClick={() => navigate(r.path)}
                                    >
                                        <div className="flex items-start gap-3">
                                            <div className={`${group.bg} ${group.color} w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0`}>
                                                <r.icon size={18} />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-1.5">
                                                    <h4 className="font-semibold text-sm text-gray-900 truncate">{r.title}</h4>
                                                    <ArrowRight size={13} className="text-gray-400 shrink-0" />
                                                </div>
                                                <p className="text-xs text-gray-600 mt-0.5 leading-snug">{r.description}</p>
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                                            <button
                                                type="button"
                                                disabled={!!downloading}
                                                onClick={(e) => handleDownload(e, r, 'excel')}
                                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-60 ${
                                                    isDownloadingExcel
                                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                                        : 'bg-white text-gray-700 border-gray-300 hover:bg-emerald-600 hover:text-white hover:border-emerald-600'
                                                }`}
                                                title={`Download ${r.title} Excel`}
                                            >
                                                {isDownloadingExcel ? (
                                                    <Loader2 size={13} className="animate-spin" />
                                                ) : (
                                                    <FileSpreadsheet size={13} />
                                                )}
                                                {isDownloadingExcel ? 'Exporting...' : 'Excel'}
                                            </button>
                                            <button
                                                type="button"
                                                disabled={!!downloading}
                                                onClick={(e) => handleDownload(e, r, 'pdf')}
                                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-60 ${
                                                    isDownloadingPdf
                                                        ? 'bg-red-600 text-white border-red-600'
                                                        : 'bg-white text-gray-700 border-gray-300 hover:bg-red-600 hover:text-white hover:border-red-600'
                                                }`}
                                                title={`Download ${r.title} PDF`}
                                            >
                                                {isDownloadingPdf ? (
                                                    <Loader2 size={13} className="animate-spin" />
                                                ) : (
                                                    <FileText size={13} />
                                                )}
                                                {isDownloadingPdf ? 'Exporting...' : 'PDF'}
                                            </button>
                                        </div>
                                    </Card>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
