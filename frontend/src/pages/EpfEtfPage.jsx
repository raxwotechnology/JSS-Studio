import { useState, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, X } from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import { payrollApi } from '../features/hr/hrApi';

const MONTHS = [
    { value: '1', label: 'January' }, { value: '2', label: 'February' }, { value: '3', label: 'March' },
    { value: '4', label: 'April' }, { value: '5', label: 'May' }, { value: '6', label: 'June' },
    { value: '7', label: 'July' }, { value: '8', label: 'August' }, { value: '9', label: 'September' },
    { value: '10', label: 'October' }, { value: '11', label: 'November' }, { value: '12', label: 'December' },
];

const getMonthLabel = (m, short = false) => {
    const found = MONTHS.find((item) => item.value === String(m));
    if (!found) return String(m);
    return short ? found.label.slice(0, 3) : found.label;
};

const fmt = (n) =>
    new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(n || 0);

export default function EpfEtfPage() {
    const [year, setYear] = useState(new Date().getFullYear());
    const [month, setMonth] = useState('');
    const [searchQuery, setSearchQuery] = useState('');

    const { data, isLoading } = useQuery({
        queryKey: ['epf-etf', year, month],
        queryFn: () => payrollApi.getEpfEtf({ year, month: month || undefined }),
    });

    const summary = data?.data?.summary || {};
    const allEntries = data?.data?.entries || [];

    const entries = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return allEntries;
        return allEntries.filter((e) => {
            const period = `${getMonthLabel(e.periodMonth)} ${e.periodYear}`.toLowerCase();
            return (
                e.employeeName?.toLowerCase().includes(q) ||
                e.employeeCode?.toLowerCase().includes(q) ||
                e.epfNumber?.toLowerCase().includes(q) ||
                e.payrollStatus?.toLowerCase().includes(q) ||
                period.includes(q)
            );
        });
    }, [allEntries, searchQuery]);

    const hasFilters = Boolean(searchQuery.trim() || month);

    const monthLabel = month ? getMonthLabel(month) : 'All Months';
    const exportSummary = [
        { label: 'EPF Employee (8%)', value: fmt(summary.totalEpfEmployee) },
        { label: 'EPF Employer (12%)', value: fmt(summary.totalEpfEmployer) },
        { label: 'Total EPF (20%)', value: fmt(summary.totalEpf) },
        { label: 'Total ETF (3%)', value: fmt(summary.totalEtf) },
    ];
    const exportHeaders = [
        'Period', 'Emp Code', 'Employee Name', 'EPF #', 'Gross (LKR)',
        'EPF Emp 8% (LKR)', 'EPF Empr 12% (LKR)', 'Total EPF 20% (LKR)', 'ETF 3% (LKR)', 'Status',
    ];
    const exportRows = entries.map((e) => [
        `${getMonthLabel(e.periodMonth, true)} ${e.periodYear}`,
        e.employeeCode,
        e.employeeName,
        e.epfNumber,
        Number(e.grossEarnings || 0).toFixed(2),
        Number(e.epfEmployee || 0).toFixed(2),
        Number(e.epfEmployer || 0).toFixed(2),
        Number(e.totalEpf || 0).toFixed(2),
        Number(e.etf || 0).toFixed(2),
        e.payrollStatus,
    ]);

    return (
        <div className="space-y-4">
            <PageHeader
                title="EPF / ETF Contributions"
                description="Sri Lanka statutory EPF (8% Employee + 12% Employer) & ETF (3% Employer) generated from Payroll"
                actions={
                    <ReportExportButtons
                        title="EPF / ETF Statutory Report"
                        subtitle={`${monthLabel} ${year}`}
                        filename={`epf-etf-report-${year}`}
                        summary={exportSummary}
                        sections={[{ title: 'EPF ETF Contributions', headers: exportHeaders, rows: exportRows }]}
                        orientation="landscape"
                        disabled={entries.length === 0}
                        emptyMessage="No EPF/ETF records to export"
                    />
                }
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">EPF Employee (8%)</p>
                    <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">{fmt(summary.totalEpfEmployee)}</p>
                    <p className="text-xs opacity-75 mt-0.5">Employee deduction</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                    <p className="text-xs font-medium">EPF Employer (12%)</p>
                    <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">{fmt(summary.totalEpfEmployer)}</p>
                    <p className="text-xs opacity-75 mt-0.5">Employer contribution</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Total EPF (20%)</p>
                    <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">{fmt(summary.totalEpf)}</p>
                    <p className="text-xs opacity-75 mt-0.5">Combined statutory EPF</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-orange-50 text-orange-700 border-orange-200 min-w-0">
                    <p className="text-xs font-medium">Total ETF (3%)</p>
                    <p className="text-lg sm:text-xl font-bold mt-0.5 tabular-nums truncate">{fmt(summary.totalEtf)}</p>
                    <p className="text-xs opacity-75 mt-0.5 truncate">
                        Grand Total: {fmt(summary.grandTotalPayable)}
                    </p>
                </div>
            </div>

            <Card>
                <div className="p-4 border-b flex flex-wrap gap-3 items-end justify-between">
                    <div className="flex flex-wrap gap-3 items-end flex-1 min-w-[240px]">
                        <div className="flex-1 min-w-[200px] max-w-md">
                            <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
                            <div className="relative">
                                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                                <input
                                    type="text"
                                    placeholder="Search by employee, code, EPF #, period..."
                                    className="w-full h-[40px] pl-9 pr-3 border border-gray-300 rounded-lg text-[13px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>
                        </div>
                        <div className="w-28">
                            <Input
                                label="Year"
                                type="number"
                                value={year}
                                onChange={(e) => setYear(Number(e.target.value) || new Date().getFullYear())}
                            />
                        </div>
                        <div className="w-44">
                            <Select
                                label="Month"
                                placeholder="All Months"
                                selectClassName="h-[40px] text-[13px] py-2"
                                options={MONTHS}
                                value={month}
                                onChange={(e) => setMonth(e.target.value)}
                            />
                        </div>
                        {hasFilters && (
                            <button
                                type="button"
                                onClick={() => {
                                    setMonth('');
                                    setSearchQuery('');
                                }}
                                className="h-[40px] px-3 text-xs font-medium text-gray-600 hover:text-gray-900 border border-gray-300 rounded-lg hover:bg-gray-50 transition inline-flex items-center gap-1"
                            >
                                <X size={14} /> Clear
                            </button>
                        )}
                    </div>
                    <p className="text-xs text-gray-500 pb-2 whitespace-nowrap">
                        {entries.length} record{entries.length === 1 ? '' : 's'}
                    </p>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead className="bg-gray-50 border-b text-xs uppercase text-gray-600">
                            <tr>
                                <th className="px-4 py-3 text-left whitespace-nowrap">Period</th>
                                <th className="px-4 py-3 text-left whitespace-nowrap">Employee</th>
                                <th className="px-4 py-3 text-left whitespace-nowrap">EPF #</th>
                                <th className="px-4 py-3 text-right whitespace-nowrap">Gross</th>
                                <th className="px-4 py-3 text-right whitespace-nowrap text-blue-700 bg-blue-50/50">EPF Emp (8%)</th>
                                <th className="px-4 py-3 text-right whitespace-nowrap text-indigo-700 bg-indigo-50/50">EPF Empr (12%)</th>
                                <th className="px-4 py-3 text-right whitespace-nowrap text-green-700 bg-green-50/50">Total EPF (20%)</th>
                                <th className="px-4 py-3 text-right whitespace-nowrap text-orange-700 bg-orange-50/50">ETF (3%)</th>
                                <th className="px-4 py-3 text-center whitespace-nowrap">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y">
                            {isLoading ? (
                                <tr>
                                    <td colSpan={9} className="px-4 py-12 text-center text-gray-500">
                                        Loading EPF/ETF records...
                                    </td>
                                </tr>
                            ) : entries.length === 0 ? (
                                <tr>
                                    <td colSpan={9} className="px-4 py-12 text-center text-gray-500">
                                        <p className="font-medium text-gray-700">
                                            No EPF/ETF contributions for {month ? `${monthLabel} ` : ''}{year}
                                        </p>
                                        <p className="text-xs text-gray-500 mt-1">
                                            Process a monthly payroll first to automatically calculate EPF (8% / 12%) and ETF (3%).
                                        </p>
                                    </td>
                                </tr>
                            ) : (
                                entries.map((e, idx) => (
                                    <tr key={`${e.payrollId}-${e.employeeId}-${idx}`} className="hover:bg-gray-50">
                                        <td className="px-4 py-3 text-xs whitespace-nowrap">
                                            {getMonthLabel(e.periodMonth, true)} {e.periodYear}
                                        </td>
                                        <td className="px-4 py-3">
                                            <p className="font-semibold text-gray-900 whitespace-nowrap">{e.employeeName}</p>
                                            <p className="text-xs text-gray-500 tabular-nums">{e.employeeCode}</p>
                                        </td>
                                        <td className="px-4 py-3 text-xs text-gray-600 tabular-nums whitespace-nowrap">{e.epfNumber}</td>
                                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">{fmt(e.grossEarnings)}</td>
                                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-blue-700 bg-blue-50/20 font-medium">{fmt(e.epfEmployee)}</td>
                                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-indigo-700 bg-indigo-50/20 font-medium">{fmt(e.epfEmployer)}</td>
                                        <td className="px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap text-green-700 bg-green-50/20">{fmt(e.totalEpf)}</td>
                                        <td className="px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap text-orange-700 bg-orange-50/20">{fmt(e.etf)}</td>
                                        <td className="px-4 py-3 text-center whitespace-nowrap">
                                            <Badge variant={e.payrollStatus === 'paid' ? 'success' : 'info'}>{e.payrollStatus}</Badge>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                        {entries.length > 0 && (
                            <tfoot className="bg-gray-50 border-t-2 font-bold text-sm">
                                <tr>
                                    <td colSpan={3} className="px-4 py-3 text-gray-700">Total</td>
                                    <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">{fmt(summary.totalGross)}</td>
                                    <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-blue-700">{fmt(summary.totalEpfEmployee)}</td>
                                    <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-indigo-700">{fmt(summary.totalEpfEmployer)}</td>
                                    <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-green-700">{fmt(summary.totalEpf)}</td>
                                    <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-orange-700">{fmt(summary.totalEtf)}</td>
                                    <td className="px-4 py-3" />
                                </tr>
                            </tfoot>
                        )}
                    </table>
                </div>
            </Card>
        </div>
    );
}
