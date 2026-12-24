import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Badge from '../components/ui/Badge';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import EmptyState from '../components/ui/EmptyState';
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

    const { data, isLoading } = useQuery({
        queryKey: ['epf-etf', year, month],
        queryFn: () => payrollApi.getEpfEtf({ year, month: month || undefined }),
    });

    const summary = data?.data?.summary || {};
    const entries = data?.data?.entries || [];

    const monthLabel = month ? getMonthLabel(month) : 'All Months';
    const exportSummary = [
        { label: 'EPF Employee (8%)', value: fmt(summary.totalEpfEmployee) },
        { label: 'EPF Employer (12%)', value: fmt(summary.totalEpfEmployer) },
        { label: 'Total EPF (20%)', value: fmt(summary.totalEpf) },
        { label: 'Total ETF (3%)', value: fmt(summary.totalEtf) },
    ];
    const exportHeaders = [
        'Period', 'Emp Code', 'Employee Name', 'EPF #', 'Gross (LKR)',
        'EPF Emp 8% (LKR)', 'EPF Empr 12% (LKR)', 'Total EPF (LKR)', 'ETF 3% (LKR)', 'Status',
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

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <Card className="p-4 flex flex-col justify-between border-t-2 border-t-slate-400">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">EPF Employee (8%)</p>
                    <p className="text-xl font-black text-gray-900 mt-1.5 tabular-nums">{fmt(summary.totalEpfEmployee)}</p>
                    <p className="text-[11px] text-gray-500 mt-1">Employee deduction</p>
                </Card>
                <Card className="p-4 flex flex-col justify-between border-t-2 border-t-slate-500">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">EPF Employer (12%)</p>
                    <p className="text-xl font-black text-gray-900 mt-1.5 tabular-nums">{fmt(summary.totalEpfEmployer)}</p>
                    <p className="text-[11px] text-gray-500 mt-1">Employer contribution</p>
                </Card>
                <Card className="p-4 flex flex-col justify-between border-t-2 border-t-[#0F2744]">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Total EPF (20%)</p>
                    <p className="text-xl font-black text-[#0F2744] mt-1.5 tabular-nums">{fmt(summary.totalEpf)}</p>
                    <p className="text-[11px] text-gray-500 mt-1">Combined statutory EPF</p>
                </Card>
                <Card className="p-4 flex flex-col justify-between border-t-2 border-t-[#EA6A12]">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Total ETF (3%)</p>
                    <p className="text-xl font-black text-[#EA6A12] mt-1.5 tabular-nums">{fmt(summary.totalEtf)}</p>
                    <p className="text-[11px] text-gray-500 mt-1">
                        Grand Total: <strong className="text-gray-800">{fmt(summary.grandTotalPayable)}</strong>
                    </p>
                </Card>
            </div>

            <Card>
                <div className="p-4 border-b flex flex-wrap gap-3 items-end justify-between">
                    <div className="flex flex-wrap gap-3 items-end">
                        <div className="w-32">
                            <Input
                                label="Year"
                                type="number"
                                value={year}
                                onChange={(e) => setYear(Number(e.target.value) || new Date().getFullYear())}
                            />
                        </div>
                        <div className="w-48">
                            <Select
                                label="Month"
                                placeholder="All Months"
                                options={MONTHS}
                                value={month}
                                onChange={(e) => setMonth(e.target.value)}
                            />
                        </div>
                        {month && (
                            <button
                                type="button"
                                onClick={() => setMonth('')}
                                className="h-[42px] px-3 text-xs font-medium text-gray-600 hover:text-gray-900 border border-gray-300 rounded-lg hover:bg-gray-50 transition"
                            >
                                Clear
                            </button>
                        )}
                    </div>
                    <p className="text-xs text-gray-500 pb-2">
                        {entries.length} record{entries.length === 1 ? '' : 's'}
                    </p>
                </div>

                {isLoading ? (
                    <div className="py-12 text-center text-gray-500">Loading EPF/ETF records...</div>
                ) : entries.length === 0 ? (
                    <div className="py-4">
                        <EmptyState
                            icon={ShieldCheck}
                            title={`No EPF/ETF contributions for ${month ? `${monthLabel} ` : ''}${year}`}
                            description="Process a monthly payroll first to automatically calculate EPF (8%/12%) and ETF (3%)."
                        />
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-gray-50 border-b text-xs uppercase text-gray-500">
                                <tr>
                                    <th className="px-4 py-3 text-left">Period</th>
                                    <th className="px-4 py-3 text-left">Employee</th>
                                    <th className="px-4 py-3 text-left">EPF #</th>
                                    <th className="px-4 py-3 text-right">Gross</th>
                                    <th className="px-4 py-3 text-right">EPF Emp (8%)</th>
                                    <th className="px-4 py-3 text-right">EPF Empr (12%)</th>
                                    <th className="px-4 py-3 text-right">Total EPF</th>
                                    <th className="px-4 py-3 text-right">ETF (3%)</th>
                                    <th className="px-4 py-3 text-center">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {entries.map((e, idx) => (
                                    <tr key={`${e.payrollId}-${e.employeeId}-${idx}`} className="hover:bg-gray-50">
                                        <td className="px-4 py-3 text-xs whitespace-nowrap">
                                            {getMonthLabel(e.periodMonth, true)} {e.periodYear}
                                        </td>
                                        <td className="px-4 py-3">
                                            <p className="font-semibold text-gray-900">{e.employeeName}</p>
                                            <p className="text-xs text-gray-500 font-mono">{e.employeeCode}</p>
                                        </td>
                                        <td className="px-4 py-3 font-mono text-xs text-gray-600">{e.epfNumber}</td>
                                        <td className="px-4 py-3 text-right">{fmt(e.grossEarnings)}</td>
                                        <td className="px-4 py-3 text-right">{fmt(e.epfEmployee)}</td>
                                        <td className="px-4 py-3 text-right">{fmt(e.epfEmployer)}</td>
                                        <td className="px-4 py-3 text-right font-bold text-[#0F2744]">{fmt(e.totalEpf)}</td>
                                        <td className="px-4 py-3 text-right font-bold text-[#EA6A12]">{fmt(e.etf)}</td>
                                        <td className="px-4 py-3 text-center">
                                            <Badge variant={e.payrollStatus === 'paid' ? 'success' : 'info'}>{e.payrollStatus}</Badge>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>
        </div>
    );
}
