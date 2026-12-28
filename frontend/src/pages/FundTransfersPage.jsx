import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, ArrowRightLeft, Trash2, Edit2 } from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import api from '../api/axios';

export default function FundTransfersPage({ embedded = false }) {
    const queryClient = useQueryClient();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [formData, setFormData] = useState({
        fromBankAccountId: '', toBankAccountId: '', amount: '', reference: '', notes: ''
    });

    const { data: accountsData } = useQuery({ queryKey: ['bank-accounts'], queryFn: async () => (await api.get('/bank-accounts')).data });
    const { data, isLoading } = useQuery({ queryKey: ['fund-transfers'], queryFn: async () => (await api.get('/fund-transfers')).data });

    const createMutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.post('/fund-transfers', payload);
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['fund-transfers'] });
            queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
            toast.success('Transfer completed');
            closeModal();
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Transfer failed'),
    });

    const deleteMutation = useMutation({
        mutationFn: async (id) => (await api.delete(`/fund-transfers/${id}`)).data,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['fund-transfers'] });
            queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
            toast.success('Transfer reversed');
            setDeleting(null);
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to reverse transfer'),
    });

    const updateMutation = useMutation({
        mutationFn: async ({ id, data }) => (await api.put(`/fund-transfers/${id}`, data)).data,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['fund-transfers'] });
            toast.success('Transfer updated');
            closeModal();
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to update transfer'),
    });

    const openEdit = (transfer) => {
        setEditingId(transfer._id);
        setFormData({
            fromBankAccountId: transfer.fromBankAccountId?._id || transfer.fromBankAccountId,
            toBankAccountId: transfer.toBankAccountId?._id || transfer.toBankAccountId,
            amount: transfer.amount,
            reference: transfer.reference || '',
            notes: transfer.notes || ''
        });
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setEditingId(null);
        setFormData({ fromBankAccountId: '', toBankAccountId: '', amount: '', reference: '', notes: '' });
    };

    const transfers = data?.data || [];
    const accounts = accountsData?.data || [];
    const fmt = (n) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR' }).format(n || 0);

    const fromOptions = accounts
        .filter((a) => editingId || a._id !== formData.toBankAccountId)
        .map((a) => ({
            value: a._id,
            label: `${a.accountName} (${(a.category || '').toUpperCase()} - Balance: ${fmt(a.currentBalance)})`,
        }));
    const toOptions = accounts
        .filter((a) => editingId || a._id !== formData.fromBankAccountId)
        .map((a) => ({
            value: a._id,
            label: `${a.accountName} (${(a.category || '').toUpperCase()} - Balance: ${fmt(a.currentBalance)})`,
        }));
    const hasEnoughAccounts = accounts.length >= 2;
    const selectedFrom = accounts.find((a) => a._id === formData.fromBankAccountId);

    const columns = [
        { key: 'transferNumber', label: 'Ref #', render: (r) => <span className="tabular-nums font-semibold text-gray-800">{r.transferNumber}</span> },
        { key: 'date', label: 'Date', render: (r) => new Date(r.transferDate).toLocaleDateString('en-LK') },
        { key: 'from', label: 'From Account', render: (r) => <div><p className="font-medium">{r.fromBankAccountId?.accountName}</p><Badge variant="default" className="text-[10px] uppercase">{r.fromBankAccountId?.category}</Badge></div> },
        { key: 'arrow', label: '', render: () => <ArrowRightLeft size={16} className="text-gray-400" /> },
        { key: 'to', label: 'To Account', render: (r) => <div><p className="font-medium">{r.toBankAccountId?.accountName}</p><Badge variant="default" className="text-[10px] uppercase">{r.toBankAccountId?.category}</Badge></div> },
        { key: 'amount', label: 'Amount', render: (r) => <span className="font-bold tabular-nums text-primary-600">{fmt(r.amount)}</span> },
        { key: 'reference', label: 'Reference', render: (r) => r.reference || '—' },
        {
            key: 'actions', label: 'Actions', render: (r) => (
                <div className="flex gap-1 justify-end">
                    <button onClick={() => openEdit(r)} className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded" title="Edit">
                        <Edit2 size={16} />
                    </button>
                    <button
                        onClick={() => setDeleting(r)}
                        className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded"
                        title="Reverse Transfer"
                        disabled={deleteMutation.isPending}
                    >
                        <Trash2 size={16} />
                    </button>
                </div>
            )
        },
    ];

    const handleSubmit = (e) => {
        if (e?.preventDefault) e.preventDefault();
        if (editingId) {
            updateMutation.mutate({ id: editingId, data: { reference: formData.reference, notes: formData.notes } });
            return;
        }
        if (!hasEnoughAccounts) {
            return toast.error('Add at least 2 bank accounts before transferring funds');
        }
        if (!formData.fromBankAccountId || !formData.toBankAccountId || !formData.amount) {
            return toast.error('Please fill all required fields');
        }
        if (formData.fromBankAccountId === formData.toBankAccountId) {
            return toast.error('Source and destination accounts must be different');
        }
        const amt = Number(formData.amount);
        if (!amt || amt <= 0) {
            return toast.error('Enter a valid amount greater than 0');
        }
        if (selectedFrom && amt > Number(selectedFrom.currentBalance || 0)) {
            return toast.error(`Insufficient balance in ${selectedFrom.accountName} (${fmt(selectedFrom.currentBalance)})`);
        }
        createMutation.mutate({ ...formData, amount: amt });
    };

    return (
        <div className="space-y-6">
            {embedded ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h3 className="text-lg font-semibold text-gray-900">Fund Transfers</h3>
                        <p className="text-sm text-gray-500">Transfer money between your bank accounts</p>
                    </div>
                    <Button variant="primary" onClick={() => setIsModalOpen(true)}>
                        <Plus size={16} className="mr-1.5" /> New Transfer
                    </Button>
                </div>
            ) : (
                <PageHeader
                    title="Fund Transfers"
                    description="Transfer money between your bank accounts"
                    icon={ArrowRightLeft}
                    actions={
                        <Button variant="primary" onClick={() => setIsModalOpen(true)}>
                            <Plus size={16} className="mr-1.5" /> New Transfer
                        </Button>
                    }
                />
            )}

            <Card>
                {isLoading ? (
                    <div className="py-20 text-center">Loading transfers...</div>
                ) : (
                    <Table columns={columns} data={transfers} />
                )}
            </Card>

            <Modal isOpen={isModalOpen} onClose={closeModal} title={editingId ? 'Edit Fund Transfer' : 'New Fund Transfer'} size="md">
                <form onSubmit={handleSubmit}>
                    <div className="p-6 space-y-4">
                        {!editingId && !hasEnoughAccounts ? (
                            <div className="bg-red-50 p-3 rounded-lg border border-red-200 text-xs text-red-800">
                                <strong>At least 2 bank accounts required.</strong> You currently have only {accounts.length} bank account{accounts.length === 1 ? '' : 's'}. Please add a second account under <strong>Accounts</strong> before transferring funds.
                            </div>
                        ) : (
                            <div className="bg-amber-50 p-3 rounded-lg border border-amber-200 text-xs text-amber-800">
                                {editingId
                                    ? 'You can update the reference or notes for this transfer.'
                                    : 'Select two different bank accounts to move funds. Source and destination cannot be the same.'}
                            </div>
                        )}

                        <Select
                            label="From Account"
                            required
                            placeholder="Select source account..."
                            options={fromOptions}
                            value={formData.fromBankAccountId}
                            onChange={(e) => {
                                const val = e.target.value;
                                setFormData((f) => ({
                                    ...f,
                                    fromBankAccountId: val,
                                    toBankAccountId: f.toBankAccountId === val ? '' : f.toBankAccountId,
                                }));
                            }}
                            disabled={!!editingId}
                        />

                        <Select
                            label="To Account"
                            required
                            placeholder={!editingId && !hasEnoughAccounts ? 'Add another account first...' : 'Select destination account...'}
                            options={toOptions}
                            value={formData.toBankAccountId}
                            onChange={(e) => setFormData((f) => ({ ...f, toBankAccountId: e.target.value }))}
                            disabled={!!editingId || (!editingId && !hasEnoughAccounts)}
                        />

                        <Input
                            label="Amount to Transfer (LKR)"
                            required
                            type="number"
                            step="0.01"
                            min="0.01"
                            placeholder="0.00"
                            value={formData.amount}
                            onChange={(e) => setFormData((f) => ({ ...f, amount: e.target.value }))}
                            disabled={!!editingId}
                        />

                        <Input
                            label="Reference"
                            placeholder="e.g., Monthly saving transfer"
                            value={formData.reference}
                            onChange={(e) => setFormData((f) => ({ ...f, reference: e.target.value }))}
                        />
                    </div>

                    <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                        <Button type="button" variant="outline" onClick={closeModal}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="primary"
                            disabled={!editingId && !hasEnoughAccounts}
                            loading={createMutation.isPending || updateMutation.isPending}
                        >
                            {editingId ? 'Update Transfer' : 'Execute Transfer'}
                        </Button>
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                onConfirm={() => deleteMutation.mutate(deleting._id)}
                title="Reverse Fund Transfer"
                message={`Reverse transfer ${deleting?.transferNumber || ''} (${fmt(deleting?.amount)})? Balances will be restored in both accounts.`}
                variant="danger"
                loading={deleteMutation.isPending}
            />
        </div>
    );
}
