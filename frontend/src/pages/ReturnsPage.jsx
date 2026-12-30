import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Eye, Edit, RotateCcw, X } from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Select from '../components/ui/Select';
import Input from '../components/ui/Input';
import Textarea from '../components/ui/Textarea';
import Modal from '../components/ui/Modal';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Pagination from '../components/ui/Pagination';
import EmptyState from '../components/ui/EmptyState';
import { useReturns, useUpdateReturn } from '../features/returns/useReturns';
import { useAuthStore } from '../store/authStore';

const statusVariant = {
    draft: 'default', approved: 'info', awaiting_return: 'info',
    received: 'warning', inspecting: 'warning', processed: 'warning',
    completed: 'success', rejected: 'danger', cancelled: 'default',
};

const statusOptions = [
    { value: 'draft', label: 'Draft' },
    { value: 'approved', label: 'Approved' },
    { value: 'awaiting_return', label: 'Awaiting Return' },
    { value: 'received', label: 'Received' },
    { value: 'inspecting', label: 'Inspecting' },
    { value: 'processed', label: 'Processed' },
    { value: 'completed', label: 'Completed' },
    { value: 'rejected', label: 'Rejected' },
    { value: 'cancelled', label: 'Cancelled' },
];

const refundMethodOptions = [
    { value: 'pending', label: 'Pending' },
    { value: 'cash_refund', label: 'Cash Refund' },
    { value: 'bank_refund', label: 'Bank Refund' },
    { value: 'credit_note', label: 'Credit Note' },
    { value: 'invoice_adjustment', label: 'Invoice Adjustment' },
    { value: 'exchange', label: 'Exchange' },
    { value: 'none', label: 'None' },
];

