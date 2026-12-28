import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Eye, Plus, Landmark, CreditCard, PiggyBank, History, Edit2, Trash2, ArrowRightLeft } from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import FundTransfersPage from './FundTransfersPage';
import BankTransactionsModal from '../features/bankAccounts/BankTransactionsModal';
import api from '../api/axios';

const categoryIcons = {
    received: { icon: CreditCard, color: 'text-green-600', bg: 'bg-green-50' },
    payment: { icon: History, color: 'text-blue-600', bg: 'bg-blue-50' },
    saving: { icon: PiggyBank, color: 'text-amber-600', bg: 'bg-amber-50' }
};

export default function BankAccountsPage() {
    const queryClient = useQueryClient();
    const [searchParams, setSearchParams] = useSearchParams();
    const activeTab = searchParams.get('tab') === 'transfers' ? 'transfers' : 'accounts';
    const setActiveTab = (tab) => setSearchParams(tab === 'transfers' ? { tab: 'transfers' } : {});

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [isView, setIsView] = useState(false);
    const [selectedAccountForTxns, setSelectedAccountForTxns] = useState(null);
    const [formData, setFormData] = useState({
        accountName: '', accountNumber: '', bankName: '', branchName: '', category: 'received', currentBalance: 0
    });

    const { data, isLoading } = useQuery({
        queryKey: ['bank-accounts'],
        queryFn: async () => {
            const { data } = await api.get('/bank-accounts');
            return data;
        }
    });

    const createMutation = useMutation({
        mutationFn: async (data) => {
            const res = await api.post('/bank-accounts', data);
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
            toast.success('Bank account added');
            closeModal();
        }
    });

    const updateMutation = useMutation({
        mutationFn: async ({ id, data }) => (await api.put(`/bank-accounts/${id}`, data)).data,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
            toast.success('Bank account updated');
            closeModal();
        }
    });

    const deleteMutation = useMutation({
        mutationFn: async (id) => (await api.delete(`/bank-accounts/${id}`)).data,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
            toast.success('Bank account deleted');
        }
    });

    const openView = (account) => {
        setIsView(true);
        setEditingId(account._id);
        setFormData({
            accountName: account.accountName,
            accountNumber: account.accountNumber,
            bankName: account.bankName,
            branchName: account.branchName,
            category: account.category,
            currentBalance: account.currentBalance || 0
        });
        setIsModalOpen(true);
    };

    const openEdit = (account) => {
        setIsView(false);
        setEditingId(account._id);
        setFormData({
            accountName: account.accountName,
            accountNumber: account.accountNumber,
            bankName: account.bankName,
            branchName: account.branchName,
            category: account.category,
            currentBalance: account.currentBalance || 0
        });
        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
        setEditingId(null);
        setIsView(false);
        setFormData({ accountName: '', accountNumber: '', bankName: '', branchName: '', category: 'received', currentBalance: 0 });
    };

    const accounts = data?.data || [];
    const fmt = (n) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR' }).format(n || 0);

    const columns = [
        { key: 'category', label: 'Category', render: (r) => {
            const cfg = categoryIcons[r.category];
            const Icon = cfg.icon;
            return (
                <div className="flex items-center gap-2">
                    <div className={`p-1.5 ${cfg.bg} ${cfg.color} rounded-lg`}><Icon size={16} /></div>
                    <span className="capitalize text-xs font-bold">{r.category}</span>
                </div>
            );
        }},
        { key: 'bankName', label: 'Bank', render: (r) => <div><p className="font-bold text-gray-900">{r.bankName}</p><p className="text-xs text-gray-500">{r.branchName}</p></div> },
        { key: 'accountName', label: 'Account Name', render: (r) => r.accountName },
        { key: 'accountNumber', label: 'Account Number', render: (r) => <span className="font-mono text-gray-600">{r.accountNumber}</span> },
        { key: 'balance', label: 'Balance', render: (r) => <span className="font-bold text-gray-900">{fmt(r.currentBalance)}</span> },
        { key: 'status', label: 'Status', render: (r) => <Badge variant={r.isActive ? 'success' : 'default'}>{r.isActive ? 'Active' : 'Inactive'}</Badge> },
        { key: 'actions', label: 'Actions', width: '150px', render: (r) => (
            <div className="flex gap-1 justify-end">
                <button
                    onClick={(e) => { e.stopPropagation(); setSelectedAccountForTxns(r); }}
                    className="p-1.5 hover:bg-blue-50 text-blue-600 rounded-lg transition-colors"
                    title="View Transactions"
                >
                    <History size={16} />
                </button>
                <button onClick={(e) => { e.stopPropagation(); openView(r); }} className="p-1.5 hover:bg-gray-100 text-gray-500 rounded-lg transition-colors" title="View Account"><Eye size={16} /></button>
                <button onClick={(e) => { e.stopPropagation(); openEdit(r); }} className="p-1.5 hover:bg-primary-50 text-primary-600 rounded-lg transition-colors" title="Edit"><Edit2 size={16} /></button>
                <button 
                    onClick={(e) => { e.stopPropagation(); if(window.confirm(`Delete ${r.accountName}?`)) deleteMutation.mutate(r._id) }} 
                    className="p-1.5 hover:bg-red-50 text-red-600 rounded-lg transition-colors"
                    title="Delete"
                    disabled={deleteMutation.isPending}
                ><Trash2 size={16} /></button>
            </div>
        )},
    ];

    return (
        <div className="space-y-6">
            <PageHeader 
                title="Bank Accounts" 
                description="Manage Received, Payment, and Saving bank accounts and fund transfers"
                icon={Landmark}
                actions={
                    activeTab === 'accounts' && (
                        <Button variant="primary" onClick={() => { setIsView(false); setIsModalOpen(true); }}>
                            <Plus size={16} className="mr-1.5" /> Add Account
                        </Button>
                    )
                }
            />

            {/* Sub-navigation Tabs */}
            <div className="border-b border-gray-200 flex gap-2">
                <button
                    type="button"
                    onClick={() => setActiveTab('accounts')}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition ${
                        activeTab === 'accounts'
                            ? 'border-primary-600 text-primary-600'
                            : 'border-transparent text-gray-500 hover:text-gray-800 hover:border-gray-300'
                    }`}
                >
                    <Landmark size={16} /> Accounts
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('transfers')}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition ${
                        activeTab === 'transfers'
                            ? 'border-primary-600 text-primary-600'
                            : 'border-transparent text-gray-500 hover:text-gray-800 hover:border-gray-300'
                    }`}
                >
                    <ArrowRightLeft size={16} /> Fund Transfers
                </button>
            </div>

            {activeTab === 'transfers' ? (
                <FundTransfersPage embedded />
            ) : (
                <>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                {['received', 'payment', 'saving'].map(cat => {
                    const cfg = categoryIcons[cat];
                    const Icon = cfg.icon;
                    const total = accounts.filter(a => a.category === cat).reduce((s, a) => s + a.currentBalance, 0);
                    const palette = {
                        received: 'bg-green-50 text-green-700 border-green-200',
                        payment: 'bg-red-50 text-red-700 border-red-200',
                        saving: 'bg-blue-50 text-blue-700 border-blue-200',
                    }[cat] || 'bg-slate-50 text-slate-700 border-slate-200';
                    const iconBg = {
                        received: 'bg-green-100/80 text-green-700',
                        payment: 'bg-red-100/80 text-red-700',
                        saving: 'bg-blue-100/80 text-blue-700',
                    }[cat] || 'bg-slate-100 text-slate-700';
                    return (
                        <div key={cat} className={`border rounded-lg p-3.5 flex items-center gap-3 min-w-0 ${palette}`}>
                            <div className={`p-2 rounded-lg shrink-0 ${iconBg}`}>
                                <Icon className="h-5 w-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="text-xs font-medium capitalize">{cat} Accounts</p>
                                <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate" title={fmt(total)}>{fmt(total)}</p>
                                <p className="text-xs opacity-75 mt-0.5">{accounts.filter(a => a.category === cat).length} active</p>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Desktop View */}
            <div className="hidden md:block">
                <Card>
                    {isLoading ? (
                        <div className="py-20 text-center text-gray-500">Loading accounts...</div>
                    ) : accounts.length === 0 ? (
                        <div className="py-20 text-center border-2 border-dashed rounded-xl m-4 border-gray-100">
                            <Landmark size={48} className="mx-auto text-gray-200 mb-4" />
                            <h3 className="text-gray-900 font-bold">No bank accounts added</h3>
                            <p className="text-gray-500 text-sm">Add your first bank account to start tracking balances.</p>
                            <Button variant="primary" className="mt-4" onClick={() => { setIsView(false); setIsModalOpen(true); }}>Add Account</Button>
                        </div>
                    ) : (
                        <>
                            <div className="px-4 py-2.5 border-b border-gray-100 flex items-center justify-between text-xs text-gray-500">
                                <span className="flex items-center gap-1.5">
                                    <History size={13} className="text-[#EA6A12]" />
                                    Click any bank account row to view its transactions
                                </span>
                                <span>{accounts.length} account{accounts.length === 1 ? '' : 's'}</span>
                            </div>
                            <Table
                                columns={columns}
                                data={accounts}
                                onRowClick={(acc) => setSelectedAccountForTxns(acc)}
                            />
                        </>
                    )}
                </Card>
            </div>

            {/* Mobile View */}
            <div className="block md:hidden space-y-4">
                {isLoading ? (
                    <Card className="p-6 text-center text-gray-500">Loading accounts...</Card>
                ) : accounts.length === 0 ? (
                    <Card className="p-6 text-center border-2 border-dashed rounded-xl border-gray-100">
                        <Landmark size={40} className="mx-auto text-gray-200 mb-2" />
                        <h3 className="text-gray-900 font-bold text-sm">No bank accounts added</h3>
                        <p className="text-gray-500 text-xs mt-1">Add your first bank account to start tracking balances.</p>
                        <Button variant="primary" className="mt-3 text-xs py-1.5 px-3" onClick={() => { setIsView(false); setIsModalOpen(true); }}>Add Account</Button>
                    </Card>
                ) : (
                    accounts.map(acc => {
                        const cfg = categoryIcons[acc.category];
                        const Icon = cfg.icon;
                        return (
                            <Card
                                key={acc._id}
                                className="p-4 space-y-3 border border-gray-100 shadow-sm cursor-pointer hover:border-primary-300 transition"
                                onClick={() => setSelectedAccountForTxns(acc)}
                            >
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <div className={`p-1.5 ${cfg.bg} ${cfg.color} rounded-lg`}>
                                            <Icon size={16} />
                                        </div>
                                        <span className="capitalize text-xs font-bold text-gray-700">{acc.category}</span>
                                    </div>
                                    <Badge variant={acc.isActive ? 'success' : 'default'} className="text-2xs px-2 py-0.5">
                                        {acc.isActive ? 'Active' : 'Inactive'}
                                    </Badge>
                                </div>
                                <div className="space-y-1">
                                    <h4 className="font-bold text-gray-900 text-base">{acc.bankName}</h4>
                                    {acc.branchName && <p className="text-xs text-gray-500">{acc.branchName} Branch</p>}
                                    <div className="pt-1 flex flex-col gap-0.5">
                                        <p className="text-xs text-gray-600"><span className="text-gray-400 font-medium">Name:</span> {acc.accountName}</p>
                                        <p className="text-xs font-mono text-gray-600"><span className="text-gray-400 font-sans font-medium">No:</span> {acc.accountNumber}</p>
                                    </div>
                                </div>
                                <div className="pt-2 border-t border-gray-100 flex items-center justify-between">
                                    <div className="flex flex-col">
                                        <span className="text-3xs uppercase tracking-wider text-gray-400 font-bold">Balance</span>
                                        <span className="font-black text-gray-900 text-base">{fmt(acc.currentBalance)}</span>
                                    </div>
                                    <div className="flex gap-1">
                                        <button
                                            onClick={(e) => { e.stopPropagation(); setSelectedAccountForTxns(acc); }}
                                            className="p-2 hover:bg-blue-50 text-blue-600 rounded-lg transition-colors border border-blue-50"
                                            title="Transactions"
                                        >
                                            <History size={16} />
                                        </button>
                                        <button 
                                            onClick={(e) => { e.stopPropagation(); openView(acc); }} 
                                            className="p-2 hover:bg-gray-100 text-gray-500 rounded-lg transition-colors border border-gray-100"
                                            title="View"
                                        >
                                            <Eye size={16} />
                                        </button>
                                        <button 
                                            onClick={(e) => { e.stopPropagation(); openEdit(acc); }} 
                                            className="p-2 hover:bg-primary-50 text-primary-600 rounded-lg transition-colors border border-primary-50"
                                            title="Edit"
                                        >
                                            <Edit2 size={16} />
                                        </button>
                                        <button 
                                            onClick={(e) => { e.stopPropagation(); if(window.confirm(`Delete ${acc.accountName}?`)) deleteMutation.mutate(acc._id) }} 
                                            className="p-2 hover:bg-red-50 text-red-600 rounded-lg transition-colors border border-red-50"
                                            title="Delete"
                                            disabled={deleteMutation.isPending}
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                </div>
                            </Card>
                        );
                    })
                )}
            </div>
                </>
            )}

            <Modal
                isOpen={isModalOpen}
                onClose={closeModal}
                title={editingId ? (isView ? 'View Bank Account' : 'Edit Bank Account') : 'Add Bank Account'}
                size="lg"
            >
                <form
                    onSubmit={(e) => {
                        e.preventDefault();
                        if (isView) return;
                        const payload = {
                            ...formData,
                            currentBalance: formData.currentBalance === '' ? 0 : Number(formData.currentBalance) || 0,
                        };
                        if (editingId) updateMutation.mutate({ id: editingId, data: payload });
                        else createMutation.mutate(payload);
                    }}
                >
                    <div className="p-6 space-y-5">
                        {/* Category & Opening/Current Balance */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Select
                                disabled={isView}
                                label="Account Category"
                                required
                                options={[
                                    { value: 'received', label: 'Received Bank Account' },
                                    { value: 'payment', label: 'Payment Bank Account' },
                                    { value: 'saving', label: 'Saving Bank Account' },
                                ]}
                                value={formData.category}
                                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                            />
                            <Input
                                disabled={isView}
                                type="number"
                                step="0.01"
                                label="Current Balance (LKR)"
                                placeholder="0.00"
                                value={formData.currentBalance}
                                onChange={(e) => setFormData({ ...formData, currentBalance: e.target.value })}
                            />
                        </div>

                        {/* Contextual Category Hint */}
                        <div
                            className={`rounded-lg border px-3.5 py-2.5 text-xs ${
                                formData.category === 'received'
                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                    : formData.category === 'payment'
                                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                                    : 'bg-indigo-50 border-indigo-200 text-indigo-800'
                            }`}
                        >
                            {formData.category === 'received'
                                ? 'Used for incoming customer payments, card settlements, bank transfers & cheque deposits.'
                                : formData.category === 'payment'
                                ? 'Used for outgoing supplier payments, expenses, payroll salaries & issued cheques.'
                                : 'Used for reserve funds, fixed deposits & internal bank transfers.'}
                        </div>

                        {/* Bank & Branch */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input
                                disabled={isView}
                                label="Bank Name"
                                required
                                placeholder="e.g., Bank of Ceylon"
                                value={formData.bankName}
                                onChange={(e) => setFormData({ ...formData, bankName: e.target.value })}
                            />
                            <Input
                                disabled={isView}
                                label="Branch Name"
                                placeholder="e.g., Colombo Main"
                                value={formData.branchName}
                                onChange={(e) => setFormData({ ...formData, branchName: e.target.value })}
                            />
                        </div>

                        {/* Account Holder & Number */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <Input
                                disabled={isView}
                                label="Account Name"
                                required
                                placeholder="e.g., New Gunasinghe Hardware Main"
                                value={formData.accountName}
                                onChange={(e) => setFormData({ ...formData, accountName: e.target.value })}
                            />
                            <Input
                                disabled={isView}
                                label="Account Number"
                                required
                                placeholder="e.g., 0012345678"
                                value={formData.accountNumber}
                                onChange={(e) => setFormData({ ...formData, accountNumber: e.target.value })}
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-2.5 px-6 py-4 border-t bg-gray-50">
                        <Button type="button" variant={isView ? 'primary' : 'outline'} onClick={closeModal}>
                            {isView ? 'Close' : 'Cancel'}
                        </Button>
                        {!isView && (
                            <Button
                                type="submit"
                                variant="primary"
                                loading={createMutation.isPending || updateMutation.isPending}
                            >
                                {editingId ? 'Update Account' : 'Save Account'}
                            </Button>
                        )}
                    </div>
                </form>
            </Modal>
            <BankTransactionsModal
                isOpen={!!selectedAccountForTxns}
                onClose={() => setSelectedAccountForTxns(null)}
                account={selectedAccountForTxns}
            />
        </div>
    );
}
