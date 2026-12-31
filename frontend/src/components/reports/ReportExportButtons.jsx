import { useState } from 'react';
import { FileSpreadsheet, FileText } from 'lucide-react';
import toast from 'react-hot-toast';
import Button from '../ui/Button';
import { useCompanySettings } from '../../features/settings/useSettings';
import { companyPhones } from '../../utils/companyPhones';
import { exportReportToExcel, exportReportToPdf } from '../../utils/reportExport';

export default function ReportExportButtons({
    title,
    subtitle,
    filename,
    summary = [],
    sections = [],
    orientation = 'portrait',
    disabled = false,
    size = 'sm',
    emptyMessage = 'No records available to export',
}) {
    const { data: settingsRes } = useCompanySettings();
    const [exportingType, setExportingType] = useState(null);

    const s = settingsRes?.data || {};
    const company = {
        name: s.companyName || 'JSS Studio',
        address: s.address || '',
        phone: companyPhones(s),
        email: s.email || 'jssstudio@gmail.com',
        logo: s.logoUrl,
    };

    const hasRows = sections.some((sec) => (sec.rows || []).length > 0);

    const handleExcel = async () => {
        if (!hasRows) {
            toast.error(emptyMessage);
            return;
        }
        setExportingType('excel');
        try {
            await exportReportToExcel({
                title,
                subtitle,
                filename,
                companyName: company.name,
                summary,
                sheets: sections.map((sec, i) => ({
                    name: sec.title || `Data${i + 1}`,
                    headers: sec.headers || [],
                    rows: sec.rows || [],
                })),
            });
            toast.success('Excel report downloaded');
        } catch (err) {
            toast.error(err?.message || 'Failed to export Excel report');
        } finally {
            setExportingType(null);
        }
    };

    const handlePdf = async () => {
        if (!hasRows) {
            toast.error(emptyMessage);
            return;
        }
        setExportingType('pdf');
        try {
            const saved = await exportReportToPdf({
                title,
                subtitle,
                filename,
                company,
                summary,
                sections,
                orientation,
            });
            if (saved) toast.success('PDF report downloaded');
        } catch (err) {
            toast.error(err?.message || 'Failed to export PDF report');
        } finally {
            setExportingType(null);
        }
    };

    return (
        <div className="flex items-center gap-2 shrink-0 flex-nowrap">
            <Button
                variant="excel"
                size={size}
                onClick={handleExcel}
                loading={exportingType === 'excel'}
                disabled={disabled || !!exportingType}
                className="whitespace-nowrap"
            >
                <FileSpreadsheet size={15} className="mr-1.5 shrink-0" /> Export Excel
            </Button>
            <Button
                variant="danger"
                size={size}
                onClick={handlePdf}
                loading={exportingType === 'pdf'}
                disabled={disabled || !!exportingType}
                className="whitespace-nowrap"
            >
                <FileText size={15} className="mr-1.5 shrink-0" /> Export PDF
            </Button>
        </div>
    );
}