export default function ReturnsPage() {
    const navigate = useNavigate();
    const { user } = useAuthStore();
    const canCreate = ['admin', 'manager', 'sales_manager', 'sales_rep', 'accountant'].includes(user?.role);

    const [filters, setFilters] = useState({ search: '', status: '', page: 1, limit: 15 });
    const [editing, setEditing] = useState(null);
    const [editForm, setEditForm] = useState({
        status: 'draft',
        refundMethod: 'pending',
        requestDate: '',
        customerNotes: '',
        internalNotes: '',
    });

    const { data, isLoading } = useReturns(filters);
    const updateMutation = useUpdateReturn();
    const returns = data?.data || [];

    const fmt = (n) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(n || 0);
    const fmtDate = (d) => new Date(d).toLocaleDateString('en-LK');

    const openEdit = (r) => {
        setEditing(r);
        setEditForm({
            status: r.status || 'draft',
            refundMethod: r.refundMethod || 'pending',
            requestDate: r.requestDate ? new Date(r.requestDate).toISOString().slice(0, 10) : '',
            customerNotes: r.customerNotes || '',
            internalNotes: r.internalNotes || '',
        });
    };

    const handleSaveEdit = async (e) => {
        e.preventDefault();
        if (!editing) return;
        await updateMutation.mutateAsync({ id: editing._id, data: editForm });
        setEditing(null);
    };

    const columns = [
        { key: 'rmaNumber', label: 'RMA #', width: '110px', render: (r) => <span className="text-xs font-medium tabular-nums text-gray-700">{r.rmaNumber}</span> },
        { key: 'requestDate', label: 'Date', render: (r) => fmtDate(r.requestDate) },
        {
            key: 'customer', label: 'Customer',
            render: (r) => (
                <div>
                    <p className="font-medium">{r.customerSnapshot?.name}</p>
                    <p className="text-xs text-gray-500">{r.customerSnapshot?.code}</p>
                </div>
            ),
        },
        { key: 'items', label: 'Items', render: (r) => r.items?.length || 0 },
        { key: 'totalReturnValue', label: 'Return Value', render: (r) => <span className="tabular-nums">{fmt(r.totalReturnValue)}</span> },
        { key: 'netRefundAmount', label: 'Refund', render: (r) => <span className="tabular-nums">{fmt(r.netRefundAmount)}</span> },
        { key: 'status', label: 'Status', render: (r) => <Badge variant={statusVariant[r.status]}>{r.status.replace(/_/g, ' ')}</Badge> },
        {
            key: 'actions', label: 'Actions', width: '100px', render: (r) => (
                <div className="flex items-center gap-1">
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); navigate(`/returns/${r._id}`); }}
                        className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded"
                        title="View Return"
                    >
                        <Eye size={16} />
                    </button>
                    {canCreate && (
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); openEdit(r); }}
                            className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded"
                            title="Edit Return"
                        >
                            <Edit size={16} />
                        </button>
                    )}
                </div>
            ),
        },
    ];

    return (
        <div>
            <PageHeader title="Customer Returns (RMA)" description="Manage return requests and restocking"
                actions={canCreate && (
                    <Button variant="primary" onClick={() => navigate('/returns/new')}>
                        <Plus size={16} className="mr-1.5" /> New Return
                    </Button>
                )} />

            <Card>
                <div className="p-4 border-b flex flex-wrap gap-3">
                    <div className="relative flex-1 min-w-[200px]">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input type="text" placeholder="Search by RMA #, customer or phone..." className="w-full h-[38px] pl-9 pr-3 border border-gray-300 rounded-lg text-sm"
                            value={filters.search} onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))} />
                    </div>
                    <div className="w-56">
                        <Select placeholder="All Statuses"
                            options={[
                                { value: 'draft', label: 'Draft' }, { value: 'approved', label: 'Approved' },
                                { value: 'received', label: 'Received' }, { value: 'processed', label: 'Processed' },
                                { value: 'completed', label: 'Completed' }, { value: 'rejected', label: 'Rejected' },
                            ]}
                            value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))} />
                    </div>
                    {(filters.search || filters.status) && (
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setFilters({ search: '', status: '', page: 1, limit: 15 })}
                            className="h-[38px]"
                        >
                            <X size={14} className="mr-1" /> Clear
                        </Button>
                    )}
                </div>
                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading...</div>
                ) : returns.length === 0 ? (
                    <EmptyState icon={RotateCcw} title="No returns yet" description="Create an RMA when a customer wants to return goods" />
                ) : (
                    <>
                        <Table columns={columns} data={returns} onRowClick={(r) => navigate(`/returns/${r._id}`)} />
                        <Pagination page={filters.page} totalPages={data.totalPages} total={data.total}
                            onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))} />
                    </>
                )}
            </Card>

            <Modal isOpen={!!editing} onClose={() => setEditing(null)} title={`Edit Return — ${editing?.rmaNumber || ''}`} size="md">
                {editing && (
                    <form onSubmit={handleSaveEdit}>
                        <div className="p-6 space-y-4">
                            <div className="bg-gray-50 border rounded-lg p-3 text-sm flex flex-wrap justify-between gap-2">
                                <div>
                                    <p className="font-semibold text-gray-900">{editing.customerSnapshot?.name}</p>
                                    <p className="text-xs text-gray-500">{editing.customerSnapshot?.code} · {editing.items?.length || 0} item(s)</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-xs text-gray-500">Refund Amount</p>
                                    <p className="font-bold text-gray-900 tabular-nums">{fmt(editing.netRefundAmount)}</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Select
                                    label="Status"
                                    options={statusOptions}
                                    value={editForm.status}
                                    onChange={(e) => setEditForm((f) => ({ ...f, status: e.target.value }))}
                                />
                                <Select
                                    label="Refund Method"
                                    options={refundMethodOptions}
                                    value={editForm.refundMethod}
                                    onChange={(e) => setEditForm((f) => ({ ...f, refundMethod: e.target.value }))}
                                />
                            </div>

                            <Input
                                label="Request Date"
                                type="date"
                                value={editForm.requestDate}
                                onChange={(e) => setEditForm((f) => ({ ...f, requestDate: e.target.value }))}
                            />

                            <Textarea
                                label="Customer Notes"
                                rows={2}
                                value={editForm.customerNotes}
                                onChange={(e) => setEditForm((f) => ({ ...f, customerNotes: e.target.value }))}
                            />

                            <Textarea
                                label="Internal Notes"
                                rows={2}
                                value={editForm.internalNotes}
                                onChange={(e) => setEditForm((f) => ({ ...f, internalNotes: e.target.value }))}
                            />
                        </div>
                        <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                            <Button type="button" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                            <Button type="submit" variant="primary" loading={updateMutation.isPending}>Save Changes</Button>
                        </div>
                    </form>
                )}
            </Modal>
        </div>
    );
}