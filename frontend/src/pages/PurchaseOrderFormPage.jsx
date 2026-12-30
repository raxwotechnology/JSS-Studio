import { useState, useMemo, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
    Plus, Trash2, ArrowLeft, Save,
    Banknote, CreditCard, Landmark, FileText, Wallet,
} from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Select from '../components/ui/Select';
import Input from '../components/ui/Input';
import Textarea from '../components/ui/Textarea';

import api from '../api/axios';
import { suppliersApi } from '../features/suppliers/suppliersApi';
import { productsApi } from '../features/products/productsApi';
import { isPackage } from '../features/products/packages';
import { useWarehouses } from '../features/warehouses/useWarehouses';
import { useCreatePurchaseOrder, useUpdatePurchaseOrder, usePurchaseOrder } from '../features/purchaseOrders/usePurchaseOrders';

import { PackagePlus, Building2 } from 'lucide-react';
import QuickCreateProductModal from '../features/products/QuickCreateProductModal';
import QuickCreateSupplierModal from '../features/suppliers/QuickCreateSupplierModal'; // we'll create this

export default function PurchaseOrderFormPage() {
    const navigate = useNavigate();
    const { id } = useParams();
    const isEdit = Boolean(id);
    const createMutation = useCreatePurchaseOrder();
    const updateMutation = useUpdatePurchaseOrder();
    const { data: existingPoData, isLoading: isLoadingPo } = usePurchaseOrder(id);
    const isSaving = createMutation.isPending || updateMutation.isPending;

    const [supplierId, setSupplierId] = useState('');
    const [warehouseId, setWarehouseId] = useState('');
    const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
    const [shippingCost, setShippingCost] = useState(0);
    const [otherCharges, setOtherCharges] = useState(0);
    const [shippingTerms, setShippingTerms] = useState('');
    const [notes, setNotes] = useState('');
    const [internalNotes, setInternalNotes] = useState('');
    const [items, setItems] = useState([]);

    // Payment method & details
    const [paymentMethod, setPaymentMethod] = useState('cash');
    const [bankAccountId, setBankAccountId] = useState('');
    const [bankName, setBankName] = useState('');
    const [referenceNumber, setReferenceNumber] = useState('');
    const [chequeNumber, setChequeNumber] = useState('');
    const [chequeDate, setChequeDate] = useState(new Date().toISOString().split('T')[0]);
    const [creditDays, setCreditDays] = useState('');
    const [dueDate, setDueDate] = useState('');
    const [paidAmount, setPaidAmount] = useState('');

    const [isQuickProductOpen, setIsQuickProductOpen] = useState(false);
    const [quickProductLineIdx, setQuickProductLineIdx] = useState(null);
    const [isQuickSupplierOpen, setIsQuickSupplierOpen] = useState(false);
    const [prefilledId, setPrefilledId] = useState(null);

    useEffect(() => {
        const po = existingPoData?.data;
        if (!isEdit || !po || prefilledId === po._id) return;
        setSupplierId(po.supplierId?._id || po.supplierId || '');
        setWarehouseId(po.deliverTo?.warehouseId?._id || po.deliverTo?.warehouseId || '');
        setExpectedDeliveryDate(
            po.expectedDeliveryDate ? new Date(po.expectedDeliveryDate).toISOString().split('T')[0] : ''
        );
        setShippingCost(po.shippingCost ?? 0);
        setOtherCharges(po.otherCharges ?? 0);
        setShippingTerms(po.shippingTerms || '');
        setNotes(po.notes || '');
        setInternalNotes(po.internalNotes || '');
        setPaymentMethod(po.paymentMethod || 'cash');
        const pd = po.paymentDetails || {};
        setBankAccountId(pd.bankAccountId?._id || pd.bankAccountId || '');
        setBankName(pd.bankName || '');
        setReferenceNumber(pd.referenceNumber || '');
        setChequeNumber(pd.chequeNumber || '');
        setChequeDate(
            pd.chequeDate
                ? new Date(pd.chequeDate).toISOString().split('T')[0]
                : new Date().toISOString().split('T')[0]
        );
        setCreditDays(pd.creditDays ?? '');
        setDueDate(pd.dueDate ? new Date(pd.dueDate).toISOString().split('T')[0] : '');
        setPaidAmount(pd.paidAmount ?? '');
        setItems(
            (po.items || []).map((i) => ({
                productId: i.productId?._id || i.productId || '',
                orderedQuantity: i.orderedQuantity ?? 1,
                unitPrice: i.unitPrice ?? 0,
                discountPercent: i.discountPercent ?? 0,
                taxRate: i.taxRate ?? 0,
                taxable: i.taxable ?? true,
            }))
        );
        setPrefilledId(po._id);
    }, [isEdit, existingPoData, prefilledId]);

    const { data: suppliersData } = useQuery({
        queryKey: ['suppliers', 'active'],
        queryFn: () => suppliersApi.list({ status: 'active', limit: 500 }),
    });
    const { data: productsData } = useQuery({
        queryKey: ['products', 'active'],
        queryFn: () => productsApi.list({ status: 'active', limit: 500 }),
    });
    const { data: warehousesData } = useWarehouses({ isActive: true });
    const { data: bankAccountsData } = useQuery({
        queryKey: ['bank-accounts'],
        queryFn: async () => (await api.get('/bank-accounts')).data,
    });

    const suppliers = suppliersData?.data || [];
    const products = productsData?.data || [];
    const warehouses = warehousesData?.data || [];
    const bankAccounts = bankAccountsData?.data || [];
    const bankAccountOptions = bankAccounts.map((b) => ({
        value: b._id,
        label: `${b.accountName} - ${b.bankName} (${b.accountNumber})`,
    }));

    const selectedSupplier = useMemo(() => suppliers.find((s) => s._id === supplierId), [supplierId, suppliers]);

    const supplierOptions = suppliers.map((s) => ({ value: s._id, label: `${s.displayName} (${s.supplierCode})` }));
    const productOptions = products
        .filter((p) => !isPackage(p))
        .map((p) => ({ value: p._id, label: `${p.name} — ${p.productCode}` }));
    const warehouseOptions = warehouses.map((w) => ({ value: w._id, label: `${w.name} (${w.warehouseCode})` }));

    const addItem = () => setItems([...items, { productId: '', orderedQuantity: 1, unitPrice: 0, discountPercent: 0, taxRate: 18, taxable: true }]);
    const removeItem = (idx) => setItems(items.filter((_, i) => i !== idx));
    const updateItem = (idx, field, value) => {
        const newItems = [...items];
        newItems[idx] = { ...newItems[idx], [field]: value };
        if (field === 'productId' && value) {
            const p = products.find((pr) => pr._id === value);
            if (p) {
                newItems[idx].unitPrice = p.costs?.lastPurchaseCost || 0;
                newItems[idx].taxRate = p.tax?.taxRate || 0;
                newItems[idx].taxable = p.tax?.taxable ?? true;
            }
        }
        setItems(newItems);
    };

    const totals = useMemo(() => {
        let sub = 0, disc = 0, tax = 0;
        items.forEach((i) => {
            const qty = +i.orderedQuantity || 0;
            const price = +i.unitPrice || 0;
            const lSub = qty * price;
            const lDisc = lSub * (+i.discountPercent || 0) / 100;
            const taxable = i.taxable ? (lSub - lDisc) : 0;
            const lTax = taxable * (+i.taxRate || 0) / 100;
            sub += lSub; disc += lDisc; tax += lTax;
        });
        const grand = sub - disc + tax + (+shippingCost || 0) + (+otherCharges || 0);
        return { sub: +sub.toFixed(2), disc: +disc.toFixed(2), tax: +tax.toFixed(2), grand: +grand.toFixed(2) };
    }, [items, shippingCost, otherCharges]);

    const fmt = (n) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(n || 0);

    const submit = async (asDraft) => {
        if (!supplierId) { toast.error('Select a supplier'); return; }
        if (!warehouseId) { toast.error('Select a delivery warehouse'); return; }
        if (items.length === 0) { toast.error('Add at least one item'); return; }
        if (items.some((i) => !i.productId || !i.orderedQuantity)) {
            toast.error('Each item needs a product and quantity');
            return;
        }
        if (paymentMethod === 'cheque' && !chequeNumber.trim()) {
            toast.error('Enter the cheque number');
            return;
        }

        const effectivePaidAmount =
            paidAmount !== ''
                ? Math.max(0, +paidAmount || 0)
                : paymentMethod === 'credit'
                ? 0
                : totals.grand;

        try {
            const payload = {
                supplierId,
                deliverTo: { warehouseId },
                expectedDeliveryDate: expectedDeliveryDate || undefined,
                shippingTerms: shippingTerms || undefined,
                shippingCost: +shippingCost || 0,
                otherCharges: +otherCharges || 0,
                paymentMethod,
                paymentDetails: {
                    bankAccountId: ['card', 'bank_transfer', 'cheque'].includes(paymentMethod)
                        ? bankAccountId || undefined
                        : undefined,
                    bankName: ['bank_transfer', 'cheque'].includes(paymentMethod)
                        ? bankName.trim() || undefined
                        : undefined,
                    referenceNumber: ['card', 'bank_transfer'].includes(paymentMethod)
                        ? referenceNumber.trim() || undefined
                        : undefined,
                    chequeNumber: paymentMethod === 'cheque' ? chequeNumber.trim() || undefined : undefined,
                    chequeDate: paymentMethod === 'cheque' ? chequeDate || undefined : undefined,
                    creditDays: paymentMethod === 'credit' && creditDays !== '' ? +creditDays || 0 : undefined,
                    dueDate: paymentMethod === 'credit' ? dueDate || undefined : undefined,
                    paidAmount: effectivePaidAmount,
                },
                items: items.map((i) => ({
                    productId: i.productId,
                    orderedQuantity: +i.orderedQuantity,
                    unitPrice: +i.unitPrice,
                    discountPercent: +i.discountPercent || 0,
                    taxRate: +i.taxRate || 0,
                    taxable: i.taxable,
                })),
                notes: notes || undefined,
                internalNotes: internalNotes || undefined,
            };

            if (isEdit) {
                await updateMutation.mutateAsync({ id, data: payload });
                navigate(`/purchase-orders/${id}`);
            } else {
                const result = await createMutation.mutateAsync({
                    ...payload,
                    status: asDraft ? 'draft' : 'approved',
                });
                navigate(`/purchase-orders/${result.data._id}`);
            }
        } catch { }
    };

    if (isEdit && isLoadingPo) {
        return <div className="py-20 text-center text-gray-500">Loading purchase order...</div>;
    }

    return (
        <div>
            <PageHeader
                title={isEdit ? `Edit Purchase Order${existingPoData?.data?.poNumber ? ` — ${existingPoData.data.poNumber}` : ''}` : 'New Purchase Order'}
                description={isEdit ? 'Update supplier order details and line items' : 'Order stock from a supplier'}
                actions={<Button variant="outline" onClick={() => navigate('/purchase-orders')}>
                    <ArrowLeft size={16} className="mr-1.5" /> Back
                </Button>} />

            <div className="grid grid-cols-3 gap-6">
                <div className="col-span-2 space-y-6">
                    <Card className="p-6">
                        <h3 className="text-sm font-semibold text-gray-700 mb-4">Supplier & Delivery</h3>
                        <div className="space-y-4">
                            <div className="flex gap-2 items-end">
                                <div className="flex-1">
                                    <Select label="Supplier" required placeholder="Select supplier..."
                                        options={supplierOptions} value={supplierId} onChange={(e) => setSupplierId(e.target.value)} />
                                </div>

                                <Button
                                    variant="outline"
                                    type="button"
                                    onClick={() => setIsQuickSupplierOpen(true)}
                                    title="Quick add new supplier">
                                    <Building2 size={14} />
                                </Button>
                            </div>
                            {selectedSupplier && (
                                <div className="bg-gray-50 rounded-lg p-3 text-sm">
                                    <p><span className="text-gray-500">Terms:</span> {selectedSupplier.paymentTerms?.type?.toUpperCase()}
                                        {selectedSupplier.paymentTerms?.type === 'credit' && ` (${selectedSupplier.paymentTerms.creditDays}d)`}</p>
                                    <p><span className="text-gray-500">Lead time:</span> {selectedSupplier.averageLeadTimeDays || '—'} days</p>
                                </div>
                            )}

                            <Select label="Deliver To Warehouse" required
                                options={warehouseOptions} value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} />

                            <div className="grid grid-cols-2 gap-4">
                                <Input label="Expected Delivery Date" type="date"
                                    value={expectedDeliveryDate} onChange={(e) => setExpectedDeliveryDate(e.target.value)} />
                                <Select label="Shipping Terms" placeholder="Select..."
                                    options={[
                                        { value: 'FOB', label: 'FOB (Free on Board)' },
                                        { value: 'CIF', label: 'CIF (Cost Insurance Freight)' },
                                        { value: 'EXW', label: 'EXW (Ex Works)' },
                                        { value: 'DDP', label: 'DDP (Delivered Duty Paid)' },
                                    ]}
                                    value={shippingTerms} onChange={(e) => setShippingTerms(e.target.value)} />
                            </div>
                        </div>
                    </Card>

                    <Card className="p-6">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-sm font-semibold text-gray-700">Items</h3>
                            <Button type="button" variant="outline" size="sm" onClick={addItem}>
                                <Plus size={14} className="mr-1" /> Add Item
                            </Button>
                        </div>
                        {items.length === 0 ? (
                            <p className="text-sm text-gray-500 text-center py-8">No items. Click "Add Item" to start.</p>
                        ) : (
                            <div className="space-y-3">
                                {items.map((item, idx) => {
                                    const lSub = (+item.orderedQuantity || 0) * (+item.unitPrice || 0);
                                    const lDisc = lSub * (+item.discountPercent || 0) / 100;
                                    const taxable = item.taxable ? (lSub - lDisc) : 0;
                                    const lTotal = taxable + (taxable * (+item.taxRate || 0) / 100);

                                    return (
                                        <div key={idx} className="border border-gray-200 rounded-lg p-3">
                                            <div className="flex items-start gap-2 mb-2">
                                                <span className="text-xs text-gray-500 mt-2 w-6">{idx + 1}</span>
                                                <div className="flex-1">
                                                    <div className="flex gap-2 items-end">
                                                        <div className="flex-1">
                                                            <Select placeholder="Select product..." options={productOptions}
                                                                value={item.productId} onChange={(e) => updateItem(idx, 'productId', e.target.value)} />
                                                        </div>
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            type="button"
                                                            onClick={() => {
                                                                setQuickProductLineIdx(idx);
                                                                setIsQuickProductOpen(true);
                                                            }}
                                                            title="Quick add new product">
                                                            <PackagePlus size={14} />
                                                        </Button>
                                                    </div>
                                                </div>
                                                <button type="button" onClick={() => removeItem(idx)} className="text-red-600 hover:bg-red-50 p-2 rounded mt-1">
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                            <div className="grid grid-cols-5 gap-2">
                                                <Input label="Qty" type="number" step="0.01" min="0.01"
                                                    value={item.orderedQuantity} onChange={(e) => updateItem(idx, 'orderedQuantity', e.target.value)} />
                                                <Input label="Unit Price" type="number" step="0.01" min="0"
                                                    value={item.unitPrice} onChange={(e) => updateItem(idx, 'unitPrice', e.target.value)} />
                                                <Input label="Disc %" type="number" step="0.01" min="0" max="100"
                                                    value={item.discountPercent} onChange={(e) => updateItem(idx, 'discountPercent', e.target.value)} />
                                                <Input label="Tax %" type="number" step="0.01" min="0"
                                                    value={item.taxRate} onChange={(e) => updateItem(idx, 'taxRate', e.target.value)} />
                                                <div>
                                                    <label className="block text-sm font-medium text-gray-700 mb-1">Line Total</label>
                                                    <p className="px-3 py-2 bg-gray-50 rounded-lg text-sm font-medium">{fmt(lTotal)}</p>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </Card>

                    <Card className="p-6">
                        <h3 className="text-sm font-semibold text-gray-700 mb-4">Payment Method &amp; Details</h3>

                        {/* 5 Payment Method Tiles */}
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mb-5">
                            {[
                                { id: 'cash', label: 'Cash', icon: Banknote },
                                { id: 'card', label: 'Card', icon: CreditCard },
                                { id: 'bank_transfer', label: 'Bank Transfer', icon: Landmark },
                                { id: 'cheque', label: 'Cheque', icon: FileText },
                                { id: 'credit', label: 'Credit', icon: Wallet },
                            ].map((m) => {
                                const active = paymentMethod === m.id;
                                const Icon = m.icon;
                                return (
                                    <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => setPaymentMethod(m.id)}
                                        className={`flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-xl border text-xs font-semibold transition focus:outline-none focus:ring-2 focus:ring-primary-200 ${
                                            active
                                                ? 'border-primary-600 bg-primary-50 text-primary-700 shadow-sm'
                                                : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:bg-gray-50'
                                        }`}
                                    >
                                        <Icon size={18} />
                                        <span className="text-center leading-tight">{m.label}</span>
                                    </button>
                                );
                            })}
                        </div>

                        {/* Method-specific Details */}
                        {paymentMethod === 'cash' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Input
                                    label="Paid Amount (LKR)"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    placeholder={totals.grand.toFixed(2)}
                                    value={paidAmount}
                                    onChange={(e) => setPaidAmount(e.target.value)}
                                />
                                <div className="rounded-lg bg-gray-50 border border-gray-200 px-3.5 py-2.5 flex flex-col justify-center">
                                    <span className="text-[11px] text-gray-500">Order Total</span>
                                    <span className="text-sm font-bold text-gray-900">{fmt(totals.grand)}</span>
                                </div>
                            </div>
                        )}

                        {paymentMethod === 'card' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Input
                                    label="Card / Terminal Reference"
                                    placeholder="e.g. Auth Code / Slip # 49201"
                                    value={referenceNumber}
                                    onChange={(e) => setReferenceNumber(e.target.value)}
                                />
                                <Select
                                    label="Paid From Bank Account"
                                    placeholder="Select bank account..."
                                    options={bankAccountOptions}
                                    value={bankAccountId}
                                    onChange={(e) => setBankAccountId(e.target.value)}
                                />
                                <Input
                                    label="Paid Amount (LKR)"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    placeholder={totals.grand.toFixed(2)}
                                    value={paidAmount}
                                    onChange={(e) => setPaidAmount(e.target.value)}
                                />
                            </div>
                        )}

                        {paymentMethod === 'bank_transfer' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Input
                                    label="Bank Name"
                                    placeholder="e.g. Commercial / BOC / Sampath"
                                    value={bankName}
                                    onChange={(e) => setBankName(e.target.value)}
                                />
                                <Input
                                    label="Transfer Ref / Slip No."
                                    placeholder="e.g. TXN9872145"
                                    value={referenceNumber}
                                    onChange={(e) => setReferenceNumber(e.target.value)}
                                />
                                <Select
                                    label="Paid From Bank Account"
                                    placeholder="Select bank account..."
                                    options={bankAccountOptions}
                                    value={bankAccountId}
                                    onChange={(e) => setBankAccountId(e.target.value)}
                                />
                                <Input
                                    label="Paid Amount (LKR)"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    placeholder={totals.grand.toFixed(2)}
                                    value={paidAmount}
                                    onChange={(e) => setPaidAmount(e.target.value)}
                                />
                            </div>
                        )}

                        {paymentMethod === 'cheque' && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <Input
                                    label="Cheque Number"
                                    required
                                    placeholder="e.g. CHQ-482910"
                                    value={chequeNumber}
                                    onChange={(e) => setChequeNumber(e.target.value)}
                                />
                                <Input
                                    label="Cheque Date"
                                    type="date"
                                    value={chequeDate}
                                    onChange={(e) => setChequeDate(e.target.value)}
                                />
                                <Input
                                    label="Bank & Branch Name"
                                    placeholder="e.g. HNB - Kollupitiya"
                                    value={bankName}
                                    onChange={(e) => setBankName(e.target.value)}
                                />
                                <Select
                                    label="Bank Account"
                                    placeholder="Select bank account..."
                                    options={bankAccountOptions}
                                    value={bankAccountId}
                                    onChange={(e) => setBankAccountId(e.target.value)}
                                />
                                <Input
                                    label="Cheque Amount (LKR)"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    placeholder={totals.grand.toFixed(2)}
                                    value={paidAmount}
                                    onChange={(e) => setPaidAmount(e.target.value)}
                                />
                            </div>
                        )}

                        {paymentMethod === 'credit' && (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <Input
                                    label="Credit Days"
                                    type="number"
                                    min="0"
                                    placeholder="e.g. 30"
                                    value={creditDays}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        setCreditDays(val);
                                        const days = parseInt(val, 10);
                                        if (!Number.isNaN(days) && days >= 0) {
                                            const d = new Date();
                                            d.setDate(d.getDate() + days);
                                            setDueDate(d.toISOString().split('T')[0]);
                                        }
                                    }}
                                />
                                <Input
                                    label="Due Date"
                                    type="date"
                                    value={dueDate}
                                    onChange={(e) => setDueDate(e.target.value)}
                                />
                                <Input
                                    label="Advance Paid (optional)"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    placeholder="0.00"
                                    value={paidAmount}
                                    onChange={(e) => setPaidAmount(e.target.value)}
                                />
                            </div>
                        )}
                    </Card>

                    <Card className="p-6">
                        <h3 className="text-sm font-semibold text-gray-700 mb-4">Notes</h3>
                        <div className="space-y-4">
                            <Textarea label="Notes to Supplier" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
                            <Textarea label="Internal Notes" rows={2} value={internalNotes} onChange={(e) => setInternalNotes(e.target.value)} />
                        </div>
                    </Card>
                </div >

                <div>
                    <Card className="p-6 sticky top-6">
                        <h3 className="text-sm font-semibold text-gray-700 mb-4">Summary</h3>
                        <div className="space-y-3 text-sm">
                            <div className="flex justify-between"><span className="text-gray-600">Subtotal</span><span>{fmt(totals.sub)}</span></div>
                            <div className="flex justify-between"><span className="text-gray-600">Discount</span><span className="text-red-600">-{fmt(totals.disc)}</span></div>
                            <div className="flex justify-between"><span className="text-gray-600">Tax</span><span>{fmt(totals.tax)}</span></div>
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-gray-600">Shipping</span>
                                <input type="number" step="0.01" min="0" value={shippingCost} onChange={(e) => setShippingCost(e.target.value)}
                                    className="w-28 px-2 py-1 border border-gray-300 rounded text-sm text-right" />
                            </div>
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-gray-600">Other Charges</span>
                                <input type="number" step="0.01" min="0" value={otherCharges} onChange={(e) => setOtherCharges(e.target.value)}
                                    className="w-28 px-2 py-1 border border-gray-300 rounded text-sm text-right" />
                            </div>
                            <div className="pt-3 border-t flex justify-between">
                                <span className="font-semibold">Grand Total</span>
                                <span className="font-bold text-lg text-primary-600">{fmt(totals.grand)}</span>
                            </div>
                        </div>

                        <div className="mt-6 space-y-2">
                            {isEdit ? (
                                <Button variant="primary" fullWidth onClick={() => submit(false)} loading={isSaving}
                                    disabled={!supplierId || !warehouseId || items.length === 0}>
                                    <Save size={16} className="mr-1.5" /> Save Changes
                                </Button>
                            ) : (
                                <>
                                    <Button variant="primary" fullWidth onClick={() => submit(false)} loading={isSaving}
                                        disabled={!supplierId || !warehouseId || items.length === 0}>
                                        <Save size={16} className="mr-1.5" /> Create &amp; Approve
                                    </Button>
                                    <Button variant="outline" fullWidth onClick={() => submit(true)} loading={isSaving}
                                        disabled={!supplierId || !warehouseId || items.length === 0}>
                                        Save as Draft
                                    </Button>
                                </>
                            )}
                        </div>
                    </Card>
                </div>
            </div >
            <QuickCreateSupplierModal
                isOpen={isQuickSupplierOpen}
                onClose={() => setIsQuickSupplierOpen(false)}
                onCreated={(newSupplier) => setSupplierId(newSupplier._id)}
            />

            <QuickCreateProductModal
                isOpen={isQuickProductOpen}
                onClose={() => { setIsQuickProductOpen(false); setQuickProductLineIdx(null); }}
                defaultProductType="raw_material"
                onCreated={(newProduct) => {
                    if (quickProductLineIdx !== null) {
                        updateItem(quickProductLineIdx, 'productId', newProduct._id);
                    }
                    setQuickProductLineIdx(null);
                }}
            />
        </div >
    );
}