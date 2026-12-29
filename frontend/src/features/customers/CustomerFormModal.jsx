import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';

import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import Textarea from '../../components/ui/Textarea';
import { customerFormSchema } from './customerSchemas';
import { useCreateCustomer, useUpdateCustomer } from './useCustomers';
import { isCompletePhone, PHONE_ERROR, toPhoneInput } from '../../utils/phone';
import { useWarehouses } from '../warehouses/useWarehouses';

export default function CustomerFormModal({ isOpen, onClose, customer = null }) {
    const isEdit = !!customer;

    const createMutation = useCreateCustomer();
    const updateMutation = useUpdateCustomer();
    const { data: warehousesData } = useWarehouses();
    const branchOptions = (warehousesData?.data || []).map((w) => ({
        value: w._id,
        label: w.name,
    }));

    const {
        register,
        handleSubmit,
        reset,
        watch,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(customerFormSchema),
        defaultValues: {
            customerType: 'individual',
            businessType: 'retailer',
            companyName: '',
            displayName: '',
            primaryContact: { name: '', email: '', phone: '', mobile: '' },
            billingAddress: { line1: '', city: '', country: 'Sri Lanka', isDefault: true },
            paymentTermsType: 'cod',
            creditDays: 0,
            creditLimit: 0,
            defaultDiscountPercent: 0,
            branchId: '',
            status: 'active',
            notes: '',
        },
    });

    const customerType = watch('customerType');
    const paymentType = watch('paymentTermsType');

    useEffect(() => {
        if (isOpen && customer) {
            reset({
                customerType: customer.customerType || 'individual',
                businessType: customer.businessType || 'retailer',
                companyName: customer.companyName || '',
                displayName: customer.displayName || '',
                firstName: customer.firstName || '',
                lastName: customer.lastName || '',
                customerGroupId: customer.customerGroupId?._id || customer.customerGroupId || '',
                taxRegistrationNumber: customer.taxRegistrationNumber || '',
                businessRegistrationNumber: customer.businessRegistrationNumber || '',
                industry: customer.industry || '',
                primaryContact: {
                    name: customer.primaryContact?.name || '',
                    email: customer.primaryContact?.email || '',
                    phone: customer.primaryContact?.phone || '',
                    mobile: customer.primaryContact?.mobile || '',
                },
                billingAddress: {
                    label: customer.billingAddress?.label || '',
                    line1: customer.billingAddress?.line1 || '',
                    line2: customer.billingAddress?.line2 || '',
                    city: customer.billingAddress?.city || '',
                    state: customer.billingAddress?.state || '',
                    country: customer.billingAddress?.country || 'Sri Lanka',
                    postalCode: customer.billingAddress?.postalCode || '',
                    phone: customer.billingAddress?.phone || '',
                    deliveryInstructions: customer.billingAddress?.deliveryInstructions || '',
                    isDefault: true,
                },
                shippingAddresses: customer.shippingAddresses || [],
                contacts: customer.contacts || [],
                assignedSalesRep: customer.assignedSalesRep?._id || customer.assignedSalesRep || '',
                branchId: customer.branchId?._id || customer.branchId || '',
                paymentTermsType: customer.paymentTerms?.type || 'cod',
                creditDays: customer.paymentTerms?.creditDays || 0,
                creditLimit: customer.paymentTerms?.creditLimit || 0,
                defaultDiscountPercent: customer.defaultDiscountPercent || 0,
                status: customer.status || 'active',
                notes: customer.notes || '',
            });
        } else if (isOpen && !customer) {
            reset({
                customerType: 'individual',
                businessType: 'retailer',
                companyName: '',
                displayName: '',
                firstName: '',
                lastName: '',
                customerGroupId: '',
                taxRegistrationNumber: '',
                businessRegistrationNumber: '',
                industry: '',
                primaryContact: { name: '', email: '', phone: '', mobile: '' },
                billingAddress: {
                    label: '',
                    line1: '',
                    line2: '',
                    city: '',
                    state: '',
                    country: 'Sri Lanka',
                    postalCode: '',
                    phone: '',
                    deliveryInstructions: '',
                    isDefault: true,
                },
                shippingAddresses: [],
                contacts: [],
                assignedSalesRep: '',
                branchId: '',
                paymentTermsType: 'cod',
                creditDays: 0,
                creditLimit: 0,
                defaultDiscountPercent: 0,
                status: 'active',
                notes: '',
            });
        }
    }, [isOpen, customer, reset]);

    const registerPhone = (name) => {
        const field = register(name);
        return {
            ...field,
            type: 'tel',
            onChange: (e) => {
                e.target.value = toPhoneInput(e.target.value);
                return field.onChange(e);
            },
        };
    };

    const onSubmit = async (data) => {
        // Numbers saved before this rule are left alone unless they are changed
        const invalidPhone = ['phone', 'mobile'].some((key) => {
            const value = data.primaryContact?.[key];
            return value && value !== customer?.primaryContact?.[key] && !isCompletePhone(value);
        });
        if (invalidPhone) {
            toast.error(PHONE_ERROR);
            return;
        }

        const payload = {
            customerType: data.customerType,
            businessType: data.businessType || 'retailer',
            companyName: data.customerType === 'company' ? (data.companyName || undefined) : undefined,
            displayName: data.displayName,
            primaryContact: {
                name: data.primaryContact?.name || data.displayName,
                email: data.primaryContact?.email || '',
                phone: data.primaryContact?.phone || '',
                mobile: data.primaryContact?.mobile || '',
            },
            billingAddress: {
                ...(isEdit ? (customer?.billingAddress || {}) : {}),
                line1: data.billingAddress?.line1 || '',
                city: data.billingAddress?.city || '',
                country: data.billingAddress?.country || 'Sri Lanka',
                isDefault: true,
            },
            paymentTerms: {
                type: data.paymentTermsType,
                creditDays: data.paymentTermsType === 'credit' ? Number(data.creditDays || 0) : 0,
                creditLimit: data.paymentTermsType === 'credit' ? Number(data.creditLimit || 0) : 0,
            },
            defaultDiscountPercent: Number(data.defaultDiscountPercent || 0),
            branchId: data.branchId || (isEdit ? null : undefined),
            status: data.status,
            notes: data.notes || undefined,
        };

        try {
            if (isEdit) {
                await updateMutation.mutateAsync({ id: customer._id, data: payload });
            } else {
                await createMutation.mutateAsync(payload);
            }
            onClose();
        } catch { }
    };

    const findFirstErrorMessage = (errObj) => {
        if (!errObj || typeof errObj !== 'object') return null;
        if (typeof errObj.message === 'string' && errObj.message) return errObj.message;
        for (const val of Object.values(errObj)) {
            const msg = findFirstErrorMessage(val);
            if (msg) return msg;
        }
        return null;
    };

    const onInvalid = (formErrors) => {
        toast.error(findFirstErrorMessage(formErrors) || 'Please check required fields');
    };

    const isLoading = createMutation.isPending || updateMutation.isPending;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={isEdit ? `Edit Customer — ${customer?.displayName}` : 'New Customer'}
            size="xl"
        >
            <form onSubmit={handleSubmit(onSubmit, onInvalid)} noValidate>
                <div className="px-8 py-7 space-y-7">
                    {/* Basic Details */}
                    <div className="space-y-5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5">
                            <Input
                                label="Customer Name"
                                required
                                placeholder="e.g. Kamal Perera"
                                error={errors.displayName?.message}
                                {...register('displayName')}
                            />
                            <Select
                                label="Customer Type"
                                required
                                options={[
                                    { value: 'individual', label: 'Individual' },
                                    { value: 'company', label: 'Company' },
                                ]}
                                error={errors.customerType?.message}
                                {...register('customerType')}
                            />
                        </div>

                        {customerType === 'company' && (
                            <Input
                                label="Company Name"
                                placeholder="Optional company name"
                                error={errors.companyName?.message}
                                {...register('companyName')}
                            />
                        )}
                    </div>

                    {/* Contact & Address */}
                    <div className="pt-6 border-t border-gray-100 space-y-5">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                            Contact &amp; Address
                        </h4>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5">
                            <Input
                                label="Phone"
                                placeholder="07X XXX XXXX"
                                {...registerPhone('primaryContact.phone')}
                            />
                            <Input
                                label="Mobile (optional)"
                                placeholder="07X XXX XXXX"
                                {...registerPhone('primaryContact.mobile')}
                            />
                        </div>

                        <Input
                            label="Email (optional)"
                            type="email"
                            placeholder="customer@example.com"
                            error={errors.primaryContact?.email?.message}
                            {...register('primaryContact.email')}
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-5">
                            <div className="sm:col-span-2">
                                <Input
                                    label="Address (optional)"
                                    placeholder="No, Street..."
                                    {...register('billingAddress.line1')}
                                />
                            </div>
                            <Input
                                label="City (optional)"
                                placeholder="e.g. Colombo"
                                {...register('billingAddress.city')}
                            />
                        </div>
                    </div>

                    {/* Payment & Status */}
                    <div className="pt-6 border-t border-gray-100 space-y-5">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                            Payment &amp; Status
                        </h4>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-5">
                            <Select
                                label="Branch"
                                placeholder="Select branch..."
                                options={branchOptions}
                                {...register('branchId')}
                            />
                            <Select
                                label="Payment Terms"
                                required
                                options={[
                                    { value: 'cod', label: 'COD (Cash on Delivery)' },
                                    { value: 'advance', label: 'Advance' },
                                    { value: 'credit', label: 'Credit' },
                                ]}
                                {...register('paymentTermsType')}
                            />
                            <Select
                                label="Status"
                                required
                                options={[
                                    { value: 'active', label: 'Active' },
                                    { value: 'inactive', label: 'Inactive' },
                                    { value: 'prospect', label: 'Prospect' },
                                    { value: 'on_hold', label: 'On Hold' },
                                    { value: 'blacklisted', label: 'Blacklisted' },
                                ]}
                                {...register('status')}
                            />
                        </div>

                        {paymentType === 'credit' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5">
                                <Input
                                    label="Credit Days"
                                    type="number"
                                    min="0"
                                    {...register('creditDays')}
                                />
                                <Input
                                    label="Credit Limit (LKR)"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    {...register('creditLimit')}
                                />
                            </div>
                        )}

                        <Textarea
                            label="Notes (optional)"
                            rows={2}
                            placeholder="Any notes about this customer..."
                            {...register('notes')}
                        />
                    </div>

                    {isEdit && customer?.creditStatus && (
                        <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                            <h4 className="text-xs font-semibold text-gray-700 mb-3">Current Credit Status</h4>
                            <div className="grid grid-cols-3 gap-6 text-xs">
                                <div>
                                    <p className="text-gray-500">Outstanding</p>
                                    <p className="font-semibold text-gray-900 mt-0.5">
                                        LKR {customer.creditStatus.currentBalance?.toLocaleString() || 0}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-gray-500">Available</p>
                                    <p className="font-semibold text-green-600 mt-0.5">
                                        LKR {customer.creditStatus.availableCredit?.toLocaleString() || 0}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-gray-500">Overdue</p>
                                    <p className={`font-semibold mt-0.5 ${customer.creditStatus.isOverdue ? 'text-red-600' : 'text-gray-900'}`}>
                                        LKR {customer.creditStatus.overdueAmount?.toLocaleString() || 0}
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                <div className="sticky bottom-0 flex justify-end items-center gap-3 px-8 py-4 border-t border-gray-200 bg-gray-50">
                    <Button variant="outline" type="button" onClick={onClose} disabled={isLoading}>
                        Cancel
                    </Button>
                    <Button type="submit" variant="primary" loading={isLoading}>
                        {isEdit ? 'Update Customer' : 'Create Customer'}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
