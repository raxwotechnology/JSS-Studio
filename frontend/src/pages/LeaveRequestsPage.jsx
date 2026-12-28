import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, CheckCircle, XCircle, Ban, Plane, ShieldCheck, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../api/axios';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Select from '../components/ui/Select';
import Input from '../components/ui/Input';
import Textarea from '../components/ui/Textarea';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';
import Pagination from '../components/ui/Pagination';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import { useLeaves, useCreateLeave, useLeaveActions, useEmployees } from '../features/hr/useHr';
import { useAuthStore } from '../store/authStore';

const statusVariant = {
    pending: 'warning', approved: 'success', rejected: 'danger', cancelled: 'default',
};

export default function LeaveRequestsPage() {
    const navigate = useNavigate();
    const { user } = useAuthStore();
    const canApprove = ['admin', 'manager'].includes(user?.role);

    const [filters, setFilters] = useState({ status: '', page: 1, limit: 20 });
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [actionModal, setActionModal] = useState(null);
    const [rejectReason, setRejectReason] = useState('');

    const [form, setForm] = useState({
        employeeId: '', leaveType: 'annual', fromDate: '', toDate: '',
        isHalfDay: false, reason: '',
    });

    const { data } = useLeaves(filters);
    const { data: empData } = useEmployees({ status: 'active', limit: 500 });
    const { data: empBalanceRes } = useQuery({
        queryKey: ['leave-balance', form.employeeId],
        queryFn: async () => (await api.get('/hr/leaves/my-balance', { params: { employeeId: form.employeeId } })).data,
        enabled: isFormOpen && !!form.employeeId,
    });
    const empBalance = empBalanceRes?.data;
    const createM = useCreateLeave();
    const actions = useLeaveActions();

    const leaves = data?.data || [];
    const empOptions = (empData?.data || []).map((e) => ({ value: e._id, label: `${e.firstName} ${e.lastName} (${e.employeeCode})` }));

    const computeDays = () => {
        if (!form.fromDate || !form.toDate) return 0;
        if (form.isHalfDay) return 0.5;
        const from = new Date(form.fromDate); const to = new Date(form.toDate);
        return Math.floor((to - from) / (1000 * 60 * 60 * 24)) + 1;
    };

    const submitLeave = async () => {
        if (!form.employeeId || !form.fromDate || !form.toDate || !form.reason) {
            toast.error('All fields required'); return;
        }
        try {
            await createM.mutateAsync(form);
            setIsFormOpen(false);
            setForm({ employeeId: '', leaveType: 'annual', fromDate: '', toDate: '', isHalfDay: false, reason: '' });
        } catch { }
    };

    const handleAction = async () => {
        const { type, leave } = actionModal;
        try {
            if (type === 'approve') await actions.approve.mutateAsync(leave._id);
            else if (type === 'reject') await actions.reject.mutateAsync({ id: leave._id, reason: rejectReason });
            else if (type === 'cancel') await actions.cancel.mutateAsync(leave._id);
            setActionModal(null); setRejectReason('');
        } catch { }
    };

    const columns = [
        { key: 'leaveNumber', label: 'Ref', render: (r) => <span className="font-mono text-xs">{r.leaveNumber}</span> },
        {
            key: 'employee', label: 'Employee', render: (r) => (
                <div>
                    <p className="font-medium text-sm">{r.employeeName}</p>
                    <p className="text-xs text-gray-500 font-mono">{r.employeeCode}</p>
                </div>
            )
        },
        { key: 'type', label: 'Type', render: (r) => <Badge>{r.leaveType}</Badge> },
        {
            key: 'dates', label: 'Dates', render: (r) => (
                <div>
                    <p className="text-sm">{new Date(r.fromDate).toLocaleDateString('en-LK')} — {new Date(r.toDate).toLocaleDateString('en-LK')}</p>
                    <p className="text-xs text-gray-500">{r.numberOfDays} day{r.numberOfDays > 1 ? 's' : ''}{r.isHalfDay ? ' (half)' : ''}</p>
                </div>
            )
        },
        { key: 'reason', label: 'Reason', render: (r) => <span className="text-sm truncate max-w-xs block">{r.reason}</span> },
        { key: 'status', label: 'Status', render: (r) => <Badge variant={statusVariant[r.status]}>{r.status}</Badge> },
        {
            key: 'actions', label: 'Actions', width: '120px', render: (r) => (
                <div className="flex gap-1">
                    {r.status === 'pending' && canApprove && (
                        <>
                            <button onClick={() => setActionModal({ type: 'approve', leave: r })}
                                className="p-1.5 hover:bg-green-50 text-green-600 rounded" title="Approve"><CheckCircle size={16} /></button>
                            <button onClick={() => setActionModal({ type: 'reject', leave: r })}
                                className="p-1.5 hover:bg-red-50 text-red-600 rounded" title="Reject"><XCircle size={16} /></button>
                        </>
                    )}
                    {['pending', 'approved'].includes(r.status) && (
                        <button onClick={() => setActionModal({ type: 'cancel', leave: r })}
                            className="p-1.5 hover:bg-gray-100 rounded" title="Cancel"><Ban size={16} /></button>
                    )}
                </div>
            )
        },
    ];

    const exportSummary = [
        { label: 'Total Requests (shown)', value: leaves.length },
        { label: 'Approved', value: leaves.filter((l) => l.status === 'approved').length },
        { label: 'Pending', value: leaves.filter((l) => l.status === 'pending').length },
        { label: 'Total Leave Days', value: leaves.reduce((s, l) => s + (l.numberOfDays || 0), 0) },
    ];
    const exportSections = [{
        title: 'Leave Requests',
        headers: ['Ref #', 'Code', 'Employee', 'Type', 'From Date', 'To Date', 'Days', 'Reason', 'Status'],
        rows: leaves.map((r) => [
            r.leaveNumber || '',
            r.employeeCode || '',
            r.employeeName || '',
            r.leaveType || '',
            r.fromDate ? new Date(r.fromDate).toLocaleDateString('en-LK') : '',
            r.toDate ? new Date(r.toDate).toLocaleDateString('en-LK') : '',
            r.numberOfDays || 0,
            r.reason || '',
            r.status || '',
        ]),
    }];

    return (
        <div>
            <PageHeader title="Leave Requests" description="Manage employee leave applications"
                actions={
                    <>
                        <ReportExportButtons
                            title="Leave Requests Report"
                            subtitle={filters.status ? `Status: ${filters.status}` : 'All Statuses'}
                            filename="leave-requests-report"
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={leaves.length === 0}
                        />
                        {canApprove && (
                            <Button variant="outline" onClick={() => navigate('/hr-operations?tab=leave_policies')}>
                                <ShieldCheck size={16} className="mr-1.5" /> Leave Policies
                            </Button>
                        )}
                        <Button variant="primary" onClick={() => setIsFormOpen(true)}>
                            <Plus size={16} className="mr-1.5" /> Request Leave
                        </Button>
                    </>
                } />

            <Card>
                <div className="p-4 border-b flex gap-3">
                    <div className="w-48">
                        <Select placeholder="All Statuses"
                            options={[
                                { value: 'pending', label: 'Pending' },
                                { value: 'approved', label: 'Approved' },
                                { value: 'rejected', label: 'Rejected' },
                                { value: 'cancelled', label: 'Cancelled' },
                            ]}
                            value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))} />
                    </div>
                    {filters.status && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setFilters({ status: '', page: 1, limit: 20 })}
                            className="h-[38px]"
                        >
                            <X size={14} className="mr-1" /> Clear
                        </Button>
                    )}
                </div>
                {leaves.length === 0
                    ? <EmptyState icon={Plane} title="No leave requests" description="Submit a leave request" />
                    : <>
                        <Table columns={columns} data={leaves} />
                        <Pagination page={filters.page} totalPages={data?.totalPages || 1} total={data?.total || 0}
                            onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))} />
                    </>}
            </Card>

            <Modal isOpen={isFormOpen} onClose={() => setIsFormOpen(false)} title="New Leave Request" size="md">
                <div className="p-6 space-y-4">
                    <Select label="Employee" required placeholder="Select..."
                        options={empOptions} value={form.employeeId}
                        onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))} />
                    {empBalance && (
                        <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-3 text-xs space-y-1.5">
                            <div className="flex items-center justify-between">
                                <span className="font-semibold text-[#0F2744]">
                                    Policy: {empBalance.policyName}
                                </span>
                                {empBalance.excessLeaveDeduction && (
                                    <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded px-1.5 py-0.5">
                                        Excess deducted in payroll
                                    </span>
                                )}
                            </div>
                            <div className="flex flex-wrap gap-3 text-gray-700">
                                <span>Annual: <strong>{empBalance.remaining?.annual ?? 0}/{empBalance.quotas?.annual ?? 0}d</strong></span>
                                <span>Sick: <strong>{empBalance.remaining?.sick ?? 0}/{empBalance.quotas?.sick ?? 0}d</strong></span>
                                <span>Casual: <strong>{empBalance.remaining?.casual ?? 0}/{empBalance.quotas?.casual ?? 0}d</strong></span>
                            </div>
                        </div>
                    )}
                    <div className="grid grid-cols-2 gap-4">
                        <Select label="Leave Type"
                            options={[
                                { value: 'annual', label: 'Annual' },
                                { value: 'sick', label: 'Sick' },
                                { value: 'casual', label: 'Casual' },
                                { value: 'maternity', label: 'Maternity' },
                                { value: 'paternity', label: 'Paternity' },
                                { value: 'unpaid', label: 'Unpaid' },
                                { value: 'bereavement', label: 'Bereavement' },
                            ]}
                            value={form.leaveType} onChange={(e) => setForm((f) => ({ ...f, leaveType: e.target.value }))} />
                        <div className="flex items-end pb-2">
                            <label className="flex items-center gap-2 text-sm">
                                <input type="checkbox" checked={form.isHalfDay}
                                    onChange={(e) => setForm((f) => ({ ...f, isHalfDay: e.target.checked }))} />
                                Half day
                            </label>
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <Input label="From Date" required type="date" value={form.fromDate}
                            onChange={(e) => setForm((f) => ({ ...f, fromDate: e.target.value }))} />
                        <Input label="To Date" required type="date" value={form.toDate}
                            onChange={(e) => setForm((f) => ({ ...f, toDate: e.target.value }))} />
                    </div>
                    <p className="text-sm">Total days: <strong>{computeDays()}</strong></p>
                    <Textarea label="Reason" required rows={3} value={form.reason}
                        onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} />
                </div>
                <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                    <Button variant="outline" onClick={() => setIsFormOpen(false)}>Cancel</Button>
                    <Button variant="primary" onClick={submitLeave} loading={createM.isPending}>Submit</Button>
                </div>
            </Modal>

            <Modal isOpen={!!actionModal} onClose={() => { setActionModal(null); setRejectReason(''); }}
                title={actionModal?.type === 'approve' ? 'Approve Leave' : actionModal?.type === 'reject' ? 'Reject Leave' : 'Cancel Leave'} size="md">
                <div className="p-6 space-y-4">
                    {actionModal?.type === 'reject' ? (
                        <Textarea label="Rejection Reason" required rows={3} value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)} />
                    ) : (
                        <p>{actionModal?.type === 'approve'
                            ? `Approve ${actionModal?.leave?.numberOfDays} day(s) of ${actionModal?.leave?.leaveType} leave for ${actionModal?.leave?.employeeName}?`
                            : `Cancel this leave request?`}</p>
                    )}
                </div>
                <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                    <Button variant="outline" onClick={() => { setActionModal(null); setRejectReason(''); }}>Close</Button>
                    <Button variant={actionModal?.type === 'reject' ? 'danger' : 'primary'} onClick={handleAction}
                        loading={actions.approve.isPending || actions.reject.isPending || actions.cancel.isPending}>
                        Confirm
                    </Button>
                </div>
            </Modal>
        </div>
    );
}