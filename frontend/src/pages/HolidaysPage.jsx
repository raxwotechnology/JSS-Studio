import { useState } from 'react';
import { Eye, Plus, Edit, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import { useHolidays, useCreateHoliday, useUpdateHoliday, useDeleteHoliday } from '../features/hr/useHr';

const MONTHS = [
    { value: '1', label: 'January' },
    { value: '2', label: 'February' },
    { value: '3', label: 'March' },
    { value: '4', label: 'April' },
    { value: '5', label: 'May' },
    { value: '6', label: 'June' },
    { value: '7', label: 'July' },
    { value: '8', label: 'August' },
    { value: '9', label: 'September' },
    { value: '10', label: 'October' },
    { value: '11', label: 'November' },
    { value: '12', label: 'December' },
];

export default function HolidaysPage() {
    const currentYear = new Date().getFullYear();
    const [filterDate, setFilterDate] = useState('');
    const [filterMonth, setFilterMonth] = useState('');
    const [filterType, setFilterType] = useState('');
    const activeYear = filterDate ? Number(filterDate.slice(0, 4)) || currentYear : currentYear;

    const { data } = useHolidays({ year: activeYear });
    const createM = useCreateHoliday();
    const updateM = useUpdateHoliday();
    const deleteM = useDeleteHoliday();

    const [isOpen, setIsOpen] = useState(false);
    const [isView, setIsView] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [form, setForm] = useState({ name: '', date: '', type: 'public' });

    const allHolidays = data?.data || [];
    const holidays = allHolidays.filter((h) => {
        if (filterDate && !(h.date && h.date.slice(0, 10) === filterDate)) return false;
        if (!filterDate && filterMonth && !(h.date && Number(h.date.slice(5, 7)) === Number(filterMonth))) return false;
        if (filterType && h.type !== filterType) return false;
        return true;
    });

    const selectedMonthLabel = MONTHS.find((m) => m.value === filterMonth)?.label;
    const hasFilter = Boolean(filterDate || filterMonth || filterType);

    const openNew = () => {
        setIsView(false);
        setEditing(null);
        setForm({ name: '', date: filterDate || '', type: 'public' });
        setIsOpen(true);
    };

    const openEdit = (h) => {
        setIsView(false);
        setEditing(h);
        setForm({ name: h.name, date: h.date.slice(0, 10), type: h.type });
        setIsOpen(true);
    };

    const openView = (h) => {
        setIsView(true);
        setEditing(h);
        setForm({ name: h.name, date: h.date.slice(0, 10), type: h.type });
        setIsOpen(true);
    };

    const submit = async () => {
        if (!form.name || !form.date) {
            toast.error('Name and date required');
            return;
        }
        try {
            if (editing) await updateM.mutateAsync({ id: editing._id, data: form });
            else await createM.mutateAsync(form);
            setIsOpen(false);
        } catch {
            // handled by hook
        }
    };

    const columns = [
        {
            key: 'date',
            label: 'Date',
            render: (r) =>
                new Date(r.date).toLocaleDateString('en-LK', {
                    weekday: 'short',
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                }),
        },
        { key: 'name', label: 'Name', render: (r) => <span className="font-medium">{r.name}</span> },
        { key: 'type', label: 'Type', render: (r) => <Badge>{r.type}</Badge> },
        {
            key: 'actions',
            label: 'Actions',
            width: '120px',
            render: (r) => (
                <div className="flex gap-1">
                    <button onClick={() => openView(r)} className="p-1.5 hover:bg-gray-100 rounded" title="View">
                        <Eye size={16} />
                    </button>
                    <button onClick={() => openEdit(r)} className="p-1.5 hover:bg-gray-100 rounded" title="Edit">
                        <Edit size={16} />
                    </button>
                    <button
                        onClick={() => setDeleting(r)}
                        className="p-1.5 hover:bg-red-50 text-red-600 rounded"
                        title="Delete"
                    >
                        <Trash2 size={16} />
                    </button>
                </div>
            ),
        },
    ];

    const exportSummary = [
        { label: 'Year', value: activeYear },
        { label: 'Total Holidays', value: holidays.length },
    ];
    const exportSections = [{
        title: `Holidays ${activeYear}`,
        headers: ['Date', 'Holiday Name', 'Type'],
        rows: holidays.map((h) => [
            h.date
                ? new Date(h.date).toLocaleDateString('en-LK', {
                      weekday: 'short',
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                  })
                : '',
            h.name || '',
            h.type || '',
        ]),
    }];

    return (
        <div>
            <PageHeader
                title="Holiday Calendar"
                description="Public and company holidays"
                actions={
                    <>
                        <ReportExportButtons
                            title="Holiday Calendar Report"
                            subtitle={[
                                filterDate
                                    ? `Date: ${filterDate}`
                                    : selectedMonthLabel
                                    ? `${selectedMonthLabel} ${activeYear}`
                                    : `Year ${activeYear}`,
                                filterType ? `Type: ${filterType}` : null,
                            ].filter(Boolean).join(' | ')}
                            filename={`holidays-report-${activeYear}`}
                            summary={exportSummary}
                            sections={exportSections}
                            disabled={holidays.length === 0}
                        />
                        <Button variant="primary" onClick={openNew}>
                            <Plus size={16} className="mr-1.5" /> Add Holiday
                        </Button>
                    </>
                }
            />

            <Card>
                <div className="p-4 border-b flex flex-wrap items-end justify-between gap-3">
                    <div className="flex flex-wrap items-end gap-3">
                        <div className="w-44">
                            <Select
                                label="Filter Month"
                                placeholder="All Months"
                                selectClassName="h-[40px] text-[13px] py-2"
                                options={MONTHS}
                                value={filterMonth}
                                onChange={(e) => {
                                    setFilterMonth(e.target.value);
                                    if (e.target.value) setFilterDate('');
                                }}
                            />
                        </div>
                        <div className="w-44">
                            <Input
                                label="Filter Date"
                                type="date"
                                value={filterDate}
                                onChange={(e) => {
                                    setFilterDate(e.target.value);
                                    if (e.target.value) setFilterMonth('');
                                }}
                            />
                        </div>
                        <div className="w-44">
                            <Select
                                label="Filter Type"
                                placeholder="All Types"
                                selectClassName="h-[40px] text-[13px] py-2"
                                options={[
                                    { value: 'public', label: 'Public' },
                                    { value: 'national', label: 'National' },
                                    { value: 'religious', label: 'Religious' },
                                    { value: 'poya', label: 'Poya' },
                                    { value: 'company', label: 'Company' },
                                ]}
                                value={filterType}
                                onChange={(e) => setFilterType(e.target.value)}
                            />
                        </div>
                        {hasFilter && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                    setFilterDate('');
                                    setFilterMonth('');
                                    setFilterType('');
                                }}
                                className="h-[40px]"
                            >
                                <X size={14} className="mr-1" /> Clear
                            </Button>
                        )}
                    </div>

                    <span className="text-xs font-medium text-gray-500">
                        {filterDate
                            ? `${holidays.length} holiday${holidays.length === 1 ? '' : 's'} on ${filterDate}`
                            : selectedMonthLabel
                            ? `${holidays.length} holiday${holidays.length === 1 ? '' : 's'} in ${selectedMonthLabel} ${activeYear}`
                            : `${holidays.length} holiday${holidays.length === 1 ? '' : 's'} in ${activeYear}`}
                    </span>
                </div>

                {holidays.length === 0 ? (
                    <p className="text-center py-16 text-gray-500">
                        {filterDate
                            ? `No holidays on ${filterDate}`
                            : selectedMonthLabel
                            ? `No holidays in ${selectedMonthLabel} ${activeYear}`
                            : `No holidays in ${activeYear}`}
                    </p>
                ) : (
                    <Table columns={columns} data={holidays} />
                )}
            </Card>

            <Modal
                isOpen={isOpen}
                onClose={() => {
                    setIsOpen(false);
                    setIsView(false);
                }}
                title={editing ? (isView ? 'View Holiday' : 'Edit Holiday') : 'New Holiday'}
                size="md"
            >
                <div className="p-6 space-y-4">
                    <Input
                        disabled={isView}
                        label="Name"
                        required
                        value={form.name}
                        onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    />
                    <div className="grid grid-cols-2 gap-4">
                        <Input
                            disabled={isView}
                            label="Date"
                            required
                            type="date"
                            value={form.date}
                            onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                        />
                        <Select
                            disabled={isView}
                            label="Type"
                            options={[
                                { value: 'public', label: 'Public' },
                                { value: 'national', label: 'National' },
                                { value: 'religious', label: 'Religious' },
                                { value: 'poya', label: 'Poya' },
                                { value: 'company', label: 'Company' },
                            ]}
                            value={form.type}
                            onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
                        />
                    </div>
                </div>
                <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                    <Button
                        variant={isView ? 'primary' : 'outline'}
                        onClick={() => {
                            setIsOpen(false);
                            setIsView(false);
                        }}
                    >
                        {isView ? 'Close' : 'Cancel'}
                    </Button>
                    {!isView && (
                        <Button
                            variant="primary"
                            onClick={submit}
                            loading={createM.isPending || updateM.isPending}
                        >
                            {editing ? 'Update' : 'Create'}
                        </Button>
                    )}
                </div>
            </Modal>

            <ConfirmDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                onConfirm={async () => {
                    await deleteM.mutateAsync(deleting._id);
                    setDeleting(null);
                }}
                title="Delete Holiday"
                message={`Delete "${deleting?.name}"?`}
                variant="danger"
            />
        </div>
    );
}
