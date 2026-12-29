import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';

import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import { useCreateCustomer, useUpdateCustomer } from './useCustomers';
import { isCompletePhone, PHONE_ERROR, toPhoneInput } from '../../utils/phone';

/**
 * Lightweight modal to quickly create/edit a customer with minimum required fields.
 * On success, calls onCreated(customer) so parent can auto-select.
 */
export default function QuickCreateCustomerModal({ isOpen, onClose, onCreated, onSuccess, initialData = null, isPosMode = false }) {
    const [form, setForm] = useState({
        displayName: '',
        legalName: '',
        customerGroupId: '',
        phone: '',
        email: '',
        addressLine1: '',
        city: '',
        paymentTermsType: 'cod',
        creditLimit: 0,
        creditDays: 0,
    });

    useEffect(() => {
        if (initialData && isOpen) {
            setForm({
                displayName: initialData.displayName || '',
                legalName: initialData.legalName || '',
                customerGroupId: initialData.customerGroup?._id || initialData.customerGroupId || '',
                phone: initialData.primaryContact?.phone || '',
                email: initialData.primaryContact?.email || '',
                addressLine1: initialData.billingAddress?.line1 || '',
                city: initialData.billingAddress?.city || '',
                paymentTermsType: initialData.paymentTerms?.type || 'cod',
                creditLimit: initialData.paymentTerms?.creditLimit ?? initialData.creditLimit ?? 0,
                creditDays: initialData.paymentTerms?.creditDays || 0,
            });
        } else if (!isOpen) {
            setForm({
                displayName: '', legalName: '', customerGroupId: '',
                phone: '', email: '', addressLine1: '', city: '',
                paymentTermsType: 'cod', creditLimit: 0, creditDays: 0,
            });
        }
    }, [initialData, isOpen]);

    const createMutation = useCreateCustomer();
    const updateMutation = useUpdateCustomer();

    const submit = async () => {
        if (!form.displayName) { toast.error('Customer name required'); return; }
        if (!form.phone && !form.email) { toast.error('Phone or email required'); return; }
        // Numbers saved before this rule are left alone unless they are changed
        if (form.phone && form.phone !== initialData?.primaryContact?.phone && !isCompletePhone(form.phone)) {
            toast.error(PHONE_ERROR);
            return;
        }

        try {
            const payload = {
                displayName: form.displayName,
                primaryContact: {
                    ...(initialData?.primaryContact || {}),
                    name: form.displayName,
                    phone: form.phone || undefined,
                    email: form.email || undefined,
                },
                billingAddress: form.addressLine1 ? {
                    line1: form.addressLine1,
                    city: form.city,
                    country: 'Sri Lanka',
                } : undefined,
                paymentTerms: {
                    type: form.paymentTermsType === 'cash' ? 'cod' : (form.paymentTermsType || 'cod'),
                    creditDays: form.paymentTermsType === 'credit' ? +form.creditDays : 0,
                    creditLimit: form.paymentTermsType === 'credit' ? +form.creditLimit : 0,
                },
                status: initialData?.status || 'active',
            };

            let result;
            if (initialData?._id) {
                result = await updateMutation.mutateAsync({ id: initialData._id, data: payload });
            } else {
                result = await createMutation.mutateAsync(payload);
            }

            onCreated?.(result.data);
            onSuccess?.(result.data);
            onClose();
        } catch { }
    };

    const isPending = createMutation.isPending || updateMutation.isPending;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={initialData?._id ? 'Edit Customer' : 'Quick Create Customer'}
            size="lg"
        >
            <div className="px-7 py-6 space-y-5">
                {!initialData?._id && (
                    <p className="text-xs text-blue-700 bg-blue-50 border border-blue-100 px-3 py-2 rounded-lg">
                        Capture the basics now. You can add more details from the Customers page later.
                    </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <Input
                        label="Phone No"
                        required
                        placeholder="07X XXX XXXX"
                        value={form.phone}
                        onChange={(e) => setForm((f) => ({ ...f, phone: toPhoneInput(e.target.value) }))}
                    />
                    <Input
                        label="Customer Name"
                        required
                        placeholder="e.g. Kamal Perera"
                        value={form.displayName}
                        onChange={(e) => setForm((f) => ({ ...f, displayName: e.target.value }))}
                    />
                </div>

                <Input
                    label="Email (optional)"
                    type="email"
                    placeholder="customer@example.com"
                    value={form.email}
                    onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2">
                        <Input
                            label="Address (optional)"
                            placeholder="No, Street..."
                            value={form.addressLine1}
                            onChange={(e) => setForm((f) => ({ ...f, addressLine1: e.target.value }))}
                        />
                    </div>
                    <Input
                        label="City (optional)"
                        placeholder="e.g. Colombo"
                        value={form.city}
                        onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                    />
                </div>

                {!isPosMode && (
                    <>
                        <Select
                            label="Payment Terms"
                            options={[
                                { value: 'cod', label: 'Cash on delivery' },
                                { value: 'advance', label: 'Advance' },
                                { value: 'credit', label: 'Credit' },
                            ]}
                            value={form.paymentTermsType}
                            onChange={(e) => setForm((f) => ({ ...f, paymentTermsType: e.target.value }))}
                        />

                        {form.paymentTermsType === 'credit' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Input
                                    label="Credit Limit (LKR)"
                                    type="number"
                                    min="0"
                                    value={form.creditLimit}
                                    onChange={(e) => setForm((f) => ({ ...f, creditLimit: e.target.value }))}
                                />
                                <Input
                                    label="Credit Days"
                                    type="number"
                                    min="0"
                                    value={form.creditDays}
                                    onChange={(e) => setForm((f) => ({ ...f, creditDays: e.target.value }))}
                                />
                            </div>
                        )}
                    </>
                )}
            </div>
            <div className="flex justify-end gap-3 px-7 py-4 border-t bg-gray-50">
                <Button variant="outline" onClick={onClose} disabled={isPending}>
                    Cancel
                </Button>
                <Button variant="primary" onClick={submit} loading={isPending}>
                    {initialData?._id ? 'Save Changes' : 'Create Customer'}
                </Button>
            </div>
        </Modal>
    );
}