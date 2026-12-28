import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, FileCheck, CheckCircle, XCircle, AlertCircle, Clock, ExternalLink, Trash2, X } from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Textarea from '../components/ui/Textarea';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import { customersApi } from '../features/customers/customersApi';
import { suppliersApi } from '../features/suppliers/suppliersApi';
import api from '../api/axios';

const initialChequeForm = () => ({
    direction: 'incoming',
    chequeNumber: '',
    chequeDate: new Date().toISOString().split('T')[0],
    amount: '',
    customerId: '',
    supplierId: '',
    payeeName: '',
    bankName: '',
    branchName: '',
    status: 'pending',
    notes: '',
});

export default function ChequesPage() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [filters, setFilters] = useState({ status: '', direction: '', search: '', startDate: '', endDate: '', page: 1, limit: 15 });
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [addForm, setAddForm] = useState(initialChequeForm);
    const [statusModal, setStatusModal] = useState(null);
    const [newStatus, setNewStatus] = useState('');
    const [statusDate, setStatusDate] = useState(new Date().toISOString().split('T')[0]);
    const [bouncedReason, setBouncedReason] = useState('');
    const [depositedBankAccountId, setDepositedBankAccountId] = useState('');

    const { data: bankAccountsData } = useQuery({
        queryKey: ['bank-accounts'],
        queryFn: async () => (await api.get('/bank-accounts')).data
    });
    const bankAccounts = bankAccountsData?.data || [];
    const bankOptions = bankAccounts.map(a => ({ value: a._id, label: `${a.accountName} (${a.bankName})` }));

    const { data: customersData } = useQuery({
        queryKey: ['customers', 'cheque-select'],
        queryFn: () => customersApi.list({ limit: 500 }),
        enabled: isAddModalOpen && addForm.direction === 'incoming',
    });
    const { data: suppliersData } = useQuery({
        queryKey: ['suppliers', 'cheque-select'],
        queryFn: () => suppliersApi.list({ limit: 500 }),
        enabled: isAddModalOpen && addForm.direction === 'outgoing',
    });
    const customerOptions = (customersData?.data || []).map((c) => ({ value: c._id, label: c.displayName }));
    const supplierOptions = (suppliersData?.data || []).map((s) => ({ value: s._id, label: s.displayName }));

    const hasDateFilter = Boolean(filters.startDate || filters.endDate);
    const hasFilters = Boolean(filters.status || filters.direction || filters.search || hasDateFilter);

    const { data, isLoading } = useQuery({
        queryKey: ['cheques', filters.status, filters.direction, filters.search, hasDateFilter ? 1 : filters.page, hasDateFilter ? 1000 : filters.limit],
        queryFn: async () => {
            const { data } = await api.get('/cheques', {
                params: {
                    status: filters.status || undefined,
                    direction: filters.direction || undefined,
                    search: filters.search || undefined,
                    page: hasDateFilter ? 1 : filters.page,
                    limit: hasDateFilter ? 1000 : filters.limit,
                },
            });
            return data;
        }
    });

    const createChequeMutation = useMutation({
        mutationFn: async (payload) => (await api.post('/cheques', payload)).data,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['cheques'] });
            toast.success('Cheque added successfully');
            setIsAddModalOpen(false);
            setAddForm(initialChequeForm());
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to add cheque'),
    });

    const updateStatusMutation = useMutation({
        mutationFn: async ({ id, data }) => {
            const res = await api.put(`/cheques/${id}/status`, data);
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['cheques'] });
            toast.success('Cheque status updated');
            setStatusModal(null);
        }
    });

    const deleteMutation = useMutation({
        mutationFn: async (id) => (await api.delete(`/cheques/${id}`)).data,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['cheques'] });
            queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
            toast.success('Cheque record deleted');
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Delete failed')
    });

    const rawCheques = data?.data || [];
    const cheques = useMemo(() => {
        return rawCheques.filter((r) => {
            if (filters.startDate && new Date(r.chequeDate) < new Date(`${filters.startDate}T00:00:00`)) return false;
            if (filters.endDate && new Date(r.chequeDate) > new Date(`${filters.endDate}T23:59:59.999`)) return false;
            return true;
        });
    }, [rawCheques, filters.startDate, filters.endDate]);
    const fmt = (n) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR' }).format(n || 0);

    const columns = [
        { 
            key: 'chequeNumber', 
            label: 'Cheque #', 
            render: (r) => (
                <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-gray-700">{r.chequeNumber}</span>
                    {r.paymentId && (
                        <button 
                            onClick={() => navigate(`/payments/${r.paymentId?._id || r.paymentId}`)}
                            className="p-1 text-primary-400 hover:text-primary-600 hover:bg-primary-50 rounded transition-colors"
                            title="View Payment"
                        >
                            <ExternalLink size={12} />
                        </button>
                    )}
                </div>
            )
        },
        { key: 'chequeDate', label: 'Date', render: (r) => new Date(r.chequeDate).toLocaleDateString() },
        { key: 'party', label: 'Party', render: (r) => r.payeeName || r.customerId?.displayName || r.supplierId?.displayName || '—' },
        { key: 'bank', label: 'Bank', render: (r) => <div><p className="text-sm">{r.bankName}</p><p className="text-xs text-gray-500">{r.branchName}</p></div> },
        { key: 'amount', label: 'Amount', render: (r) => <span className="font-bold">{fmt(r.amount)}</span> },
        { key: 'direction', label: 'Type', render: (r) => <Badge variant={r.direction === 'incoming' ? 'success' : 'warning'}>{r.direction}</Badge> },
        { key: 'status', label: 'Status', render: (r) => (
            <Badge variant={r.status === 'cleared' ? 'success' : r.status === 'bounced' ? 'danger' : 'info'}>
                {r.status.toUpperCase()}
            </Badge>
        )},
        { key: 'actions', label: 'Actions', render: (r) => (
            <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => { setStatusModal(r); setNewStatus(r.status); }}>
                    Update Status
                </Button>
                <button 
                    onClick={() => { if(window.confirm('Delete this cheque record?')) deleteMutation.mutate(r._id) }}
                    className="p-1.5 hover:bg-red-50 rounded text-red-400 hover:text-red-600 transition-colors"
                    title="Delete Cheque"
                    disabled={deleteMutation.isPending}
                >
                    <Trash2 size={16} />
                </button>
            </div>
        )}
    ];

    const handleAddCheque = (e) => {
        e.preventDefault();
        if (!addForm.chequeNumber.trim()) {
            toast.error('Cheque number is required');
            return;
        }
        if (!addForm.chequeDate) {
            toast.error('Cheque date is required');
            return;
        }
        const numericAmount = Number(addForm.amount);
        if (!numericAmount || numericAmount <= 0) {
            toast.error('Enter a valid amount greater than 0');
            return;
        }

        const payload = {
            direction: addForm.direction,
            chequeNumber: addForm.chequeNumber.trim(),
            chequeDate: addForm.chequeDate,
            amount: numericAmount,
            payeeName: addForm.payeeName.trim() || undefined,
            bankName: addForm.bankName.trim() || undefined,
            branchName: addForm.branchName.trim() || undefined,
            status: addForm.status || 'pending',
            notes: addForm.notes.trim() || undefined,
        };
        if (addForm.direction === 'incoming' && addForm.customerId) {
            payload.customerId = addForm.customerId;
        }
        if (addForm.direction === 'outgoing' && addForm.supplierId) {
            payload.supplierId = addForm.supplierId;
        }

        createChequeMutation.mutate(payload);
    };

    const handleUpdateStatus = () => {
        const payload = { status: newStatus };
        if (newStatus === 'cleared') {
            payload.clearedDate = statusDate;
            payload.depositedBankAccountId = depositedBankAccountId;
        }
        if (newStatus === 'bounced') {
            payload.bouncedDate = statusDate;
            payload.bouncedReason = bouncedReason;
        }
        updateStatusMutation.mutate({ id: statusModal._id, data: payload });
    };

    const exportSummary = [
        { label: 'Cheques (shown)', value: cheques.length },
        { label: 'Pending', value: cheques.filter((c) => c.status === 'pending').length },
        { label: 'Cleared', value: cheques.filter((c) => c.status === 'cleared').length },
        { label: 'Total Amount (shown)', value: fmt(cheques.reduce((s, c) => s + (c.amount || 0), 0)) },
    ];
    const exportSections = [{
        title: 'Cheque Registry',
        headers: ['Cheque #', 'Date', 'Type', 'Party', 'Bank', 'Branch', 'Amount (LKR)', 'Status'],
        rows: cheques.map((r) => [
            r.chequeNumber || '',
            r.chequeDate ? new Date(r.chequeDate).toLocaleDateString('en-LK') : '',
            r.direction || '',
            r.payeeName || r.customerId?.displayName || r.supplierId?.displayName || '—',
            r.bankName || '',
            r.branchName || '',
            Number(r.amount || 0).toFixed(2),
            r.status || '',
        ]),
    }];

    return (
        <div className="space-y-6">
            <PageHeader 
                title="Cheque Management" 
                description="Track and manage incoming and outgoing cheques"
                icon={FileCheck}
                actions={
                    <>
                        <ReportExportButtons
                            title="Cheque Registry Report"
                            subtitle={filters.status ? `Status: ${filters.status}` : 'All Cheques'}
                            filename="cheques-report"
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={cheques.length === 0}
                        />
                        <Button
                            variant="primary"
                            onClick={() => {
                                setAddForm(initialChequeForm());
                                setIsAddModalOpen(true);
                            }}
                        >
                            <Plus size={16} className="mr-1.5" /> Add Cheque
                        </Button>
                    </>
                }
            />

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 flex items-center gap-3 min-w-0">
                    <div className="p-2 bg-blue-100/80 text-blue-700 rounded-lg shrink-0"><Clock size={18} /></div>
                    <div className="min-w-0">
                        <p className="text-xs font-medium">Pending</p>
                        <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5">{cheques.filter(c => c.status === 'pending').length}</p>
                        <p className="text-xs opacity-75">Awaiting clear</p>
                    </div>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 flex items-center gap-3 min-w-0">
                    <div className="p-2 bg-green-100/80 text-green-700 rounded-lg shrink-0"><CheckCircle size={18} /></div>
                    <div className="min-w-0">
                        <p className="text-xs font-medium">Cleared</p>
                        <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5">{cheques.filter(c => c.status === 'cleared').length}</p>
                        <p className="text-xs opacity-75">Completed</p>
                    </div>
                </div>
                <div className="border rounded-lg p-3.5 bg-red-50 text-red-700 border-red-200 flex items-center gap-3 min-w-0">
                    <div className="p-2 bg-red-100/80 text-red-700 rounded-lg shrink-0"><XCircle size={18} /></div>
                    <div className="min-w-0">
                        <p className="text-xs font-medium">Bounced</p>
                        <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5">{cheques.filter(c => c.status === 'bounced').length}</p>
                        <p className="text-xs opacity-75">Returned</p>
                    </div>
                </div>
                <div className="border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 flex items-center gap-3 min-w-0">
                    <div className="p-2 bg-yellow-100/80 text-yellow-700 rounded-lg shrink-0"><AlertCircle size={18} /></div>
                    <div className="min-w-0">
                        <p className="text-xs font-medium">Incoming</p>
                        <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5">{cheques.filter(c => c.direction === 'incoming').length}</p>
                        <p className="text-xs opacity-75">Received cheques</p>
                    </div>
                </div>
            </div>

            <Card>
                <div className="p-4 border-b border-gray-200 flex flex-wrap lg:flex-nowrap gap-2.5 items-end">
                    <div className="flex-1 min-w-[160px]">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">Search</label>
                        <div className="relative">
                            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
                            <input
                                type="text"
                                placeholder="Search cheques..."
                                className="w-full h-[38px] pl-8 pr-2.5 border border-gray-300 rounded-lg text-[13px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                value={filters.search}
                                onChange={(e) => setFilters({ ...filters, search: e.target.value, page: 1 })}
                            />
                        </div>
                    </div>
                    <div className="w-[132px] shrink-0">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">From Date</label>
                        <input
                            type="date"
                            className="w-full h-[38px] px-2 border border-gray-300 rounded-lg text-[12px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                            value={filters.startDate}
                            onChange={(e) => setFilters({ ...filters, startDate: e.target.value, page: 1 })}
                        />
                    </div>
                    <div className="w-[132px] shrink-0">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">To Date</label>
                        <input
                            type="date"
                            className="w-full h-[38px] px-2 border border-gray-300 rounded-lg text-[12px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                            value={filters.endDate}
                            onChange={(e) => setFilters({ ...filters, endDate: e.target.value, page: 1 })}
                        />
                    </div>
                    <div className="w-[140px] shrink-0">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">Status</label>
                        <Select
                            placeholder="All Statuses"
                            selectClassName="text-[12px] py-1.5 h-[38px]"
                            options={[
                                { value: 'pending', label: 'Pending' },
                                { value: 'cleared', label: 'Cleared' },
                                { value: 'bounced', label: 'Bounced' },
                            ]}
                            value={filters.status}
                            onChange={(e) => setFilters({ ...filters, status: e.target.value, page: 1 })}
                        />
                    </div>
                    <div className="w-[132px] shrink-0">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">Type</label>
                        <Select
                            placeholder="All Types"
                            selectClassName="text-[12px] py-1.5 h-[38px]"
                            options={[
                                { value: 'incoming', label: 'Incoming' },
                                { value: 'outgoing', label: 'Outgoing' },
                            ]}
                            value={filters.direction}
                            onChange={(e) => setFilters({ ...filters, direction: e.target.value, page: 1 })}
                        />
                    </div>
                    {hasFilters && (
                        <Button
                            variant="outline"
                            size="sm"
                            title="Clear Filters"
                            onClick={() => setFilters({ status: '', direction: '', search: '', startDate: '', endDate: '', page: 1, limit: 15 })}
                            className="h-[38px] px-2.5 shrink-0 text-red-600 border-red-200 hover:bg-red-50"
                        >
                            <X size={14} />
                        </Button>
                    )}
                </div>
                
                {isLoading ? (
                    <div className="py-20 text-center text-gray-500">Loading cheques...</div>
                ) : (
                    <Table columns={columns} data={cheques} />
                )}
            </Card>

            {/* Add Cheque Modal */}
            <Modal
                isOpen={isAddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                title="Add Cheque"
                size="lg"
            >
                <form onSubmit={handleAddCheque}>
                    <div className="p-6 space-y-4">
                        <div className="grid grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => setAddForm((f) => ({ ...f, direction: 'incoming', supplierId: '', payeeName: '' }))}
                                className={`p-3 border rounded-lg text-left transition ${
                                    addForm.direction === 'incoming'
                                        ? 'border-green-500 bg-green-50'
                                        : 'border-gray-200 hover:bg-gray-50'
                                }`}
                            >
                                <p className="font-medium text-sm text-gray-900">Incoming Cheque</p>
                                <p className="text-xs text-gray-500">Received from customer</p>
                            </button>
                            <button
                                type="button"
                                onClick={() => setAddForm((f) => ({ ...f, direction: 'outgoing', customerId: '', payeeName: '' }))}
                                className={`p-3 border rounded-lg text-left transition ${
                                    addForm.direction === 'outgoing'
                                        ? 'border-amber-500 bg-amber-50'
                                        : 'border-gray-200 hover:bg-gray-50'
                                }`}
                            >
                                <p className="font-medium text-sm text-gray-900">Outgoing Cheque</p>
                                <p className="text-xs text-gray-500">Paid to supplier / payee</p>
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input
                                label="Cheque Number"
                                required
                                placeholder="e.g. 001234"
                                value={addForm.chequeNumber}
                                onChange={(e) => setAddForm((f) => ({ ...f, chequeNumber: e.target.value }))}
                            />
                            <Input
                                label="Cheque Date"
                                type="date"
                                required
                                value={addForm.chequeDate}
                                onChange={(e) => setAddForm((f) => ({ ...f, chequeDate: e.target.value }))}
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input
                                label="Amount (LKR)"
                                type="number"
                                step="0.01"
                                min="0.01"
                                required
                                placeholder="0.00"
                                value={addForm.amount}
                                onChange={(e) => setAddForm((f) => ({ ...f, amount: e.target.value }))}
                            />
                            <Select
                                label="Status"
                                options={[
                                    { value: 'pending', label: 'Pending' },
                                    { value: 'deposited', label: 'Deposited' },
                                    { value: 'cleared', label: 'Cleared' },
                                    { value: 'bounced', label: 'Bounced' },
                                ]}
                                value={addForm.status}
                                onChange={(e) => setAddForm((f) => ({ ...f, status: e.target.value }))}
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {addForm.direction === 'incoming' ? (
                                <Select
                                    label="Customer (optional)"
                                    placeholder="Select customer..."
                                    options={customerOptions}
                                    value={addForm.customerId}
                                    onChange={(e) => {
                                        const id = e.target.value;
                                        const found = customerOptions.find((c) => c.value === id);
                                        setAddForm((f) => ({
                                            ...f,
                                            customerId: id,
                                            payeeName: found ? found.label : f.payeeName,
                                        }));
                                    }}
                                />
                            ) : (
                                <Select
                                    label="Supplier (optional)"
                                    placeholder="Select supplier..."
                                    options={supplierOptions}
                                    value={addForm.supplierId}
                                    onChange={(e) => {
                                        const id = e.target.value;
                                        const found = supplierOptions.find((s) => s.value === id);
                                        setAddForm((f) => ({
                                            ...f,
                                            supplierId: id,
                                            payeeName: found ? found.label : f.payeeName,
                                        }));
                                    }}
                                />
                            )}
                            <Input
                                label="Party / Payee Name"
                                placeholder="Name on cheque"
                                value={addForm.payeeName}
                                onChange={(e) => setAddForm((f) => ({ ...f, payeeName: e.target.value }))}
                            />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input
                                label="Bank Name"
                                placeholder="e.g. Commercial Bank"
                                value={addForm.bankName}
                                onChange={(e) => setAddForm((f) => ({ ...f, bankName: e.target.value }))}
                            />
                            <Input
                                label="Branch Name (optional)"
                                placeholder="e.g. Colombo Main"
                                value={addForm.branchName}
                                onChange={(e) => setAddForm((f) => ({ ...f, branchName: e.target.value }))}
                            />
                        </div>

                        <Textarea
                            label="Notes (optional)"
                            rows={2}
                            placeholder="Any notes..."
                            value={addForm.notes}
                            onChange={(e) => setAddForm((f) => ({ ...f, notes: e.target.value }))}
                        />
                    </div>

                    <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                        <Button variant="outline" type="button" onClick={() => setIsAddModalOpen(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" variant="primary" loading={createChequeMutation.isPending}>
                            <Plus size={16} className="mr-1.5" /> Save Cheque
                        </Button>
                    </div>
                </form>
            </Modal>

            <Modal 
                isOpen={!!statusModal} 
                onClose={() => setStatusModal(null)} 
                title={`Update Cheque — ${statusModal?.chequeNumber}`}
                size="sm"
            >
                <div className="p-6 space-y-4">
                    <Select 
                        label="New Status"
                        options={[
                            { value: 'pending', label: 'Pending' },
                            { value: 'cleared', label: 'Cleared' },
                            { value: 'bounced', label: 'Bounced' },
                            { value: 'cancelled', label: 'Cancelled' },
                        ]}
                        value={newStatus}
                        onChange={(e) => setNewStatus(e.target.value)}
                    />
                    
                    {(newStatus === 'cleared' || newStatus === 'bounced') && (
                        <Input 
                            label={newStatus === 'cleared' ? 'Cleared Date' : 'Bounced Date'}
                            type="date"
                            value={statusDate}
                            onChange={(e) => setStatusDate(e.target.value)}
                        />
                    )}

                    {newStatus === 'cleared' && (
                        <Select 
                            label="Deposit To Account"
                            required
                            placeholder="Select bank account..."
                            options={bankOptions}
                            value={depositedBankAccountId}
                            onChange={(e) => setDepositedBankAccountId(e.target.value)}
                        />
                    )}

                    {newStatus === 'bounced' && (
                        <Input 
                            label="Reason for Bouncing"
                            placeholder="e.g., Insufficient funds"
                            value={bouncedReason}
                            onChange={(e) => setBouncedReason(e.target.value)}
                        />
                    )}

                    <div className="pt-4 flex gap-2">
                        <Button variant="primary" fullWidth onClick={handleUpdateStatus} loading={updateStatusMutation.isPending}>
                            Update Status
                        </Button>
                        <Button variant="outline" fullWidth onClick={() => setStatusModal(null)}>
                            Cancel
                        </Button>
                    </div>
                </div>
            </Modal>
        </div>
    );
}
