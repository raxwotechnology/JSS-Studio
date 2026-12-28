import { useState, useRef, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';

import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Textarea from '../../components/ui/Textarea';
import api from '../../api/axios';
import { expensesApi } from './expensesApi';

const DEFAULT_CATEGORIES = [
    'Meals & Entertainment',
    'Fuel & Travel',
    'Office Supplies',
    'Repairs & Maintenance',
    'Salary',
    'Utilities',
    'Rent',
    'Marketing',
    'General / Other',
];

export default function ExpenseFormModal({ isOpen, onClose, expense = null }) {
    const isEdit = Boolean(expense?._id);
    const queryClient = useQueryClient();
    const [categoryInput, setCategoryInput] = useState('');
    const [showSuggestions, setShowSuggestions] = useState(false);
    const categoryRef = useRef(null);

    const { data: categoriesData } = useQuery({
        queryKey: ['expense-categories'],
        queryFn: expensesApi.getCategories,
        staleTime: 30000,
    });

    const { data: bankAccountsData } = useQuery({
        queryKey: ['bank-accounts'],
        queryFn: async () => (await api.get('/bank-accounts')).data,
        enabled: isOpen,
    });
    const bankAccountOptions = (bankAccountsData?.data || []).map((b) => ({
        value: b._id,
        label: `${b.accountName} - ${b.bankName} (${b.accountNumber})`,
    }));

    const dbCategories = categoriesData?.data || [];
    const allCategories = [...new Set([...DEFAULT_CATEGORIES, ...dbCategories])];

    const filteredSuggestions = categoryInput
        ? allCategories.filter(c => c.toLowerCase().includes(categoryInput.toLowerCase()))
        : allCategories;

    const { register, handleSubmit, reset, watch, setValue } = useForm({
        defaultValues: {
            date: new Date().toISOString().split('T')[0],
            amount: '',
            paymentMethod: 'cash',
            bankAccountId: '',
            bankName: '',
            reference: '',
            chequeNumber: '',
            chequeDate: new Date().toISOString().split('T')[0],
            description: ''
        }
    });

    const paymentMethod = watch('paymentMethod');

    useEffect(() => {
        if (!isOpen) {
            setCategoryInput('');
            setShowSuggestions(false);
            return;
        }
        if (expense) {
            setCategoryInput(expense.category || '');
            reset({
                date: expense.date ? new Date(expense.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
                amount: expense.amount ?? '',
                paymentMethod: expense.paymentMethod || 'cash',
                bankAccountId: expense.bankAccountId?._id || expense.bankAccountId || '',
                bankName: expense.bankName || '',
                reference: expense.reference || '',
                chequeNumber: expense.chequeNumber || '',
                chequeDate: expense.chequeDate
                    ? new Date(expense.chequeDate).toISOString().split('T')[0]
                    : new Date().toISOString().split('T')[0],
                description: expense.description || '',
            });
        } else {
            setCategoryInput('');
            reset({
                date: new Date().toISOString().split('T')[0],
                amount: '',
                paymentMethod: 'cash',
                bankAccountId: '',
                bankName: '',
                reference: '',
                chequeNumber: '',
                chequeDate: new Date().toISOString().split('T')[0],
                description: '',
            });
        }
    }, [isOpen, expense, reset]);

    // Close suggestions on outside click
    useEffect(() => {
        const handler = (e) => {
            if (categoryRef.current && !categoryRef.current.contains(e.target)) {
                setShowSuggestions(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const createMutation = useMutation({
        mutationFn: expensesApi.create,
        onSuccess: () => {
            toast.success('Expense recorded successfully');
            queryClient.invalidateQueries(['expenses']);
            queryClient.invalidateQueries(['expense-categories']);
            queryClient.invalidateQueries(['pos-sessions', 'active']);
            queryClient.invalidateQueries(['bank-accounts']);
            reset();
            setCategoryInput('');
            onClose();
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to record expense')
    });

    const updateMutation = useMutation({
        mutationFn: ({ id, data }) => expensesApi.update(id, data),
        onSuccess: () => {
            toast.success('Expense updated successfully');
            queryClient.invalidateQueries(['expenses']);
            queryClient.invalidateQueries(['expense-categories']);
            queryClient.invalidateQueries(['pos-sessions', 'active']);
            queryClient.invalidateQueries(['bank-accounts']);
            onClose();
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to update expense')
    });

    const isSaving = createMutation.isPending || updateMutation.isPending;

    const onSubmit = (data) => {
        if (!categoryInput.trim()) {
            toast.error('Please enter a category');
            return;
        }
        if (data.paymentMethod === 'cheque' && !String(data.chequeNumber || '').trim()) {
            toast.error('Please enter the cheque number');
            return;
        }
        const payload = {
            date: data.date,
            category: categoryInput.trim(),
            amount: Number(data.amount),
            paymentMethod: data.paymentMethod,
            description: data.description || undefined,
            reference: data.reference?.trim() || undefined,
            bankAccountId: ['card', 'bank_transfer', 'cheque'].includes(data.paymentMethod)
                ? data.bankAccountId || undefined
                : undefined,
            bankName: ['bank_transfer', 'cheque'].includes(data.paymentMethod)
                ? data.bankName?.trim() || undefined
                : undefined,
            chequeNumber: data.paymentMethod === 'cheque' ? data.chequeNumber?.trim() || undefined : undefined,
            chequeDate: data.paymentMethod === 'cheque' ? data.chequeDate || undefined : undefined,
        };
        if (isEdit) {
            updateMutation.mutate({ id: expense._id, data: payload });
        } else {
            createMutation.mutate(payload);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={isEdit ? `Edit Expense — ${expense.expenseNumber || ''}` : 'Record Expense'}
            size="lg"
        >
            <form onSubmit={handleSubmit(onSubmit)}>
                <div className="p-6 space-y-4">
                    {/* Row 1: Date + Category */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input label="Date" type="date" required {...register('date')} />

                        {/* Category with autocomplete */}
                        <div className="relative" ref={categoryRef}>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Category <span className="text-red-500">*</span>
                            </label>
                            <input
                                type="text"
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 text-sm"
                                placeholder="Type or select a category..."
                                value={categoryInput}
                                onChange={(e) => {
                                    setCategoryInput(e.target.value);
                                    setShowSuggestions(true);
                                }}
                                onFocus={() => setShowSuggestions(true)}
                                autoComplete="off"
                            />
                            {showSuggestions && filteredSuggestions.length > 0 && (
                                <div className="absolute left-0 right-0 top-full z-50 mt-1 bg-white border border-gray-200 rounded-xl shadow-xl overflow-hidden max-h-48 overflow-y-auto">
                                    {filteredSuggestions.map((cat) => (
                                        <button
                                            key={cat}
                                            type="button"
                                            className="w-full text-left px-4 py-2 text-sm hover:bg-primary-50 transition-colors border-b last:border-0 font-medium text-gray-700"
                                            onMouseDown={(e) => {
                                                e.preventDefault();
                                                setCategoryInput(cat);
                                                setShowSuggestions(false);
                                            }}
                                        >
                                            {cat}
                                        </button>
                                    ))}
                                    {categoryInput && !allCategories.some(c => c.toLowerCase() === categoryInput.toLowerCase()) && (
                                        <button
                                            type="button"
                                            className="w-full text-left px-4 py-2 text-sm hover:bg-green-50 transition-colors text-green-700 font-semibold flex items-center gap-2"
                                            onMouseDown={(e) => {
                                                e.preventDefault();
                                                setShowSuggestions(false);
                                            }}
                                        >
                                            <span className="text-green-500">+</span> Add &quot;{categoryInput}&quot;
                                        </button>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Row 2: Amount + Payment Method */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <Input
                            label="Amount (LKR)"
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="0.00"
                            required
                            {...register('amount')}
                        />
                        <Select
                            label="Payment Method"
                            required
                            options={[
                                { value: 'cash', label: 'Cash (Register)' },
                                { value: 'card', label: 'Card' },
                                { value: 'bank_transfer', label: 'Bank Transfer' },
                                { value: 'cheque', label: 'Cheque' },
                            ]}
                            {...register('paymentMethod', {
                                onChange: () => {
                                    setValue('bankAccountId', '');
                                    setValue('bankName', '');
                                    setValue('reference', '');
                                    setValue('chequeNumber', '');
                                },
                            })}
                        />
                    </div>

                    {/* Conditional Payment Method Details */}
                    {paymentMethod === 'cash' && (
                        <div className="rounded-xl border border-gray-200 bg-gray-50/80 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                            <p className="text-xs text-gray-600 leading-relaxed">
                                Deducts automatically from your active <strong>POS cash register</strong> (if open).
                            </p>
                            <Input
                                label="Receipt / Voucher Ref (optional)"
                                placeholder="e.g. VCH-102"
                                {...register('reference')}
                            />
                        </div>
                    )}

                    {paymentMethod === 'card' && (
                        <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-2.5">
                            <p className="text-xs font-semibold text-blue-900">Card Payment Details</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <Select
                                    label="Paid From Bank Account"
                                    placeholder="Default Payment Account"
                                    options={bankAccountOptions}
                                    {...register('bankAccountId')}
                                />
                                <Input
                                    label="Card / Approval Ref #"
                                    placeholder="e.g. Auth Code / Slip # 49201"
                                    {...register('reference')}
                                />
                            </div>
                        </div>
                    )}

                    {paymentMethod === 'bank_transfer' && (
                        <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-3.5 space-y-2.5">
                            <p className="text-xs font-semibold text-purple-900">Bank Transfer Details</p>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <Select
                                    label="Paid From Account"
                                    placeholder="Default Account"
                                    options={bankAccountOptions}
                                    {...register('bankAccountId')}
                                />
                                <Input
                                    label="Transfer Ref / Slip No."
                                    placeholder="e.g. TXN9872145"
                                    {...register('reference')}
                                />
                                <Input
                                    label="Recipient Bank"
                                    placeholder="e.g. BOC / Sampath"
                                    {...register('bankName')}
                                />
                            </div>
                        </div>
                    )}

                    {paymentMethod === 'cheque' && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-2.5">
                            <p className="text-xs font-semibold text-amber-900">Cheque Payment Details</p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <Input
                                    label="Cheque Number"
                                    required
                                    placeholder="e.g. CHQ-482910"
                                    {...register('chequeNumber')}
                                />
                                <Input
                                    label="Cheque Date"
                                    type="date"
                                    {...register('chequeDate')}
                                />
                                <Select
                                    label="Bank Account"
                                    placeholder="Default Payment Account"
                                    options={bankAccountOptions}
                                    {...register('bankAccountId')}
                                />
                                <Input
                                    label="Bank & Branch Name"
                                    placeholder="e.g. HNB - Kollupitiya"
                                    {...register('bankName')}
                                />
                            </div>
                        </div>
                    )}

                    <Textarea label="Description / Notes" rows={2} placeholder="Add any optional details..." {...register('description')} />
                </div>

                <div className="sticky bottom-0 flex justify-end gap-2.5 px-6 py-4 border-t border-gray-200 bg-gray-50 rounded-b-xl">
                    <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
                    <Button type="submit" variant="primary" loading={isSaving}>
                        {isEdit ? 'Save Changes' : 'Record Expense'}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
