import { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
    Search, Plus, Minus, Trash2, ShoppingCart, Save, X,
    Package, AlertCircle, UserPlus, PackagePlus, CreditCard,
    CheckCircle, ArrowLeft, LayoutGrid, Landmark, Banknote, FileText,
    Printer, MessageSquare, Phone, RotateCcw, Wallet, Gift
} from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { customersApi } from '../features/customers/customersApi';
import { productsApi } from '../features/products/productsApi';
import { stockApi } from '../features/stock/stockApi';
import { useWarehouses } from '../features/warehouses/useWarehouses';
import { useCategories } from '../features/products/useProducts';
import { isPackage, packageParts, sellableQty, separatePrice, stockParts } from '../features/products/packages';
import QuantityOfferChips from '../features/products/QuantityOfferChips';
import { useCreateSalesOrder } from '../features/salesOrders/useSalesOrders';
import { salesOrdersApi } from '../features/salesOrders/salesOrdersApi';
import { useCreateCustomer } from '../features/customers/useCustomers';
import QuickCreateCustomerModal from '../features/customers/QuickCreateCustomerModal';
import { posSessionsApi } from '../features/posSessions/posSessionsApi';
import PosSessionModal from '../features/posSessions/PosSessionModal';
import CloseRegisterModal from '../features/posSessions/CloseRegisterModal';
import ThermalReceipt from '../components/print/ThermalReceipt';
import api from '../api/axios';
import { useCompanySettings } from '../features/settings/useSettings';
import { settingsApi } from '../features/settings/settingsApi';
import { invoicesApi } from '../features/invoices/invoicesApi';
import { paymentsApi } from '../features/payments/paymentsApi';

import { useAuthStore } from '../store/authStore';
import { useMobile } from '../hooks/useMobile';
import { isCompletePhone, PHONE_ERROR, phoneKey, toPhoneInput } from '../utils/phone';

export default function PosPage() {
    const { user } = useAuthStore();
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const createOrder = useCreateSalesOrder();
    const isMobile = useMobile();
    const [showCartOnMobile, setShowCartOnMobile] = useState(false);

    // Pre-fetch settings for receipt
    useCompanySettings();

    // Cart & Return state
    const [posMode, setPosMode] = useState('sale'); // 'sale' | 'return'
    const [customerId, setCustomerId] = useState('');
    const [sourceWarehouseId, setSourceWarehouseId] = useState('');
    const [cart, setCart] = useState([]); // [{ productId, name, code, price, qty, discountPercent, available, taxRate, taxable }]
    const [returnItems, setReturnItems] = useState([]); // [{ productId, name, code, unitPrice, qty, condition, unitOfMeasure, invoiceId, invoiceNumber, maxQty }]
    const [returnRefundMethod, setReturnRefundMethod] = useState('cash'); // 'cash' | 'credit_note'
    const [isProcessingReturn, setIsProcessingReturn] = useState(false);
    const [returnSourceMode, setReturnSourceMode] = useState('invoice'); // 'invoice' | 'manual'
    const [returnInvoiceSearch, setReturnInvoiceSearch] = useState('');
    const [selectedReturnInvoice, setSelectedReturnInvoice] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [activeCategory, setActiveCategory] = useState('all');
    const [customerSearch, setCustomerSearch] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [phoneSearch, setPhoneSearch] = useState('');
    const [orderDiscountType, setOrderDiscountType] = useState('fixed'); // 'percent' | 'fixed'
    const [orderDiscountValue, setOrderDiscountValue] = useState('');
    const [otherChargeLabel, setOtherChargeLabel] = useState('Other / Transport');
    const [otherChargeAmount, setOtherChargeAmount] = useState('');
    const createCustomer = useCreateCustomer();

    // Modals
    const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
    const [returnToCheckoutAfterCustomerEdit, setReturnToCheckoutAfterCustomerEdit] = useState(false);
    const [isSessionModalOpen, setIsSessionModalOpen] = useState(false);
    const [isCloseRegisterModalOpen, setIsCloseRegisterModalOpen] = useState(false);
    const [isClearCartConfirmOpen, setIsClearCartConfirmOpen] = useState(false);
    const [isCalculatorModalOpen, setIsCalculatorModalOpen] = useState(false);
    const [calculatorCashReceived, setCalculatorCashReceived] = useState('');
    const [calculatorChangeReturned, setCalculatorChangeReturned] = useState(0);
    const [posPaymentMethod, setPosPaymentMethod] = useState('cash'); // 'cash' | 'card' | 'bank_transfer' | 'cheque' | 'credit_payment'
    const [posBankAccountId, setPosBankAccountId] = useState('');
    const [isAddBankModalOpen, setIsAddBankModalOpen] = useState(false);
    const [isSavingBank, setIsSavingBank] = useState(false);
    const [newBankForm, setNewBankForm] = useState({
        bankName: '',
        branchName: '',
        accountName: '',
        accountNumber: '',
        category: 'received',
        currentBalance: 0,
    });

    const handleQuickAddBankAccount = async () => {
        if (!newBankForm.bankName.trim() || !newBankForm.accountName.trim() || !newBankForm.accountNumber.trim()) {
            toast.error('Please enter Bank Name, Account Name, and Account Number');
            return;
        }
        setIsSavingBank(true);
        try {
            const res = await api.post('/bank-accounts', {
                bankName: newBankForm.bankName.trim(),
                branchName: newBankForm.branchName.trim() || undefined,
                accountName: newBankForm.accountName.trim(),
                accountNumber: newBankForm.accountNumber.trim(),
                category: newBankForm.category || 'received',
                currentBalance: Number(newBankForm.currentBalance) || 0,
            });
            const created = res.data?.data;
            await queryClient.invalidateQueries({ queryKey: ['bank-accounts'] });
            if (created?._id) {
                setPosBankAccountId(created._id);
            }
            toast.success('Bank account added & selected');
            setIsAddBankModalOpen(false);
            setNewBankForm({
                bankName: '',
                branchName: '',
                accountName: '',
                accountNumber: '',
                category: 'received',
                currentBalance: 0,
            });
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to add bank account');
        } finally {
            setIsSavingBank(false);
        }
    };

    const renderAddBankToggleButton = () => (
        <button
            type="button"
            onClick={() => setIsAddBankModalOpen((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border transition focus:outline-none focus:ring-2 ${
                isAddBankModalOpen
                    ? 'text-gray-600 bg-gray-100 border-gray-200 hover:bg-gray-200 focus:ring-gray-300'
                    : 'text-indigo-700 bg-indigo-50 border-indigo-200 hover:bg-indigo-100 focus:ring-indigo-300'
            }`}
        >
            {isAddBankModalOpen ? (
                <>
                    <X size={13} /> Close
                </>
            ) : (
                <>
                    <Plus size={13} /> Add Bank Account
                </>
            )}
        </button>
    );

    const renderInlineAddBankForm = () => (
        <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50/40 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-2.5 bg-indigo-50/80 border-b border-indigo-100">
                <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-100 text-indigo-700">
                        <Landmark size={13} />
                    </span>
                    <p className="text-xs font-semibold text-indigo-950">New Bank Account</p>
                </div>
                <button
                    type="button"
                    onClick={() => setIsAddBankModalOpen(false)}
                    className="p-1 rounded-md text-gray-500 hover:text-gray-700 hover:bg-indigo-100/70 transition focus:outline-none focus:ring-2 focus:ring-indigo-300"
                    title="Close"
                >
                    <X size={14} />
                </button>
            </div>

            <div className="p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                            Account Category
                        </label>
                        <select
                            value={newBankForm.category}
                            onChange={(e) => setNewBankForm((f) => ({ ...f, category: e.target.value }))}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-500"
                        >
                            <option value="received">Received Account</option>
                            <option value="payment">Payment Account</option>
                            <option value="saving">Saving Account</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                            Bank Name <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. Bank of Ceylon"
                            value={newBankForm.bankName}
                            onChange={(e) => setNewBankForm((f) => ({ ...f, bankName: e.target.value }))}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-500"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                            Account Name <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. Main Business Account"
                            value={newBankForm.accountName}
                            onChange={(e) => setNewBankForm((f) => ({ ...f, accountName: e.target.value }))}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-500"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                            Account Number <span className="text-red-500">*</span>
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. 0012345678"
                            value={newBankForm.accountNumber}
                            onChange={(e) => setNewBankForm((f) => ({ ...f, accountNumber: e.target.value }))}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-500"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                            Branch <span className="text-gray-400 font-normal">(optional)</span>
                        </label>
                        <input
                            type="text"
                            placeholder="e.g. Colombo Main"
                            value={newBankForm.branchName}
                            onChange={(e) => setNewBankForm((f) => ({ ...f, branchName: e.target.value }))}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-500"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">
                            Opening Balance (LKR)
                        </label>
                        <input
                            type="number"
                            min="0"
                            step="0.01"
                            placeholder="0.00"
                            value={newBankForm.currentBalance === 0 ? '' : newBankForm.currentBalance}
                            onChange={(e) => setNewBankForm((f) => ({ ...f, currentBalance: e.target.value }))}
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-500 [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                    </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-indigo-100">
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setIsAddBankModalOpen(false)}
                        disabled={isSavingBank}
                    >
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        onClick={handleQuickAddBankAccount}
                        loading={isSavingBank}
                    >
                        Save &amp; Select
                    </Button>
                </div>
            </div>
        </div>
    );
    const [posTransactionRef, setPosTransactionRef] = useState('');
    const [posBankName, setPosBankName] = useState('');
    const [posChequeNumber, setPosChequeNumber] = useState('');
    const [posChequeDate, setPosChequeDate] = useState(new Date().toISOString().split('T')[0]);
    const [receiptDelivery, setReceiptDelivery] = useState('print'); // 'print' | 'sms' | 'both'
    const [checkoutSmsPhone, setCheckoutSmsPhone] = useState('');

    // Outstanding Debt Modals
    const [isOutstandingDebtsModalOpen, setIsOutstandingDebtsModalOpen] = useState(false);
    const [isDebtPaymentModalOpen, setIsDebtPaymentModalOpen] = useState(false);
    const [debtPaymentAmount, setDebtPaymentAmount] = useState('');
    const [debtPaymentMethod, setDebtPaymentMethod] = useState('cash');
    const [debtBankAccountId, setDebtBankAccountId] = useState('');
    const [debtTransactionRef, setDebtTransactionRef] = useState('');
    const [debtBankName, setDebtBankName] = useState('');
    const [debtChequeNumber, setDebtChequeNumber] = useState('');
    const [debtChequeDate, setDebtChequeDate] = useState(new Date().toISOString().split('T')[0]);

    // Checkout Debt Settlement Options
    const [settleDebtOption, setSettleDebtOption] = useState('none'); // 'none' | 'full' | 'partial'
    const [checkoutDebtAmount, setCheckoutDebtAmount] = useState('');
    const [debtPaymentFromCheckout, setDebtPaymentFromCheckout] = useState(false);

    const isValidSmsPhone = (raw) => {
        if (!raw) return false;
        const cleaned = String(raw).trim().replace(/[\s\-().]/g, '');
        return /^(\+94\d{9}|0094\d{9}|94\d{9}|0\d{9}|7\d{8}|\+\d{10,15})$/.test(cleaned);
    };

    // Direct Printing
    const [recentInvoice, setRecentInvoice] = useState(null);
    const [paymentForPrint, setPaymentForPrint] = useState([]);

    // Data
    const { data: activeSessionData, isLoading: isLoadingSession } = useQuery({
        queryKey: ['pos-sessions', 'active'],
        queryFn: posSessionsApi.getActive,
        retry: false
    });
    const activeSession = activeSessionData?.data;
    const { data: bankAccountsData } = useQuery({
        queryKey: ['bank-accounts'],
        queryFn: async () => (await api.get('/bank-accounts')).data
    });
    const bankAccounts = bankAccountsData?.data || [];

    // Fetch customer outstanding debts when customer is selected
    const { data: outstandingDebtsData, refetch: refetchOutstandingDebts, isLoading: isLoadingDebts, error: debtsError } = useQuery({
        queryKey: ['customer-outstanding-debts', customerId],
        queryFn: () => invoicesApi.getCustomerOutstandingDebts(customerId),
        enabled: !!customerId,
        retry: false,
    });
    const outstandingDebts = outstandingDebtsData?.data;

    const { data: warehousesData } = useWarehouses({ isActive: true });
    const { data: customersData } = useQuery({
        queryKey: ['customers', 'active'],
        queryFn: () => customersApi.list({ status: 'active', limit: 500 }),
    });
    const { data: productsData } = useQuery({
        queryKey: ['products', 'active', 'pos'],
        queryFn: () => productsApi.list({ status: 'active', limit: 2000 }),
        staleTime: 0,
        refetchOnMount: 'always',
    });
    const { data: categoriesData } = useCategories({ isActive: 'true' });
    const { data: stockData } = useQuery({
        queryKey: ['stock', 'pos', sourceWarehouseId],
        queryFn: () => stockApi.list({ warehouseId: sourceWarehouseId, limit: 2000 }),
        enabled: !!sourceWarehouseId,
        staleTime: 0,
        refetchOnMount: 'always',
    });
    const {
        data: returnInvoicesData,
        isLoading: isLoadingReturnInvoices,
        isFetching: isFetchingReturnInvoices,
    } = useQuery({
        queryKey: ['pos-return-invoices', returnInvoiceSearch],
        queryFn: () =>
            invoicesApi.list({
                search: returnInvoiceSearch.trim() || undefined,
                limit: 25,
                sortBy: 'invoiceDate',
                sortOrder: 'desc',
            }),
        enabled: posMode === 'return' && returnSourceMode === 'invoice' && !selectedReturnInvoice,
        staleTime: 10_000,
    });
    const returnInvoices = useMemo(
        () =>
            (returnInvoicesData?.data || []).filter(
                (inv) => inv.status !== 'cancelled' && inv.paymentStatus !== 'cancelled'
            ),
        [returnInvoicesData]
    );

    const warehouses = warehousesData?.data || [];
    const customers = customersData?.data || [];
    const products = productsData?.data || [];
    const categories = categoriesData?.data || [];
    const stockItems = stockData?.data || [];

    // Set default warehouse
    useEffect(() => {
        if (!sourceWarehouseId && warehouses.length > 0) {
            const assignedVan = warehouses.find((w) => w.assignedRep === user?._id || w.assignedRep?._id === user?._id);
            const def = assignedVan || warehouses.find((w) => w.isDefault) || warehouses[0];
            if (def) setSourceWarehouseId(def._id);
        }
    }, [warehouses, sourceWarehouseId, user]);

    // Removed auto-select walk-in logic per user request

    // Build stock map
    const stockMap = useMemo(() => {
        const map = new Map();
        stockItems.forEach((s) => {
            const pid = s.productId?._id || s.productId;
            const existing = map.get(pid) || { onHand: 0, reserved: 0 };
            existing.onHand += s.quantities?.onHand || 0;
            existing.reserved += s.quantities?.reserved || 0;
            map.set(pid, existing);
        });
        return map;
    }, [stockItems]);

    const freeStock = (productId) => {
        const stock = stockMap.get(productId);
        return stock ? Math.max(0, stock.onHand - stock.reserved) : 0;
    };

    // Most of this line that can be sold. Other lines may use the same products,
    // e.g. a single frame and a package with that frame inside.
    const lineLimit = (line, lines) =>
        sellableQty(line.parts, freeStock, lines.filter((i) => i.productId !== line.productId));

    const hasPackages = products.some(isPackage);

    // The Packages tab already covers a category that holds only packages
    const categoryTabs = useMemo(() => {
        const catOf = (p) => p.categoryId?._id || p.categoryId;
        const packageCats = new Set(products.filter(isPackage).map(catOf));
        const singleCats = new Set(products.filter((p) => !isPackage(p)).map(catOf));
        return categories.filter((c) => !packageCats.has(c._id) || singleCats.has(c._id));
    }, [products, categories]);

    // Filter products, packages first
    const filteredProducts = useMemo(() => {
        let result = [...products].sort((a, b) => isPackage(b) - isPackage(a));
        if (activeCategory === 'packages') {
            result = result.filter(isPackage);
        } else if (activeCategory !== 'all') {
            result = result.filter((p) => (p.categoryId?._id || p.categoryId) === activeCategory);
        }
        if (searchQuery) {
            const q = searchQuery.toLowerCase();
            result = result.filter((p) =>
                p.name?.toLowerCase().includes(q)
                || p.productCode?.toLowerCase().includes(q)
                || p.barcode?.toLowerCase().includes(q)
            );
        }
        return result;
    }, [products, activeCategory, searchQuery]);

    // +94771234567 and 0771234567 both become 0771234567
    const normalizePhone = (p) => (phoneKey(p) ? `0${phoneKey(p)}` : '');

    const customerSuggestions = useMemo(() => {
        if ((!customerSearch && !phoneSearch) || customerId) return [];
        const q = customerSearch.toLowerCase();
        const ph = toPhoneInput(phoneSearch);
        return customers.filter(c => {
            const cPhone = normalizePhone(c.primaryContact?.phone);
            const cMobile = normalizePhone(c.primaryContact?.mobile);
            if (customerSearch) return (
                c.displayName?.toLowerCase().includes(q) ||
                cPhone.includes(q) ||
                cMobile.includes(q) ||
                c.customerCode?.toLowerCase().includes(q)
            );
            if (phoneSearch) return cPhone.includes(ph) || cMobile.includes(ph);
            return false;
        }).slice(0, 5);
    }, [customerSearch, phoneSearch, customers, customerId]);

    const phoneSuggestions = useMemo(() => {
        if (!phoneSearch || customerId) return [];
        const ph = toPhoneInput(phoneSearch);
        if (!ph) return [];
        return customers.filter(c => {
            const cPhone = normalizePhone(c.primaryContact?.phone);
            const cMobile = normalizePhone(c.primaryContact?.mobile);
            return cPhone.includes(ph) || cMobile.includes(ph);
        }).slice(0, 5);
    }, [phoneSearch, customers, customerId]);

    // Helper: get tier price for product at given quantity
    const getTierPrice = (product, qty) => {
        if (!product.tierPricing || product.tierPricing.length === 0) return product.basePrice;
        const tiers = [...product.tierPricing].sort((a, b) => (b.minQuantity || 0) - (a.minQuantity || 0));
        for (const tier of tiers) {
            if (qty >= (tier.minQuantity || 0)) {
                const maxOk = !tier.maxQuantity || qty <= tier.maxQuantity;
                if (maxOk && tier.price > 0) return tier.price;
            }
        }
        return product.basePrice;
    };

    // Quantity prices like "3 for 1000" need extra decimals per piece so the line total stays exact
    const roundUnitPrice = (price, tiers) => +price.toFixed(tiers?.length ? 6 : 2);

    const selectedCustomer = customers.find((c) => c._id === customerId);
    const customerOptions = customers.map((c) => ({
        value: c._id,
        label: `${c.displayName} (${c.customerCode})`,
    }));

    // Cart actions
    const addToCart = (product, addQty = 1) => {
        const parts = stockParts(product);
        const limitIn = (lines) => lineLimit({ productId: product._id, parts }, lines);

        if (sellableQty(parts, freeStock) <= 0) {
            toast.error(`${product.name} is out of stock at this warehouse`);
            return;
        }

        setCart((prev) => {
            const available = limitIn(prev);
            const existing = prev.find((i) => i.productId === product._id);
            if (existing) {
                if (existing.qty + addQty > available) {
                    toast.error(`Only ${available} available`);
                    return prev;
                }
                const newQty = existing.qty + addQty;
                const tierPrice = getTierPrice(product, newQty);
                let price = tierPrice;
                if (selectedCustomer?.defaultDiscountPercent) {
                    price = price * (1 - selectedCustomer.defaultDiscountPercent / 100);
                }
                return prev.map((i) => i.productId === product._id
                    ? { ...i, qty: newQty, price: roundUnitPrice(price, product.tierPricing), tierPricing: product.tierPricing } : i);
            }

            if (addQty > available) {
                toast.error(`Only ${available} available`);
                return prev;
            }
            const tierPrice = getTierPrice(product, addQty);
            let price = tierPrice;
            if (selectedCustomer?.defaultDiscountPercent) {
                price = price * (1 - selectedCustomer.defaultDiscountPercent / 100);
            }

            return [...prev, {
                productId: product._id,
                name: product.name,
                code: product.productCode,
                price: roundUnitPrice(price, product.tierPricing),
                qty: addQty,
                discountPercent: 0,
                discountAmount: 0,
                discountType: 'fixed', // 'percent' | 'fixed'
                discountValue: '',
                parts,
                contents: isPackage(product) ? packageParts(product) : null,
                unitOfMeasure: product.unitOfMeasure,
                tierPricing: product.tierPricing || [],
                basePrice: product.basePrice,
            }];
        });
    };

    const addToReturnCart = (product) => {
        setReturnItems((prev) => {
            const existing = prev.find((i) => i.productId === product._id);
            if (existing) {
                return prev.map((i) =>
                    i.productId === product._id ? { ...i, qty: i.qty + 1 } : i
                );
            }
            return [
                ...prev,
                {
                    productId: product._id,
                    name: product.name,
                    code: product.productCode,
                    unitPrice: +(product.basePrice || 0).toFixed(2),
                    qty: 1,
                    condition: 'resellable',
                    unitOfMeasure: product.unitOfMeasure,
                },
            ];
        });
    };

    const updateItemDiscount = (productId, value, typeOverride) => {
        setCart((prev) =>
            prev.map((i) => {
                if (i.productId !== productId) return i;
                const dType = typeOverride || i.discountType || 'fixed';
                if (value === '' || value === null || value === undefined) {
                    return { ...i, discountType: dType, discountValue: '', discountPercent: 0, discountAmount: 0 };
                }
                const raw = parseFloat(value);
                const safeVal = Number.isNaN(raw) ? 0 : Math.max(0, raw);
                const lineGross = i.qty * i.price;
                if (dType === 'percent') {
                    if (safeVal > 100 && (+i.discountPercent || 0) <= 100) {
                        toast.error('Percentage discount max is 100%. Switch to Rs for a fixed amount.', { id: 'disc-pct-cap' });
                    }
                    const pct = Math.min(100, safeVal);
                    return { ...i, discountType: 'percent', discountValue: pct, discountPercent: pct, discountAmount: 0 };
                }
                const amt = safeVal;
                return { ...i, discountType: 'fixed', discountValue: amt, discountPercent: 0, discountAmount: amt };
            })
        );
    };

    const toggleItemDiscountType = (productId, nextType) => {
        setCart((prev) =>
            prev.map((i) => {
                if (i.productId !== productId) return i;
                if ((i.discountType || 'fixed') === nextType) return i;
                return { ...i, discountType: nextType, discountValue: '', discountPercent: 0, discountAmount: 0 };
            })
        );
    };

    const selectInvoiceForReturn = (inv) => {
        if (!inv) return;
        if (selectedReturnInvoice && selectedReturnInvoice._id !== inv._id && returnItems.length > 0) {
            setReturnItems([]);
        } else if (!selectedReturnInvoice && returnItems.some((r) => r.invoiceId !== inv._id)) {
            setReturnItems([]);
        }
        setSelectedReturnInvoice(inv);
        const invCustId = inv.customerId?._id || inv.customerId || '';
        const invCustName = inv.customerSnapshot?.name || inv.customerId?.displayName || '';
        const invCustPhone =
            inv.customerSnapshot?.phone ||
            inv.customerId?.primaryContact?.phone ||
            inv.customerId?.primaryContact?.mobile ||
            '';
        if (invCustId) setCustomerId(String(invCustId));
        if (invCustName) setCustomerSearch(invCustName);
        if (invCustPhone) {
            setCustomerPhone(invCustPhone);
            setPhoneSearch(invCustPhone);
        }
    };

    const addInvoiceItemToReturn = (item, inv) => {
        const prodId = String(item.productId?._id || item.productId || '');
        if (!prodId) return;
        const maxQty = Number(item.quantity) || 1;
        const unitPrice =
            item.quantity > 0 && item.lineTotal != null
                ? +(item.lineTotal / item.quantity).toFixed(2)
                : +(Number(item.unitPrice) || 0).toFixed(2);

        setReturnItems((prev) => {
            const existing = prev.find((i) => String(i.productId) === prodId);
            if (existing) {
                if (existing.qty >= maxQty) {
                    toast.error(`Maximum purchased qty is ${maxQty}`);
                    return prev;
                }
                return prev.map((i) =>
                    String(i.productId) === prodId
                        ? { ...i, qty: i.qty + 1, maxQty, invoiceId: inv._id, invoiceNumber: inv.invoiceNumber }
                        : i
                );
            }
            return [
                ...prev,
                {
                    productId: prodId,
                    name: item.productName || item.productId?.name || 'Item',
                    code: item.productCode || '',
                    unitPrice,
                    qty: 1,
                    maxQty,
                    purchasedQty: maxQty,
                    condition: 'resellable',
                    unitOfMeasure: item.unitOfMeasure || 'pcs',
                    invoiceId: inv._id,
                    invoiceNumber: inv.invoiceNumber,
                },
            ];
        });
    };

    const updateReturnQty = (productId, delta) => {
        setReturnItems((prev) =>
            prev
                .map((i) => {
                    if (String(i.productId) !== String(productId)) return i;
                    const nextQty = i.qty + delta;
                    if (i.maxQty != null && nextQty > i.maxQty) {
                        toast.error(`Maximum purchased qty is ${i.maxQty}`);
                        return i;
                    }
                    return { ...i, qty: Math.max(0, nextQty) };
                })
                .filter((i) => i.qty > 0)
        );
    };

    const updateReturnField = (productId, field, value) => {
        setReturnItems((prev) =>
            prev.map((i) => (i.productId === productId ? { ...i, [field]: value } : i))
        );
    };

    const removeFromReturnCart = (productId) => {
        setReturnItems((prev) => prev.filter((i) => i.productId !== productId));
    };

    const updateQty = (productId, delta) => {
        setCart((prev) => prev.map((i) => {
            if (i.productId !== productId) return i;
            const newQty = i.qty + delta;
            if (newQty <= 0) return null;
            const available = lineLimit(i, prev);
            if (delta > 0 && newQty > available) {
                toast.error(`Only ${available} available`);
                return i;
            }
            // Recalculate tier price on qty change
            const newPrice = getTierPrice({ basePrice: i.basePrice || i.price, tierPricing: i.tierPricing || [] }, newQty);
            let finalPrice = newPrice;
            if (selectedCustomer?.defaultDiscountPercent) {
                finalPrice = finalPrice * (1 - selectedCustomer.defaultDiscountPercent / 100);
            }
            return { ...i, qty: newQty, price: roundUnitPrice(finalPrice, i.tierPricing) };
        }).filter(Boolean));
    };

    const setQty = (productId, qty) => {
        setCart((prev) => prev.map((i) => {
            if (i.productId !== productId) return i;
            const newQty = Math.max(0, +qty || 0);
            const available = lineLimit(i, prev);
            if (newQty > available) {
                toast.error(`Only ${available} available`);
                return i;
            }
            // Recalculate tier price on qty change
            const newPrice = getTierPrice({ basePrice: i.basePrice || i.price, tierPricing: i.tierPricing || [] }, newQty);
            let finalPrice = newPrice;
            if (selectedCustomer?.defaultDiscountPercent) {
                finalPrice = finalPrice * (1 - selectedCustomer.defaultDiscountPercent / 100);
            }
            return { ...i, qty: newQty, price: roundUnitPrice(finalPrice, i.tierPricing) };
        }).filter((i) => i.qty > 0));
    };

    const removeFromCart = (productId) => {
        setCart((prev) => prev.filter((i) => i.productId !== productId));
    };

    const clearCart = () => {
        if (cart.length === 0 && returnItems.length === 0) return;
        setIsClearCartConfirmOpen(true);
    };

    const handleConfirmClearCart = () => {
        setCart([]);
        setReturnItems([]);
        setSelectedReturnInvoice(null);
        setReturnInvoiceSearch('');
        setIsClearCartConfirmOpen(false);
    };

    // Totals (with per-item discounts, order discounts, extra charges, and return credit)
    const totals = useMemo(() => {
        let subtotal = 0;
        let itemDiscountTotal = 0;
        cart.forEach((item) => {
            const lineGross = item.qty * item.price;
            const dType = item.discountType || 'fixed';
            const lineDisc = dType === 'fixed'
                ? (+item.discountAmount || 0)
                : lineGross * ((+item.discountPercent || 0) / 100);
            subtotal += lineGross - lineDisc;
            itemDiscountTotal += lineDisc;
        });
        subtotal = Math.max(0, subtotal);
        const rawOrderVal = Math.max(0, parseFloat(orderDiscountValue) || 0);
        const totalDiscount = orderDiscountType === 'percent'
            ? subtotal * (Math.min(100, rawOrderVal) / 100)
            : Math.min(subtotal, rawOrderVal);
        const otherCharges = Math.max(0, +otherChargeAmount || 0);
        const grandTotal = Math.max(0, subtotal - totalDiscount + otherCharges);

        const returnTotal = returnItems.reduce(
            (s, r) => s + (+r.qty || 0) * (+r.unitPrice || 0),
            0
        );
        const creditApplied = Math.min(grandTotal, returnTotal);
        const netPayable = Math.max(0, grandTotal - creditApplied);
        const netRefund = Math.max(0, returnTotal - grandTotal);

        return {
            subtotal: +subtotal.toFixed(2),
            itemDiscountTotal: +itemDiscountTotal.toFixed(2),
            orderDiscount: +totalDiscount.toFixed(2),
            otherCharges: +otherCharges.toFixed(2),
            grandTotal: +grandTotal.toFixed(2),
            returnTotal: +returnTotal.toFixed(2),
            creditApplied: +creditApplied.toFixed(2),
            netPayable: +netPayable.toFixed(2),
            netRefund: +netRefund.toFixed(2),
            itemCount: cart.reduce((s, i) => s + i.qty, 0),
            returnCount: returnItems.reduce((s, i) => s + i.qty, 0),
        };
    }, [cart, returnItems, orderDiscountType, orderDiscountValue, otherChargeAmount]);

    const fmt = (n) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(n || 0);

    // Update cash received when debt settlement option changes
    useEffect(() => {
        if (posPaymentMethod === 'cash') {
            const debtAmount = settleDebtOption === 'full'
                ? (outstandingDebts?.summary?.totalOutstanding || 0)
                : (settleDebtOption === 'partial' ? (parseFloat(checkoutDebtAmount) || 0) : 0);
            const totalPayable = totals.netPayable + debtAmount;
            setCalculatorCashReceived(totalPayable.toString());
            setCalculatorChangeReturned(0);
        }
    }, [settleDebtOption, checkoutDebtAmount, outstandingDebts?.summary?.totalOutstanding, totals.netPayable, posPaymentMethod]);

    const [isSavingInlineCustomer, setIsSavingInlineCustomer] = useState(false);

    const resolveOrCreateCustomer = async (enteredPhone) => {
        let finalCustomerId = customerId;
        if (!finalCustomerId && (customerSearch.trim() || enteredPhone)) {
            const normEntered = normalizePhone(enteredPhone);
            const matchedByPhone = normEntered
                ? customers.find((c) => {
                      const cPhone = normalizePhone(c.primaryContact?.phone);
                      const cMobile = normalizePhone(c.primaryContact?.mobile);
                      return (cPhone && cPhone === normEntered) || (cMobile && cMobile === normEntered);
                  })
                : null;

            if (matchedByPhone) {
                finalCustomerId = matchedByPhone._id;
                setCustomerId(matchedByPhone._id);
                setCustomerSearch('');
                setPhoneSearch('');
            } else {
                if (enteredPhone && !isCompletePhone(enteredPhone)) throw new Error(PHONE_ERROR);
                const autoName = customerSearch.trim() || `Customer (${enteredPhone})`;
                const newCust = await createCustomer.mutateAsync({
                    displayName: autoName,
                    primaryContact: {
                        name: autoName,
                        phone: enteredPhone || undefined,
                    },
                    branchId: sourceWarehouseId || undefined,
                    customerType: 'individual',
                    status: 'active',
                });
                finalCustomerId = newCust.data._id;
                setCustomerId(finalCustomerId);
                setCustomerSearch('');
                setPhoneSearch('');
                queryClient.invalidateQueries({ queryKey: ['customers'] });
            }
        }
        return finalCustomerId;
    };

    const handleSaveNewCustomerInline = async () => {
        const name = customerSearch.trim();
        const phone = customerPhone.trim();
        if (!phone) {
            toast.error('Please enter a phone number');
            return;
        }
        if (!name) {
            toast.error('Please enter a customer name');
            return;
        }
        setIsSavingInlineCustomer(true);
        try {
            await resolveOrCreateCustomer(phone);
            setCheckoutSmsPhone(phone);
        } catch (err) {
            toast.error(err.response?.data?.message || err.message || 'Failed to save customer');
        } finally {
            setIsSavingInlineCustomer(false);
        }
    };

    const handleProcessStandaloneReturn = async () => {
        if (returnItems.length === 0) return;
        const enteredPhone = (customerPhone || '').trim();
        let finalCustomerId;
        try {
            finalCustomerId = await resolveOrCreateCustomer(enteredPhone);
        } catch (err) {
            toast.error(err.response?.data?.message || err.message || 'Failed to create customer');
            return;
        }
        if (!finalCustomerId) { toast.error('Select or enter a customer'); return; }
        if (!sourceWarehouseId) { toast.error('Select a warehouse'); return; }

        setIsProcessingReturn(true);
        try {
            const res = await salesOrdersApi.posReturn({
                customerId: finalCustomerId,
                warehouseId: sourceWarehouseId,
                invoiceId: selectedReturnInvoice?._id || undefined,
                invoiceNumber: selectedReturnInvoice?.invoiceNumber || undefined,
                refundMethod: returnRefundMethod,
                returnItems: returnItems.map((r) => ({
                    productId: r.productId,
                    quantityReturned: r.qty,
                    unitPrice: r.unitPrice,
                    condition: r.condition,
                    invoiceId: r.invoiceId || selectedReturnInvoice?._id || undefined,
                })),
            });
            toast.success(res.message || 'Return processed & stock updated');
            queryClient.invalidateQueries({ queryKey: ['stock'] });
            queryClient.invalidateQueries({ queryKey: ['customerReturns'] });
            queryClient.invalidateQueries({ queryKey: ['creditNotes'] });
            queryClient.invalidateQueries({ queryKey: ['pos-return-invoices'] });
            setIsCalculatorModalOpen(false);
            setReturnItems([]);
            setSelectedReturnInvoice(null);
            setReturnInvoiceSearch('');
            setCustomerId('');
            setCustomerSearch('');
            setCustomerPhone('');
            setPhoneSearch('');
        } catch (err) {
            toast.error(err.response?.data?.message || err.message || 'Return failed');
        } finally {
            setIsProcessingReturn(false);
        }
    };

    const handleCheckout = async (saveAsDraft = false, paymentInfo = null) => {
        const enteredPhone = (paymentInfo?.smsPhone || customerPhone || '').trim();

        // Pure Return Flow
        if (!saveAsDraft && cart.length === 0 && returnItems.length > 0 && paymentInfo === null) {
            if (!sourceWarehouseId) { toast.error('Select a warehouse'); return; }
            if (!activeSession) { toast.error('You must open the cash register first'); setIsSessionModalOpen(true); return; }
            setIsCalculatorModalOpen(true);
            return;
        }

        // When opening Checkout Modal, validate prerequisites before auto-creating a customer
        if (!saveAsDraft && paymentInfo === null) {
            if (!sourceWarehouseId) { toast.error('Select a warehouse'); return; }
            if (cart.length === 0) { toast.error('Cart is empty'); return; }
            if (!activeSession) { toast.error('You must open the cash register first'); setIsSessionModalOpen(true); return; }

            setSettleDebtOption('none');
            setCheckoutDebtAmount('');
            setCalculatorCashReceived(totals.netPayable.toString());
            setCalculatorChangeReturned(0);
            const defaultPhone = (customerPhone || selectedCustomer?.primaryContact?.phone || '').trim();
            setCheckoutSmsPhone(defaultPhone);
            setIsCalculatorModalOpen(true);
            return;
        }

        let finalCustomerId;
        try {
            finalCustomerId = await resolveOrCreateCustomer(enteredPhone);
        } catch (err) {
            console.error('Auto-create customer error:', err);
            toast.error(err.response?.data?.message || err.message || 'Failed to auto-create customer');
            return;
        }

        if (!finalCustomerId) { toast.error('Select or type a customer'); return; }
        if (!sourceWarehouseId) { toast.error('Select a warehouse'); return; }
        if (cart.length === 0) { toast.error('Cart is empty'); return; }
        if (!activeSession) { toast.error('You must open the cash register first'); setIsSessionModalOpen(true); return; }

        // Process debt settlement first if selected
        let debtPaymentResult = null;
        if (settleDebtOption !== 'none' && !saveAsDraft) {
            const debtAmount = settleDebtOption === 'full'
                ? outstandingDebts?.summary?.totalOutstanding
                : parseFloat(checkoutDebtAmount);

            if (debtAmount && debtAmount > 0) {
                try {
                    debtPaymentResult = await paymentsApi.recordCustomerDebtPayment({
                        customerId: finalCustomerId,
                        amount: debtAmount,
                        method: paymentInfo?.method || 'cash',
                        bankAccountId: paymentInfo?.bankAccountId,
                        transactionReference: paymentInfo?.transactionReference,
                        bankName: paymentInfo?.bankName,
                        chequeNumber: paymentInfo?.chequeNumber,
                        chequeDate: paymentInfo?.chequeDate,
                    });
                    toast.success(`Debt payment of ${fmt(debtAmount)} recorded successfully`);
                    // Refresh outstanding debts after payment
                    refetchOutstandingDebts();
                } catch (error) {
                    toast.error(error.response?.data?.message || 'Failed to record debt payment');
                    return;
                }
            }
        }

        const isCash = !paymentInfo || paymentInfo.method === 'cash';
        const debtAmount = settleDebtOption === 'full'
            ? (outstandingDebts?.summary?.totalOutstanding || 0)
            : (settleDebtOption === 'partial' ? (parseFloat(checkoutDebtAmount) || 0) : 0);
        const totalPayable = totals.netPayable + (isCash ? debtAmount : 0);
        const cashAmt = isCash ? (paymentInfo?.cashReceived ?? totalPayable) : totals.netPayable;
        const changeAmt = isCash ? (paymentInfo?.changeReturned || 0) : 0;
        const deliveryMode = paymentInfo?.receiptDelivery || 'print';

        const payload = {
            customerId: finalCustomerId,
            sourceWarehouseId,
            source: 'pos',
            items: cart.map((i) => ({
                productId: i.productId,
                orderedQuantity: i.qty,
                unitPrice: i.price,
                discountPercent: (i.discountType || 'fixed') === 'percent' ? (+i.discountPercent || 0) : 0,
                discountAmount: (i.discountType || 'fixed') === 'fixed' ? (+i.discountAmount || 0) : 0,
            })),
            returnItems: returnItems.length > 0
                ? returnItems.map((r) => ({
                      productId: r.productId,
                      quantityReturned: r.qty,
                      unitPrice: r.unitPrice,
                      condition: r.condition,
                      invoiceId: r.invoiceId || selectedReturnInvoice?._id || undefined,
                  }))
                : undefined,
            returnRefundMethod: returnItems.length > 0 ? returnRefundMethod : undefined,
            orderDiscount: totals.orderDiscount > 0
                ? (orderDiscountType === 'percent'
                    ? { type: 'percentage', value: Math.min(100, Math.max(0, +orderDiscountValue || 0)) }
                    : { type: 'fixed', value: totals.orderDiscount })
                : undefined,
            otherCharges: totals.otherCharges > 0 ? totals.otherCharges : undefined,
            otherChargeLabel: totals.otherCharges > 0 ? (otherChargeLabel.trim() || 'Other / Transport') : undefined,
            status: saveAsDraft ? 'draft' : 'approved',
            paymentMethod: saveAsDraft ? undefined : (paymentInfo?.method || 'cash'),
            cashReceived: saveAsDraft ? undefined : cashAmt,
            changeReturned: saveAsDraft ? undefined : changeAmt,
            transactionReference: saveAsDraft ? undefined : paymentInfo?.transactionReference,
            bankName: saveAsDraft ? undefined : paymentInfo?.bankName,
            chequeNumber: saveAsDraft ? undefined : paymentInfo?.chequeNumber,
            chequeDate: saveAsDraft ? undefined : paymentInfo?.chequeDate,
            bankAccountId: saveAsDraft ? undefined : paymentInfo?.bankAccountId,
            receiptDelivery: saveAsDraft ? undefined : deliveryMode,
            smsPhone: saveAsDraft ? undefined : (paymentInfo?.smsPhone || enteredPhone || undefined),
            frontendBaseUrl: saveAsDraft ? undefined : window.location.origin,
        };

        try {
            const result = await createOrder.mutateAsync(payload);
            if (saveAsDraft) {
                toast.success('Order saved as draft');
                navigate(`/sales-orders/${result.data._id}`);
            } else {
                let fetchedInvoiceId = result.invoiceId || result.data?.invoiceId || null;
                if (!fetchedInvoiceId) {
                    try {
                        const invoicesRes = await api.get('/invoices', { params: { salesOrderId: result.data._id } });
                        if (invoicesRes.data?.data?.length > 0) {
                            fetchedInvoiceId = invoicesRes.data.data[0]._id;
                        }
                    } catch (err) {
                        console.error('Could not fetch invoice as fallback', err);
                    }
                }

                if (['sms', 'both'].includes(deliveryMode)) {
                    if (result.smsResult?.success) {
                        toast.success(`SMS bill & link sent to ${result.smsResult.recipient}`);
                    } else if (result.smsResult && !result.smsResult.success) {
                        toast.error(`Sale saved, but SMS failed: ${result.smsResult.message}`, { duration: 6000 });
                    }
                } else {
                    toast.success('Sale complete! Invoice generated.');
                }

                setCart([]);
                setReturnItems([]);
                setSelectedReturnInvoice(null);
                setReturnInvoiceSearch('');
                setCustomerId('');
                setCustomerSearch('');
                setCustomerPhone('');
                setPhoneSearch('');
                setCheckoutSmsPhone('');
                setOrderDiscountType('fixed');
                setOrderDiscountValue('');
                setOtherChargeAmount('');
                setPosMode('sale');
                setOtherChargeLabel('Other / Transport');
                setOtherChargeAmount('');

                // Navigate to receipt print page ONLY when Print or Both is chosen
                if (fetchedInvoiceId && ['print', 'both'].includes(deliveryMode)) {
                    navigate(`/receipt/${fetchedInvoiceId}`);
                }
            }
        } catch (err) {
            console.error('Checkout failed:', err);
            console.error('Error response:', err.response?.data);
            const errorMsg = err.response?.data?.message || err.response?.data?.error || err.message || 'Checkout failed';
            toast.error(errorMsg);
        }
    };

    return (
        <div className="h-screen flex flex-col bg-gray-50 -m-4 md:-m-6">
            {/* Top bar */}
            <div className="bg-white border-b px-4 py-3 flex flex-col md:flex-row md:items-center gap-3">
                <div className="flex items-center justify-between w-full md:w-auto">
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={() => navigate('/sales-orders')}>
                            <ArrowLeft size={14} className="mr-1" /> Back
                        </Button>
                        <h1 className="font-bold text-lg flex items-center gap-2 md:hidden">
                            <ShoppingCart size={20} /> POS
                        </h1>
                    </div>
                    {/* Mobile Register Open/Close button */}
                    <div className="flex md:hidden gap-2">
                        {activeSession ? (
                            <Button variant="outline" size="sm" className="border-red-200 text-red-600 hover:bg-red-50 text-xs py-1.5 px-2.5 h-[36px]" onClick={() => setIsCloseRegisterModalOpen(true)}>
                                Close Reg
                            </Button>
                        ) : (
                            <Button variant="primary" size="sm" className="text-xs py-1.5 px-2.5 h-[36px]" onClick={() => setIsSessionModalOpen(true)}>
                                Open Reg
                            </Button>
                        )}
                    </div>
                </div>

                <div className="flex-1 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center w-full">
                    <div className="w-full lg:w-56">
                        <select
                            aria-label="Warehouse"
                            value={sourceWarehouseId}
                            onChange={(e) => { setSourceWarehouseId(e.target.value); setCart([]); }}
                            className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-white text-gray-700 font-medium focus:outline-none focus:ring-2 focus:border-primary-500 focus:ring-primary-200 transition"
                        >
                            <option value="">Warehouse</option>
                            {warehouses.map((w) => (
                                <option key={w._id} value={w._id}>{w.name}</option>
                            ))}
                        </select>
                    </div>

                    {selectedCustomer && (
                        <div className="text-xs text-gray-600 self-start lg:self-center shrink-0">
                            <p>Credit: <span className="font-semibold">{fmt(selectedCustomer.creditStatus?.availableCredit || 0)}</span></p>
                            {selectedCustomer.creditStatus?.onCreditHold && (
                                <Badge variant="danger">On Credit Hold</Badge>
                            )}
                        </div>
                    )}
                </div>

                <div className="hidden md:flex gap-2 shrink-0">
                    {activeSession ? (
                        <Button variant="outline" className="border-red-200 text-red-600 hover:bg-red-50" onClick={() => setIsCloseRegisterModalOpen(true)}>
                            Close Register
                        </Button>
                    ) : (
                        <Button variant="primary" onClick={() => setIsSessionModalOpen(true)}>
                            Open Register
                        </Button>
                    )}
                    <h1 className="font-bold text-lg items-center gap-2 flex ml-4">
                        <ShoppingCart size={20} /> POS
                    </h1>
                </div>
            </div>

            {/* Main 2-column layout */}
            <div className="flex-1 flex overflow-hidden relative">
                {/* Backdrop for mobile cart drawer */}
                {showCartOnMobile && (
                    <div 
                        className="fixed inset-0 bg-black/40 backdrop-blur-[2px] z-40 transition-opacity duration-300 lg:hidden"
                        onClick={() => setShowCartOnMobile(false)}
                    />
                )}

                {/* Left: Product catalog */}
                <div className="flex-1 min-w-0 flex flex-col bg-gray-50 p-4 overflow-hidden">
                    {/* Search */}
                    <div className="flex gap-2 mb-3">
                        <div className="relative flex-1">
                            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            {posMode === 'return' && returnSourceMode === 'invoice' ? (
                                <>
                                    <input
                                        type="text"
                                        placeholder="Search invoice bill # (e.g. INV-1), customer, or phone..."
                                        className="w-full pl-9 pr-8 py-2.5 border rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-300 focus:border-orange-500 outline-none border-orange-200"
                                        value={returnInvoiceSearch}
                                        onChange={(e) => {
                                            setReturnInvoiceSearch(e.target.value);
                                            if (selectedReturnInvoice) setSelectedReturnInvoice(null);
                                        }}
                                    />
                                    {(returnInvoiceSearch || selectedReturnInvoice) && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setReturnInvoiceSearch('');
                                                setSelectedReturnInvoice(null);
                                            }}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-0.5 rounded"
                                            title="Clear search"
                                        >
                                            <X size={15} />
                                        </button>
                                    )}
                                </>
                            ) : (
                                <input
                                    type="text"
                                    placeholder="Search products..."
                                    className="w-full pl-9 pr-3 py-2.5 border rounded-lg text-sm bg-white focus:ring-2 focus:ring-primary-500 outline-none border-gray-200"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            )}
                        </div>
                        {/* Sale / Return Mode Toggle */}
                        <div className="flex border border-gray-200 rounded-lg p-0.5 shrink-0 bg-white">
                            <button
                                type="button"
                                onClick={() => setPosMode('sale')}
                                className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition focus:outline-none focus:ring-2 focus:ring-primary-200 ${
                                    posMode === 'sale'
                                        ? 'bg-primary-600 text-white shadow-sm'
                                        : 'text-gray-600 hover:bg-gray-100'
                                }`}
                            >
                                <ShoppingCart size={14} /> Sale
                            </button>
                            <button
                                type="button"
                                onClick={() => setPosMode('return')}
                                className={`px-3 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition focus:outline-none focus:ring-2 focus:ring-orange-200 ${
                                    posMode === 'return'
                                        ? 'bg-orange-600 text-white shadow-sm'
                                        : 'text-gray-600 hover:bg-gray-100'
                                }`}
                            >
                                <RotateCcw size={14} /> Return
                            </button>
                        </div>
                    </div>

                    {/* Return Source Switcher (Invoice Bill vs Manual) */}
                    {posMode === 'return' && (
                        <div className="flex items-center justify-between gap-2 mb-3">
                            <div className="inline-flex rounded-lg border border-orange-200 bg-orange-50/50 p-0.5">
                                <button
                                    type="button"
                                    onClick={() => setReturnSourceMode('invoice')}
                                    className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition focus:outline-none focus:ring-2 focus:ring-orange-300 ${
                                        returnSourceMode === 'invoice'
                                            ? 'bg-orange-600 text-white shadow-sm'
                                            : 'text-orange-700 hover:bg-orange-100/70'
                                    }`}
                                >
                                    <FileText size={13} /> Invoice Bill
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setReturnSourceMode('manual')}
                                    className={`px-3 py-1 rounded-md text-xs font-semibold flex items-center gap-1.5 transition focus:outline-none focus:ring-2 focus:ring-orange-300 ${
                                        returnSourceMode === 'manual'
                                            ? 'bg-orange-600 text-white shadow-sm'
                                            : 'text-orange-700 hover:bg-orange-100/70'
                                    }`}
                                >
                                    <Package size={13} /> Manual (No Bill)
                                </button>
                            </div>
                            {returnSourceMode === 'invoice' && selectedReturnInvoice && (
                                <button
                                    type="button"
                                    onClick={() => setSelectedReturnInvoice(null)}
                                    className="text-xs font-semibold text-orange-700 hover:text-orange-900 flex items-center gap-1 px-2.5 py-1 rounded-md border border-orange-200 bg-white hover:bg-orange-50 transition focus:outline-none focus:ring-2 focus:ring-orange-300"
                                >
                                    <ArrowLeft size={13} /> Change Bill
                                </button>
                            )}
                        </div>
                    )}

                    {/* Category tabs (hidden in Invoice Bill return view) */}
                    {!(posMode === 'return' && returnSourceMode === 'invoice') && (
                        <div className="flex gap-1 mb-3 overflow-x-auto pb-1 no-scrollbar">
                            <button onClick={() => setActiveCategory('all')}
                                className={`px-3 py-1.5 rounded-lg text-sm whitespace-nowrap ${activeCategory === 'all' ? 'bg-primary-600 text-white' : 'bg-white border hover:bg-gray-100'
                                    }`}>
                                All
                            </button>
                            {hasPackages && (
                                <button onClick={() => setActiveCategory('packages')}
                                    className={`px-3 py-1.5 rounded-lg text-sm font-bold whitespace-nowrap flex items-center gap-1.5 ${activeCategory === 'packages' ? 'bg-[#0F2744] text-amber-300' : 'bg-amber-300 text-[#0F2744] hover:bg-amber-400'
                                        }`}>
                                    <Gift size={14} /> Packages
                                </button>
                            )}
                            {categoryTabs.map((c) => (
                                <button key={c._id} onClick={() => setActiveCategory(c._id)}
                                    className={`px-3 py-1.5 rounded-lg text-sm whitespace-nowrap ${activeCategory === c._id ? 'bg-primary-600 text-white' : 'bg-white border hover:bg-gray-100'
                                        }`}>
                                    {c.name}
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Main Catalog / Invoice Bill Return Area */}
                    {posMode === 'return' && returnSourceMode === 'invoice' ? (
                        <div className="flex-1 overflow-y-auto space-y-3 pr-0.5">
                            {!selectedReturnInvoice ? (
                                <>
                                    <div className="flex items-center justify-between px-0.5">
                                        <p className="text-xs font-semibold text-gray-600">
                                            {returnInvoiceSearch.trim()
                                                ? `Search results for "${returnInvoiceSearch.trim()}"`
                                                : 'Recent Invoice Bills — select a bill to return items'}
                                        </p>
                                        {isFetchingReturnInvoices && (
                                            <span className="text-[11px] text-orange-600 font-medium">Searching...</span>
                                        )}
                                    </div>

                                    {isLoadingReturnInvoices ? (
                                        <div className="text-center py-14 text-sm text-gray-500 bg-white border border-gray-200 rounded-xl">
                                            Loading invoice bills...
                                        </div>
                                    ) : returnInvoices.length === 0 ? (
                                        <div className="text-center py-14 bg-white border border-gray-200 rounded-xl px-4">
                                            <FileText size={32} className="mx-auto mb-2 text-gray-300" />
                                            <p className="text-sm font-medium text-gray-700">No invoice bills found</p>
                                            <p className="text-xs text-gray-400 mt-1">
                                                Try searching by invoice number (e.g. INV-1), customer name, or phone number.
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                                            {returnInvoices.map((inv) => {
                                                const invDate = inv.invoiceDate
                                                    ? new Date(inv.invoiceDate).toLocaleDateString('en-LK', {
                                                          year: 'numeric',
                                                          month: 'short',
                                                          day: 'numeric',
                                                      })
                                                    : '—';
                                                const custName =
                                                    inv.customerSnapshot?.name ||
                                                    inv.customerId?.displayName ||
                                                    'Walk-in Customer';
                                                const custPhone =
                                                    inv.customerSnapshot?.phone ||
                                                    inv.customerId?.primaryContact?.phone ||
                                                    '';
                                                const itemCount = inv.items?.length || 0;
                                                const itemsPreview = (inv.items || [])
                                                    .slice(0, 3)
                                                    .map((it) => `${it.productName} (×${it.quantity})`)
                                                    .join(', ');
                                                const statusColor =
                                                    inv.paymentStatus === 'paid'
                                                        ? 'bg-green-50 text-green-700 border-green-200'
                                                        : inv.paymentStatus === 'overdue'
                                                        ? 'bg-red-50 text-red-700 border-red-200'
                                                        : 'bg-amber-50 text-amber-700 border-amber-200';
                                                return (
                                                    <button
                                                        key={inv._id}
                                                        type="button"
                                                        onClick={() => selectInvoiceForReturn(inv)}
                                                        className="text-left bg-white border border-gray-200 hover:border-orange-400 hover:shadow-md rounded-xl p-3.5 transition space-y-2.5"
                                                    >
                                                        <div className="flex items-start justify-between gap-2">
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-50 border border-orange-200 text-orange-700 font-mono text-xs font-bold shrink-0">
                                                                    <FileText size={12} /> {inv.invoiceNumber}
                                                                </span>
                                                                <span className="text-xs text-gray-500 truncate">{invDate}</span>
                                                            </div>
                                                            <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border shrink-0 ${statusColor}`}>
                                                                {(inv.paymentStatus || 'unpaid').replace('_', ' ')}
                                                            </span>
                                                        </div>

                                                        <div className="flex items-center justify-between gap-2">
                                                            <div className="min-w-0">
                                                                <p className="text-sm font-bold text-gray-900 truncate">{custName}</p>
                                                                {custPhone && (
                                                                    <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                                                                        <Phone size={11} /> {custPhone}
                                                                    </p>
                                                                )}
                                                            </div>
                                                            <p className="text-sm font-extrabold text-gray-900 tabular-nums shrink-0">
                                                                {fmt(inv.grandTotal)}
                                                            </p>
                                                        </div>

                                                        <div className="pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
                                                            <p className="text-xs text-gray-500 truncate">
                                                                <span className="font-semibold text-gray-700">
                                                                    {itemCount} item{itemCount === 1 ? '' : 's'}:
                                                                </span>{' '}
                                                                {itemsPreview || 'No items'}
                                                                {itemCount > 3 ? ` +${itemCount - 3} more` : ''}
                                                            </p>
                                                            <span className="text-xs font-semibold text-orange-600 shrink-0">
                                                                Select →
                                                            </span>
                                                        </div>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    )}
                                </>
                            ) : (
                                <>
                                    {/* Selected Invoice Bill Header */}
                                    <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-4 space-y-2">
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div className="space-y-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-orange-600 text-white font-mono text-xs font-bold">
                                                        <FileText size={13} /> {selectedReturnInvoice.invoiceNumber}
                                                    </span>
                                                    <span className="text-xs text-gray-600">
                                                        {selectedReturnInvoice.invoiceDate
                                                            ? new Date(selectedReturnInvoice.invoiceDate).toLocaleDateString('en-LK', {
                                                                  year: 'numeric',
                                                                  month: 'short',
                                                                  day: 'numeric',
                                                              })
                                                            : '—'}
                                                    </span>
                                                    <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-white border border-orange-200 text-orange-700">
                                                        {(selectedReturnInvoice.paymentStatus || 'unpaid').replace('_', ' ')}
                                                    </span>
                                                </div>
                                                <p className="text-sm font-bold text-gray-900">
                                                    {selectedReturnInvoice.customerSnapshot?.name ||
                                                        selectedReturnInvoice.customerId?.displayName ||
                                                        'Customer'}
                                                    {(selectedReturnInvoice.customerSnapshot?.phone ||
                                                        selectedReturnInvoice.customerId?.primaryContact?.phone) && (
                                                        <span className="ml-2 text-xs font-normal text-gray-600">
                                                            ({selectedReturnInvoice.customerSnapshot?.phone ||
                                                                selectedReturnInvoice.customerId?.primaryContact?.phone})
                                                        </span>
                                                    )}
                                                </p>
                                            </div>
                                            <div className="text-right">
                                                <p className="text-[11px] uppercase tracking-wide text-orange-700 font-semibold">
                                                    Bill Total
                                                </p>
                                                <p className="text-lg font-extrabold text-gray-900 tabular-nums">
                                                    {fmt(selectedReturnInvoice.grandTotal)}
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Invoice Line Items */}
                                    <div className="flex items-center justify-between px-0.5 pt-1">
                                        <p className="text-xs font-bold uppercase tracking-wider text-gray-600">
                                            Bill Items ({selectedReturnInvoice.items?.length || 0}) — select items to return
                                        </p>
                                        {returnItems.length > 0 && (
                                            <span className="text-xs font-semibold text-orange-700">
                                                {totals.returnCount} item{totals.returnCount === 1 ? '' : 's'} selected
                                            </span>
                                        )}
                                    </div>

                                    <div className="space-y-2.5">
                                        {(selectedReturnInvoice.items || []).map((item, idx) => {
                                            const prodId = String(item.productId?._id || item.productId || '');
                                            const existingRet = returnItems.find(
                                                (r) => String(r.productId) === prodId
                                            );
                                            const retQty = existingRet?.qty || 0;
                                            const purchasedQty = Number(item.quantity) || 0;
                                            const netUnit =
                                                purchasedQty > 0 && item.lineTotal != null
                                                    ? +(item.lineTotal / purchasedQty).toFixed(2)
                                                    : +(Number(item.unitPrice) || 0).toFixed(2);
                                            const hasDiscount =
                                                (Number(item.lineDiscount) || 0) > 0 ||
                                                (Number(item.discountPercent) || 0) > 0;
                                            return (
                                                <div
                                                    key={item._id || `${prodId}-${idx}`}
                                                    className={`bg-white rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 transition ${
                                                        retQty > 0
                                                            ? 'border-orange-500 ring-1 ring-orange-400 bg-orange-50/30'
                                                            : 'border-gray-200 hover:border-orange-300'
                                                    }`}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <p className="text-sm font-bold text-gray-900">
                                                                {item.productName || 'Item'}
                                                            </p>
                                                            {item.productCode && (
                                                                <span className="text-[11px] font-mono text-gray-400">
                                                                    {item.productCode}
                                                                </span>
                                                            )}
                                                            {retQty > 0 && (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-600 text-white text-[10px] font-bold">
                                                                    <RotateCcw size={10} /> Returning {retQty} / {purchasedQty}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1 text-xs text-gray-600">
                                                            <span>
                                                                Purchased:{' '}
                                                                <strong className="text-gray-900">
                                                                    {purchasedQty} {item.unitOfMeasure || 'pcs'}
                                                                </strong>
                                                            </span>
                                                            <span>
                                                                Unit Price:{' '}
                                                                <strong className="text-gray-900">{fmt(netUnit)}</strong>
                                                                {hasDiscount && (
                                                                    <span className="text-[11px] text-gray-400 ml-1">
                                                                        (after disc.)
                                                                    </span>
                                                                )}
                                                            </span>
                                                            <span>
                                                                Line Total:{' '}
                                                                <strong className="text-gray-900">
                                                                    {fmt(item.lineTotal ?? purchasedQty * netUnit)}
                                                                </strong>
                                                            </span>
                                                        </div>
                                                    </div>

                                                    <div className="shrink-0">
                                                        {retQty > 0 ? (
                                                            <div className="flex items-center gap-2">
                                                                <div className="flex items-center gap-1 bg-white border border-orange-300 rounded-lg p-0.5">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => updateReturnQty(prodId, -1)}
                                                                        className="w-7 h-7 flex items-center justify-center hover:bg-orange-50 text-gray-700 rounded"
                                                                    >
                                                                        <Minus size={13} />
                                                                    </button>
                                                                    <span className="w-8 text-center text-xs font-bold text-orange-700">
                                                                        {retQty}
                                                                    </span>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => updateReturnQty(prodId, 1)}
                                                                        disabled={retQty >= purchasedQty}
                                                                        className="w-7 h-7 flex items-center justify-center hover:bg-orange-50 text-gray-700 rounded disabled:opacity-40 disabled:cursor-not-allowed"
                                                                    >
                                                                        <Plus size={13} />
                                                                    </button>
                                                                </div>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => removeFromReturnCart(prodId)}
                                                                    className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                                                                    title="Remove from return"
                                                                >
                                                                    <Trash2 size={15} />
                                                                </button>
                                                            </div>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                onClick={() => addInvoiceItemToReturn(item, selectedReturnInvoice)}
                                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-50 hover:bg-orange-600 text-orange-700 hover:text-white border border-orange-300 hover:border-orange-600 text-xs font-semibold transition"
                                                            >
                                                                <RotateCcw size={13} /> Return Item
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </>
                            )}
                        </div>
                    ) : (
                        /* Product Catalog */
                        <div className="flex-1 overflow-y-auto p-0.5">
                        {filteredProducts.length === 0 ? (
                            <div className="text-center py-16 text-gray-500">
                                <Package size={32} className="mx-auto mb-2 text-gray-300" />
                                <p>No products found</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3.5 items-stretch">
                                {filteredProducts.map((p) => {
                                    const pkg = isPackage(p);
                                    const available = sellableQty(stockParts(p), freeStock);
                                    const saving = pkg ? separatePrice(p) - p.basePrice : 0;
                                    const inCart = cart.find((i) => i.productId === p._id)?.qty || 0;
                                    const inReturn = returnItems.find((i) => String(i.productId) === String(p._id))?.qty || 0;
                                    const outOfStock = posMode === 'sale' && available <= 0;

                                    return (
                                        <div
                                            key={p._id}
                                            className={`h-full min-w-0 overflow-hidden bg-white border rounded-xl flex flex-col transition-all ${outOfStock
                                                ? 'opacity-50 cursor-not-allowed border-gray-200'
                                                : posMode === 'return'
                                                ? 'hover:shadow-md active:scale-[0.98] hover:border-orange-300 focus-within:ring-2 focus-within:ring-orange-200'
                                                : 'hover:shadow-md active:scale-[0.98] hover:border-primary-300 focus-within:ring-2 focus-within:ring-primary-200'
                                                } ${inReturn > 0 ? 'border-orange-500 bg-orange-50/40 ring-1 ring-inset ring-orange-500' : inCart > 0 ? 'border-primary-500 bg-primary-50/40 ring-1 ring-inset ring-primary-500' : pkg ? 'border-[#0F2744] shadow-md' : 'border-gray-200'}`}>
                                        <button
                                            type="button"
                                            onClick={() => (posMode === 'return' ? addToReturnCart(p) : addToCart(p))}
                                            disabled={outOfStock}
                                            className="flex-1 w-full min-w-0 text-left p-3.5 flex flex-col justify-between min-h-[108px] focus:outline-none disabled:cursor-not-allowed">
                                            <div className={`flex items-start justify-between gap-2 ${pkg ? '-mx-3.5 -mt-3.5 px-3.5 py-3 bg-[#0F2744]' : 'w-full'}`}>
                                                {pkg ? (
                                                    <div className="min-w-0 flex-1">
                                                        <span className="inline-flex items-center gap-1 rounded bg-amber-300 text-[#0F2744] text-[10px] font-extrabold uppercase tracking-wide px-1.5 py-0.5">
                                                            <Gift size={11} /> Package
                                                        </span>
                                                        <p className="mt-1.5 text-lg font-extrabold text-white line-clamp-2 leading-tight" title={p.name}>{p.name}</p>
                                                    </div>
                                                ) : (
                                                <div className="min-w-0 flex-1">
                                                    <p className="text-sm font-bold text-gray-900 line-clamp-2 leading-snug">{p.name}</p>
                                                    <p className="text-[11px] text-gray-400 font-mono mt-0.5">{p.productCode}</p>
                                                </div>
                                                )}
                                                {(inCart > 0 || inReturn > 0) && (
                                                    <div className="flex flex-col items-end gap-1 shrink-0">
                                                        {inCart > 0 && (
                                                            <span className="bg-primary-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm leading-none">
                                                                {inCart}
                                                            </span>
                                                        )}
                                                        {inReturn > 0 && (
                                                            <span className="inline-flex items-center gap-0.5 bg-orange-600 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm leading-none whitespace-nowrap">
                                                                <RotateCcw size={9} /> {inReturn}
                                                            </span>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                            {pkg && (
                                                <div className="mt-2.5 flex-1 text-xs text-gray-600 leading-relaxed">
                                                    {packageParts(p).slice(0, 5).map((part, idx) => (
                                                        <p key={idx} className="truncate"><strong>{part.quantity} ×</strong> {part.name}</p>
                                                    ))}
                                                    {p.comboItems.length > 5 && <p>+ {p.comboItems.length - 5} more</p>}
                                                    {saving > 0 && <p className="mt-1 font-bold text-green-700">Save {fmt(saving)}</p>}
                                                </div>
                                            )}
                                            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 mt-3 pt-2.5 border-t border-gray-100 w-full min-w-0">
                                                <p className={`text-sm font-extrabold tabular-nums whitespace-nowrap ${posMode === 'return' ? 'text-orange-600' : 'text-primary-600'}`}>
                                                    {fmt(p.basePrice)}
                                                </p>
                                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap max-w-full ${
                                                    posMode === 'return'
                                                        ? 'bg-orange-50 text-orange-600'
                                                        : outOfStock
                                                        ? 'bg-red-50 text-red-600'
                                                        : available <= 5
                                                        ? 'bg-amber-50 text-amber-700'
                                                        : 'bg-green-50 text-green-700'
                                                }`}>
                                                    {posMode === 'return' ? '+ Return' : outOfStock ? 'Out of stock' : `${available} left`}
                                                </span>
                                            </div>
                                        </button>
                                        {posMode === 'sale' && (
                                            <QuantityOfferChips
                                                className="px-3.5 pb-3"
                                                tiers={p.tierPricing}
                                                unit={p.unitOfMeasure}
                                                available={available - inCart}
                                                onSelect={(qty) => addToCart(p, qty)}
                                            />
                                        )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                    )}
                </div>

                {/* Right: Cart (Fixed width on desktop, sliding drawer on mobile/tablet when active) */}
                <div className={`
                    fixed inset-y-0 right-0 z-50 w-full sm:w-[420px] shadow-2xl flex flex-col bg-white border-l h-full transition-transform duration-300 ease-in-out
                    lg:static lg:w-[400px] xl:w-[430px] lg:translate-x-0 lg:shadow-none lg:flex
                    ${showCartOnMobile ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'}
                `}>
                    <div className="p-4 border-b flex items-center justify-between bg-white sticky top-0 z-10">
                        <div className="flex items-center gap-2">
                            <button onClick={() => setShowCartOnMobile(false)} className="p-2 -ml-2 text-gray-400 lg:hidden" aria-label="Close cart">
                                <ArrowLeft size={20} />
                            </button>
                            <h2 className="font-bold flex items-center gap-2">
                                <ShoppingCart size={18} /> Cart
                                {totals.itemCount > 0 && <Badge>{totals.itemCount}</Badge>}
                            </h2>
                        </div>
                        {(cart.length > 0 || returnItems.length > 0) && (
                            <button onClick={clearCart} className="text-xs text-red-600 font-semibold hover:underline">Clear all</button>
                        )}
                    </div>

                    <div className="flex-1 overflow-y-auto p-3 space-y-2">
                        {cart.length === 0 && returnItems.length === 0 ? (
                            <div className="text-center text-gray-500 py-12 px-4">
                                <ShoppingCart size={32} className="mx-auto mb-2 text-gray-300" />
                                <p className="text-sm font-medium">
                                    {posMode === 'return' ? 'No return items selected' : 'Cart is empty'}
                                </p>
                                <p className="text-xs text-gray-400 mt-1">
                                    {posMode === 'return'
                                        ? 'Search and select an invoice bill on the left to choose items to return.'
                                        : 'Switch to Return mode above to process returns or exchanges'}
                                </p>
                                <button onClick={() => setShowCartOnMobile(false)} className="mt-4 text-primary-600 text-sm font-bold lg:hidden">Browse Products</button>
                            </div>
                        ) : (
                            <>
                                {cart.map((item) => {
                                    const itemLimit = lineLimit(item, cart);
                                    const lineGross = item.qty * item.price;
                                    const dType = item.discountType || 'fixed';
                                    const lineDisc = dType === 'fixed'
                                        ? (+item.discountAmount || 0)
                                        : lineGross * ((+item.discountPercent || 0) / 100);
                                    const lineNet = Math.max(0, lineGross - lineDisc);
                                    return (
                                        <div key={item.productId} className="border border-gray-200 rounded-xl p-3.5 bg-white shadow-xs space-y-2.5">
                                            {/* Row 1: Name + Total + Remove */}
                                            <div className="flex items-start justify-between gap-3">
                                                <div className="flex-1 min-w-0">
                                                    {item.contents && (
                                                        <span className="inline-flex items-center gap-1 rounded bg-amber-300 text-[#0F2744] text-[10px] font-extrabold uppercase px-1.5 py-0.5 mb-1">
                                                            <Gift size={10} /> Package
                                                        </span>
                                                    )}
                                                    <p className={`font-bold break-words leading-snug ${item.contents ? 'text-base text-[#0F2744]' : 'text-sm text-gray-900'}`}>{item.name}</p>
                                                    {item.contents ? (
                                                        <p className="text-[11px] text-gray-500 mt-0.5">
                                                            {item.contents.map((part) => `${part.quantity} × ${part.name}`).join(', ')}
                                                        </p>
                                                    ) : (
                                                        <p className="text-[11px] text-gray-400 font-mono mt-0.5">{item.code}</p>
                                                    )}
                                                </div>
                                                <div className="flex items-start gap-2 shrink-0">
                                                    <p className="text-sm font-black text-gray-900 tabular-nums whitespace-nowrap pt-0.5">
                                                        {fmt(lineNet)}
                                                    </p>
                                                    <button
                                                        onClick={() => removeFromCart(item.productId)}
                                                        className="p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                                        title="Remove item"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            </div>

                                            {/* Row 2: Qty Stepper + Discount Toggle & Input */}
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex items-center gap-1 bg-gray-50 border border-gray-200 rounded-lg p-0.5">
                                                    <button onClick={() => updateQty(item.productId, -1)}
                                                        className="w-7 h-7 flex items-center justify-center hover:bg-white text-gray-600 rounded-md transition-colors">
                                                        <Minus size={14} />
                                                    </button>
                                                    <input type="number" value={item.qty} min="1" max={itemLimit}
                                                        onChange={(e) => setQty(item.productId, e.target.value)}
                                                        className="w-10 text-center text-sm font-bold tabular-nums bg-transparent border-0 focus:ring-0 p-0" />
                                                    <button onClick={() => updateQty(item.productId, 1)}
                                                        className="w-7 h-7 flex items-center justify-center hover:bg-white text-gray-600 rounded-md transition-colors">
                                                        <Plus size={14} />
                                                    </button>
                                                </div>
                                                <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-200 rounded-lg p-0.5">
                                                    <div className="flex bg-white rounded-md p-0.5 border border-gray-200 text-[10px] font-bold">
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleItemDiscountType(item.productId, 'percent')}
                                                            className={`px-2 py-0.5 rounded transition ${
                                                                dType === 'percent'
                                                                    ? 'bg-primary-600 text-white shadow-xs'
                                                                    : 'text-gray-500 hover:text-gray-800'
                                                            }`}
                                                            title="Percentage discount"
                                                        >
                                                            %
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleItemDiscountType(item.productId, 'fixed')}
                                                            className={`px-2 py-0.5 rounded transition ${
                                                                dType === 'fixed'
                                                                    ? 'bg-primary-600 text-white shadow-xs'
                                                                    : 'text-gray-500 hover:text-gray-800'
                                                            }`}
                                                            title="Fixed price discount (Rs)"
                                                        >
                                                            Rs
                                                        </button>
                                                    </div>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        max={dType === 'percent' ? 100 : undefined}
                                                        step={dType === 'percent' ? '0.5' : '1'}
                                                        value={item.discountValue === 0 ? '' : item.discountValue}
                                                        placeholder="0"
                                                        onChange={(e) => updateItemDiscount(item.productId, e.target.value)}
                                                        className="w-20 text-right text-xs font-bold tabular-nums bg-transparent border-0 focus:outline-none focus:ring-0 p-0 pr-2"
                                                    />
                                                </div>
                                            </div>

                                            <QuantityOfferChips
                                                tiers={item.tierPricing}
                                                unit={item.unitOfMeasure}
                                                available={itemLimit}
                                                activeQty={item.qty}
                                                onSelect={(qty) => setQty(item.productId, qty)}
                                            />

                                            {/* Row 3: Unit Price + Discount + Stock */}
                                            <div className="flex justify-between items-center pt-1 border-t border-gray-100 text-[11px] text-gray-500 font-medium">
                                                <span className="tabular-nums">
                                                    {fmt(item.price)} {item.unitOfMeasure ? `/ ${item.unitOfMeasure}` : ''}
                                                    {lineDisc > 0 && (
                                                        <span className="ml-1.5 text-red-600 font-semibold">
                                                            {dType === 'fixed'
                                                                ? `(-Rs ${(+item.discountAmount || 0).toFixed(2)})`
                                                                : `(-${item.discountPercent}%)`}
                                                        </span>
                                                    )}
                                                </span>
                                                <span className="bg-green-50 text-green-700 font-semibold px-2 py-0.5 rounded-full whitespace-nowrap">
                                                    {itemLimit} in stock
                                                </span>
                                            </div>
                                        </div>
                                    );
                                })}

                                {returnItems.length > 0 && (
                                    <div className="pt-2 border-t border-orange-200 space-y-2">
                                        <div className="flex items-center justify-between px-1">
                                            <span className="text-[11px] font-bold uppercase tracking-wider text-orange-700 flex items-center gap-1">
                                                <RotateCcw size={12} /> Return Items ({totals.returnCount})
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setReturnItems([]);
                                                    setSelectedReturnInvoice(null);
                                                }}
                                                className="text-[11px] text-orange-600 hover:underline font-semibold"
                                            >
                                                Clear returns
                                            </button>
                                        </div>
                                        {selectedReturnInvoice && (
                                            <div className="px-2.5 py-1.5 rounded-lg bg-orange-100/70 border border-orange-200 flex items-center justify-between text-[11px]">
                                                <span className="font-semibold text-orange-900 flex items-center gap-1">
                                                    <FileText size={11} /> Bill: {selectedReturnInvoice.invoiceNumber}
                                                </span>
                                                <span className="text-orange-700 truncate ml-2">
                                                    {selectedReturnInvoice.customerSnapshot?.name || ''}
                                                </span>
                                            </div>
                                        )}
                                        {returnItems.map((ret) => (
                                            <div key={ret.productId} className="border border-orange-200 rounded-xl p-2.5 bg-orange-50/60">
                                                <div className="flex items-start justify-between mb-1.5">
                                                    <div className="min-w-0 pr-2">
                                                        <p className="text-xs font-bold text-gray-900 truncate">{ret.name}</p>
                                                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                                            <span className="text-[10px] text-gray-500 font-mono">{ret.code}</span>
                                                            {ret.invoiceNumber && (
                                                                <span className="text-[10px] font-semibold text-orange-700 bg-white border border-orange-200 rounded px-1">
                                                                    {ret.invoiceNumber}
                                                                </span>
                                                            )}
                                                            {ret.maxQty != null && (
                                                                <span className="text-[10px] text-gray-500">
                                                                    ({ret.qty}/{ret.maxQty})
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => removeFromReturnCart(ret.productId)}
                                                        className="p-1 text-gray-400 hover:text-red-600 rounded"
                                                    >
                                                        <Trash2 size={13} />
                                                    </button>
                                                </div>
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-1 bg-white border border-orange-200 rounded-lg p-0.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => updateReturnQty(ret.productId, -1)}
                                                            className="w-7 h-7 flex items-center justify-center hover:bg-orange-50 text-gray-600 rounded"
                                                        >
                                                            <Minus size={12} />
                                                        </button>
                                                        <span className="w-7 text-center text-xs font-bold">{ret.qty}</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => updateReturnQty(ret.productId, 1)}
                                                            disabled={ret.maxQty != null && ret.qty >= ret.maxQty}
                                                            className="w-7 h-7 flex items-center justify-center hover:bg-orange-50 text-gray-600 rounded disabled:opacity-40 disabled:cursor-not-allowed"
                                                        >
                                                            <Plus size={12} />
                                                        </button>
                                                    </div>
                                                    <select
                                                        value={ret.condition}
                                                        onChange={(e) => updateReturnField(ret.productId, 'condition', e.target.value)}
                                                        className="text-[11px] border border-orange-200 rounded-lg px-1.5 py-1 bg-white font-medium"
                                                    >
                                                        <option value="resellable">Restock</option>
                                                        <option value="damaged">Damaged</option>
                                                    </select>
                                                    <span className="text-xs font-extrabold text-orange-700">
                                                        -{fmt(ret.qty * ret.unitPrice)}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </>
                        )}
                    </div>

                    {/* Summary */}
                    <div className="border-t p-4 space-y-3 bg-gray-50 sticky bottom-0">
                        <div className="space-y-2">
                            <div className="flex justify-between text-xs text-gray-500 font-medium">
                                <span>Subtotal</span><span>{fmt(totals.subtotal)}</span>
                            </div>

                            <div className="flex items-center gap-2">
                                <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-lg px-2 py-1 shadow-xs">
                                    <span className="text-[10px] text-gray-500 font-semibold uppercase">Discount</span>
                                    <div className="flex bg-gray-100 rounded-md p-0.5 text-[10px] font-bold">
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setOrderDiscountType('percent');
                                                setOrderDiscountValue('');
                                            }}
                                            className={`px-2 py-0.5 rounded transition ${
                                                orderDiscountType === 'percent'
                                                    ? 'bg-primary-600 text-white shadow-xs'
                                                    : 'text-gray-500 hover:text-gray-800'
                                            }`}
                                        >
                                            %
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setOrderDiscountType('fixed');
                                                setOrderDiscountValue('');
                                            }}
                                            className={`px-2 py-0.5 rounded transition ${
                                                orderDiscountType === 'fixed'
                                                    ? 'bg-primary-600 text-white shadow-xs'
                                                    : 'text-gray-500 hover:text-gray-800'
                                            }`}
                                        >
                                            Rs
                                        </button>
                                    </div>
                                </div>
                                <div className="flex-1 flex justify-between items-center bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 shadow-xs focus-within:ring-2 focus-within:ring-primary-200 focus-within:border-primary-400">
                                    <span className="text-[10px] text-gray-500 font-semibold">
                                        {orderDiscountType === 'percent' ? '%' : 'LKR'}
                                    </span>
                                    <input
                                        type="number"
                                        min="0"
                                        max={orderDiscountType === 'percent' ? 100 : undefined}
                                        step="0.01"
                                        placeholder="0"
                                        value={orderDiscountValue}
                                        onChange={(e) => {
                                            const v = e.target.value;
                                            if (v === '') { setOrderDiscountValue(''); return; }
                                            const n = Math.max(0, parseFloat(v) || 0);
                                            if (orderDiscountType === 'percent' && n > 100) {
                                                toast.error('Percentage discount max is 100%. Switch to Rs for a fixed amount.', { id: 'order-disc-cap' });
                                                setOrderDiscountValue('100');
                                                return;
                                            }
                                            setOrderDiscountValue(v);
                                        }}
                                        className="w-24 text-right font-bold focus:outline-none text-xs bg-transparent border-0 p-0 focus:ring-0"
                                    />
                                </div>
                            </div>
                            {totals.orderDiscount > 0 && (
                                <div className="flex justify-between text-xs font-bold text-red-600">
                                    <span>Total Discount</span><span>-{fmt(totals.orderDiscount)}</span>
                                </div>
                            )}

                            <div className="grid grid-cols-12 gap-2">
                                <div className="col-span-7 flex items-center bg-white border border-gray-200 rounded-lg px-2 py-1 shadow-xs">
                                    <input
                                        type="text"
                                        placeholder="Other / Transport"
                                        value={otherChargeLabel}
                                        onChange={(e) => setOtherChargeLabel(e.target.value)}
                                        className="w-full text-[11px] font-semibold text-gray-700 focus:outline-none bg-transparent border-0 p-0 focus:ring-0"
                                    />
                                </div>
                                <div className="col-span-5 flex justify-between items-center bg-white border border-gray-200 rounded-lg px-2 py-1 shadow-xs">
                                    <span className="text-[10px] text-gray-500 font-semibold uppercase">Rs</span>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        placeholder="0"
                                        value={otherChargeAmount}
                                        onChange={(e) => setOtherChargeAmount(e.target.value)}
                                        className="w-16 text-right font-bold focus:outline-none text-xs bg-transparent border-0 p-0 focus:ring-0"
                                    />
                                </div>
                            </div>
                            {totals.otherCharges > 0 && (
                                <div className="flex justify-between text-xs font-semibold text-gray-700">
                                    <span>{otherChargeLabel.trim() || 'Other / Transport'}</span>
                                    <span>+{fmt(totals.otherCharges)}</span>
                                </div>
                            )}

                        </div>

                        {totals.returnTotal > 0 && (
                            <div className="flex justify-between text-xs font-bold text-orange-700 pt-1">
                                <span>Return Credit ({totals.returnCount} items)</span>
                                <span>-{fmt(totals.returnTotal)}</span>
                            </div>
                        )}

                        <div className="flex justify-between pt-3 border-t border-gray-200">
                            <span className="font-bold text-gray-900">
                                {totals.netRefund > 0 ? 'Refund Due' : totals.returnTotal > 0 ? 'Net Payable' : 'Total'}
                            </span>
                            <span className={`text-xl font-black leading-none ${totals.netRefund > 0 ? 'text-orange-600' : 'text-primary-600'}`}>
                                {fmt(totals.netRefund > 0 ? totals.netRefund : totals.netPayable)}
                            </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1">
                            <Button variant="outline" onClick={() => handleCheckout(true)}
                                disabled={cart.length === 0} loading={createOrder.isPending}>
                                <Save size={14} className="mr-1" /> Draft
                            </Button>
                            <Button
                                variant="primary"
                                onClick={() => handleCheckout(false)}
                                disabled={cart.length === 0 && returnItems.length === 0}
                                loading={createOrder.isPending || isProcessingReturn}
                            >
                                {cart.length === 0 && returnItems.length > 0 ? (
                                    <><RotateCcw size={14} className="mr-1" /> Process Return</>
                                ) : returnItems.length > 0 ? (
                                    <><CreditCard size={14} className="mr-1" /> Exchange & Pay</>
                                ) : (
                                    <><CreditCard size={14} className="mr-1" /> Checkout</>
                                )}
                            </Button>
                        </div>
                    </div>
                </div>

                {/* Mobile Cart Toggle Button */}
                {!showCartOnMobile && (
                    <button
                        onClick={() => setShowCartOnMobile(true)}
                        className="lg:hidden fixed bottom-6 right-6 w-14 h-14 bg-primary-600 text-white rounded-full shadow-2xl flex items-center justify-center z-40 active:scale-95 hover:scale-105 active:scale-90 transition-all duration-200"
                    >
                        <div className="relative">
                            <ShoppingCart size={24} />
                            {totals.itemCount > 0 && (
                                <span className="absolute -top-3 -right-3 bg-red-500 text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center border-2 border-white animate-pulse">
                                    {totals.itemCount}
                                </span>
                            )}
                        </div>
                    </button>
                )}
            </div>

            <PosSessionModal isOpen={isSessionModalOpen} onClose={() => setIsSessionModalOpen(false)} />
            <CloseRegisterModal isOpen={isCloseRegisterModalOpen} onClose={() => setIsCloseRegisterModalOpen(false)} session={activeSession} />

            <Modal
                isOpen={isCalculatorModalOpen}
                onClose={() => setIsCalculatorModalOpen(false)}
                title="POS Payment & Checkout"
                size="lg"
            >
                <div className="p-6 space-y-5">
                    {/* Grand Total Display */}
                    <div className={`rounded-xl p-4 border flex justify-between items-center ${
                        totals.netRefund > 0
                            ? 'bg-gradient-to-r from-orange-50 to-amber-50 border-orange-200'
                            : 'bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-100'
                    }`}>
                        <div>
                            <p className={`text-xs font-semibold uppercase tracking-wider ${totals.netRefund > 0 ? 'text-orange-700' : 'text-blue-600'}`}>
                                {totals.netRefund > 0 ? 'Net Refund to Customer' : totals.creditApplied > 0 ? 'Net Payable (After Return Credit)' : 'Total Payable'}
                            </p>
                            <p className="text-2xl font-bold text-indigo-950 mt-0.5">
                                {fmt(totals.netRefund > 0 ? totals.netRefund : totals.netPayable)}
                            </p>
                            {totals.creditApplied > 0 && (
                                <p className="text-[11px] text-orange-700 font-medium mt-0.5">
                                    Purchase: {fmt(totals.grandTotal)} − Return Credit: {fmt(totals.creditApplied)}
                                </p>
                            )}
                        </div>
                        <div className={`${totals.netRefund > 0 ? 'bg-orange-600' : 'bg-indigo-600'} text-white rounded-xl p-2.5 shadow-sm`}>
                            {totals.netRefund > 0 ? <RotateCcw size={24} /> : <CreditCard size={24} />}
                        </div>
                    </div>

                    {/* Customer Details (Required) */}
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 space-y-3">
                        <div className="flex items-center justify-between">
                            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider">
                                Customer Details <span className="text-red-500">*</span>
                            </label>
                            {selectedCustomer && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        setReturnToCheckoutAfterCustomerEdit(true);
                                        setIsCalculatorModalOpen(false);
                                        setIsCustomerModalOpen(true);
                                    }}
                                    title="Edit Customer"
                                    className="h-7 px-2 text-xs"
                                >
                                    <UserPlus size={14} className="text-blue-600 mr-1" />
                                    Edit
                                </Button>
                            )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {/* 1. Phone No (First — auto-fills Customer Name on match) */}
                            <div className="relative">
                                <label className="block text-[11px] font-medium text-gray-600 mb-1">
                                    Phone No <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="tel"
                                    required
                                    autoFocus
                                    placeholder="Enter Phone No..."
                                    className="w-full px-3 pr-8 py-2 border rounded-lg text-sm bg-white focus:ring-2 focus:ring-primary-500 outline-none border-gray-300"
                                    value={customerPhone}
                                    onChange={(e) => {
                                        const val = toPhoneInput(e.target.value);
                                        setCustomerPhone(val);
                                        setCheckoutSmsPhone(val);
                                        setPhoneSearch(val);

                                        const norm = normalizePhone(val);
                                        if (!val) {
                                            setCustomerId('');
                                            setCustomerSearch('');
                                            return;
                                        }

                                        // Check for exact match on phone or mobile to auto-fill Customer Name immediately
                                        const exactMatch = customers.find((c) => {
                                            const cPhone = normalizePhone(c.primaryContact?.phone);
                                            const cMobile = normalizePhone(c.primaryContact?.mobile);
                                            return norm && (cPhone === norm || cMobile === norm);
                                        });

                                        if (exactMatch) {
                                            setCustomerId(exactMatch._id);
                                            setCustomerSearch('');
                                            setPhoneSearch('');
                                            setCheckoutSmsPhone(exactMatch.primaryContact?.phone || exactMatch.primaryContact?.mobile || val);
                                        } else {
                                            // No exact match yet — clear previous selection so user can pick or type a new customer
                                            if (customerId) {
                                                setCustomerId('');
                                                setCustomerSearch('');
                                            }
                                        }
                                    }}
                                />
                                {(customerPhone || customerId) && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setCustomerId('');
                                            setCustomerSearch('');
                                            setCustomerPhone('');
                                            setPhoneSearch('');
                                            setCheckoutSmsPhone('');
                                        }}
                                        className="absolute right-2 top-[30px] text-gray-400 hover:text-gray-600 p-0.5"
                                        title="Clear customer"
                                    >
                                        <X size={14} />
                                    </button>
                                )}
                                {phoneSearch && !customerId && phoneSuggestions.length > 0 && (
                                    <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-white border rounded-xl shadow-2xl overflow-hidden">
                                        {phoneSuggestions.map(c => (
                                            <button
                                                type="button"
                                                key={c._id}
                                                className="w-full text-left px-3 py-2 text-xs hover:bg-primary-50 border-b last:border-0 flex flex-col"
                                                onClick={() => {
                                                    const ph = c.primaryContact?.phone || c.primaryContact?.mobile || '';
                                                    setCustomerId(c._id);
                                                    setCustomerSearch('');
                                                    setPhoneSearch('');
                                                    setCustomerPhone(ph);
                                                    setCheckoutSmsPhone(ph);
                                                }}
                                            >
                                                <span className="font-bold text-gray-800">{c.displayName}</span>
                                                <span className="text-[10px] text-gray-500">{c.primaryContact?.phone || c.primaryContact?.mobile}</span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* 2. Customer Name (Auto-filled from Phone No or searchable manually) */}
                            <div className="relative">
                                <label className="block text-[11px] font-medium text-gray-600 mb-1">
                                    Customer Name <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    placeholder="Customer Name..."
                                    className="w-full px-3 pr-8 py-2 border rounded-lg text-sm bg-white focus:ring-2 focus:ring-primary-500 outline-none border-gray-300"
                                    value={customerId ? (selectedCustomer?.displayName || '') : customerSearch}
                                    onChange={(e) => {
                                        setCustomerSearch(e.target.value);
                                        setCustomerId('');
                                    }}
                                />
                                {customerSearch && !customerId && customerSuggestions.length > 0 && (
                                    <div className="absolute top-full left-0 right-0 z-50 mt-1 bg-white border rounded-xl shadow-2xl overflow-hidden">
                                        {customerSuggestions.map(c => (
                                            <button
                                                type="button"
                                                key={c._id}
                                                className="w-full text-left px-3 py-2 text-xs hover:bg-primary-50 border-b last:border-0 flex flex-col"
                                                onClick={() => {
                                                    const ph = c.primaryContact?.phone || c.primaryContact?.mobile || '';
                                                    setCustomerId(c._id);
                                                    setCustomerSearch('');
                                                    setPhoneSearch('');
                                                    setCustomerPhone(ph);
                                                    setCheckoutSmsPhone(ph);
                                                }}
                                            >
                                                <span className="font-bold text-gray-800">{c.displayName}</span>
                                                <span className="text-[10px] text-gray-500">{c.primaryContact?.phone || c.primaryContact?.mobile || 'No phone'}</span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* New Customer Status & Quick Save Button */}
                        {!customerId && (customerPhone.trim() || customerSearch.trim()) && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-200">
                                <p className="text-[11px] text-amber-700 font-medium">
                                    New customer — click Save or it will auto-save on checkout
                                </p>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="primary"
                                    onClick={handleSaveNewCustomerInline}
                                    loading={isSavingInlineCustomer}
                                    className="h-7 px-3 text-xs"
                                >
                                    <UserPlus size={13} className="mr-1" /> Save Customer
                                </Button>
                            </div>
                        )}
                        {customerId && selectedCustomer && (
                            <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium pt-1">
                                <CheckCircle size={13} />
                                <span>Saved customer selected: <strong>{selectedCustomer.displayName}</strong></span>
                            </div>
                        )}
                    </div>

                    {/* Outstanding Debt Settlement Section */}
                    {customerId && (
                        <div>
                            {isLoadingDebts ? (
                                <div className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 text-center text-xs text-gray-500">
                                    Checking outstanding debt...
                                </div>
                            ) : debtsError ? (
                                <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 text-center">
                                    <span className="text-xs font-semibold text-red-700">Error loading debt data</span>
                                </div>
                            ) : outstandingDebts?.summary?.totalOutstanding > 0 ? (
                                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <AlertCircle size={16} className="text-amber-600" />
                                            <span className="text-xs font-semibold text-amber-800">Previous Outstanding Debt</span>
                                        </div>
                                        <span className="text-sm font-bold text-amber-900">{fmt(outstandingDebts.summary.totalOutstanding)}</span>
                                    </div>
                                    <div className="text-[11px] text-amber-700">
                                        {outstandingDebts.summary.unpaidInvoiceCount} unpaid invoice(s) • Available Credit: {fmt(outstandingDebts.summary.availableCredit)}
                                    </div>

                                    {/* Debt Settlement Options */}
                                    <div className="pt-2 border-t border-amber-200">
                                        <label className="block text-xs font-semibold text-gray-700 mb-2">Settle Previous Debt (Optional)</label>
                                        <div className="grid grid-cols-3 gap-2">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSettleDebtOption('none');
                                                    setCheckoutDebtAmount('');
                                                }}
                                                className={`py-2 px-2 rounded-lg border text-xs font-semibold transition ${
                                                    settleDebtOption === 'none'
                                                        ? 'border-gray-400 bg-gray-100 text-gray-800'
                                                        : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                                                }`}
                                            >
                                                Skip
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSettleDebtOption('full');
                                                    setCheckoutDebtAmount(outstandingDebts.summary.totalOutstanding.toString());
                                                }}
                                                className={`py-2 px-2 rounded-lg border text-xs font-semibold transition ${
                                                    settleDebtOption === 'full'
                                                        ? 'border-green-500 bg-green-50 text-green-700'
                                                        : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                                                }`}
                                            >
                                                Pay Full
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSettleDebtOption('partial');
                                                    setCheckoutDebtAmount('');
                                                }}
                                                className={`py-2 px-2 rounded-lg border text-xs font-semibold transition ${
                                                    settleDebtOption === 'partial'
                                                        ? 'border-blue-500 bg-blue-50 text-blue-700'
                                                        : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                                                }`}
                                            >
                                                Partial
                                            </button>
                                        </div>

                                        {settleDebtOption === 'partial' && (
                                            <div className="mt-2">
                                                <input
                                                    type="number"
                                                    className="w-full px-3 py-2 border rounded-lg text-sm"
                                                    placeholder="Enter partial amount..."
                                                    value={checkoutDebtAmount}
                                                    onChange={(e) => setCheckoutDebtAmount(e.target.value)}
                                                    max={outstandingDebts.summary.totalOutstanding}
                                                />
                                                <p className="text-[10px] text-gray-500 mt-1">Max: {fmt(outstandingDebts.summary.totalOutstanding)}</p>
                                            </div>
                                        )}

                                        {settleDebtOption !== 'none' && (
                                            <div className="mt-2 text-[11px] text-gray-600">
                                                <strong>Note:</strong> Previous debt payment will be processed as a separate transaction before the new sale.
                                            </div>
                                        )}
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setIsOutstandingDebtsModalOpen(true)}
                                        className="text-amber-800 font-semibold hover:underline text-xs"
                                    >
                                        View Outstanding Debts Details
                                    </button>
                                </div>
                            ) : outstandingDebts?.summary?.totalOutstanding === 0 ? (
                                <div className="bg-green-50 border border-green-200 rounded-xl p-3.5 text-center">
                                    <span className="text-xs font-semibold text-green-700">No outstanding debt</span>
                                </div>
                            ) : null}
                        </div>
                    )}

                    {/* Payment Method Selector */}
                    <div>
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">
                            Select Payment Method
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                            {[
                                { id: 'cash', label: 'Cash', icon: Banknote },
                                { id: 'card', label: 'Card', icon: CreditCard },
                                { id: 'bank_transfer', label: 'Bank', icon: Landmark },
                                { id: 'cheque', label: 'Cheque', icon: FileText },
                                { id: 'credit_payment', label: 'Credit', icon: Wallet },
                            ].map((m) => {
                                const Icon = m.icon;
                                const active = posPaymentMethod === m.id;
                                return (
                                    <button
                                        key={m.id}
                                        type="button"
                                        onClick={() => setPosPaymentMethod(m.id)}
                                        className={`flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-xl border text-xs font-semibold transition ${
                                            active
                                                ? 'border-indigo-600 bg-indigo-50 text-indigo-700 shadow-sm ring-1 ring-indigo-500/20'
                                                : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50 hover:border-gray-300'
                                        }`}
                                    >
                                        <Icon size={18} className="shrink-0" />
                                        <span className="whitespace-nowrap">{m.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* METHOD 1: CASH */}
                    {posPaymentMethod === 'cash' && (
                        <div className="space-y-4 pt-1">
                            {/* Cash Received Input */}
                            <div className="space-y-1.5">
                                <label className="block text-xs font-medium text-gray-700">
                                    Cash Received (LKR)
                                    {settleDebtOption !== 'none' && (
                                        <span className="text-amber-600 ml-2">
                                            (Includes debt payment: {fmt(settleDebtOption === 'full' ? outstandingDebts?.summary?.totalOutstanding : parseFloat(checkoutDebtAmount) || 0)})
                                        </span>
                                    )}
                                </label>
                                <div className="relative">
                                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 font-bold text-base">Rs.</span>
                                    <input
                                        type="number"
                                        step="any"
                                        autoFocus
                                        placeholder="0.00"
                                        value={calculatorCashReceived}
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            setCalculatorCashReceived(val);
                                            const parsed = parseFloat(val) || 0;
                                            const debtAmount = settleDebtOption === 'full'
                                                ? (outstandingDebts?.summary?.totalOutstanding || 0)
                                                : (settleDebtOption === 'partial' ? (parseFloat(checkoutDebtAmount) || 0) : 0);
                                            const totalPayable = totals.grandTotal + debtAmount;
                                            setCalculatorChangeReturned(Math.max(0, parsed - totalPayable));
                                        }}
                                        className="w-full bg-white border border-gray-300 rounded-xl py-2.5 pl-11 pr-4 text-xl font-bold tabular-nums text-gray-900 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition shadow-sm [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                    />
                                </div>
                            </div>

                            {/* Quick Cash Buttons */}
                            <div className="space-y-1.5">
                                <span className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider">Quick Cash Shortcuts</span>
                                <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setCalculatorCashReceived(totals.grandTotal.toString());
                                            setCalculatorChangeReturned(0);
                                        }}
                                        className="py-1.5 px-2 bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-medium rounded-lg transition border border-gray-200 active:scale-95"
                                    >
                                        Exact Cash
                                    </button>
                                    {[1000, 2000, 5000, 10000].map((denom) => (
                                        <button
                                            key={denom}
                                            type="button"
                                            onClick={() => {
                                                setCalculatorCashReceived(denom.toString());
                                                setCalculatorChangeReturned(Math.max(0, denom - totals.grandTotal));
                                            }}
                                            className="py-1.5 px-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-medium rounded-lg transition border border-indigo-100 active:scale-95"
                                        >
                                            {denom.toLocaleString('en-LK')}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Change Returned Display */}
                            <div className="bg-emerald-50 rounded-xl p-3.5 border border-emerald-100 flex justify-between items-center">
                                <div>
                                    <p className="text-[11px] font-semibold text-emerald-600 uppercase tracking-wider">Change to Return</p>
                                    <p className="text-xl font-bold text-emerald-950 mt-0.5">{fmt(calculatorChangeReturned)}</p>
                                </div>
                                <div className="bg-emerald-500 text-white rounded-lg p-2 shadow-sm shadow-emerald-200">
                                    <CheckCircle size={20} />
                                </div>
                            </div>

                            {calculatorCashReceived && (parseFloat(calculatorCashReceived) || 0) < totals.grandTotal && (
                                <div className="flex items-center gap-2 text-xs font-medium text-red-600 bg-red-50 border border-red-100 rounded-lg p-2.5">
                                    <AlertCircle size={16} />
                                    <span>Cash received is less than total payable!</span>
                                </div>
                            )}
                        </div>
                    )}

                    {/* METHOD 2: CARD */}
                    {posPaymentMethod === 'card' && (
                        <div className="space-y-3.5 pt-1">
                            <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl flex items-center justify-between text-xs">
                                <span className="text-gray-600">Card Payment Amount:</span>
                                <span className="font-bold text-blue-900 text-sm">{fmt(totals.grandTotal)}</span>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">Card / Terminal Reference / Approval Code</label>
                                <input
                                    type="text"
                                    placeholder="e.g. Auth Code / Slip # 49201"
                                    value={posTransactionRef}
                                    onChange={(e) => setPosTransactionRef(e.target.value)}
                                    className="w-full px-3 py-2 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>

                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="block text-xs font-medium text-gray-700">Deposit To Bank Account</label>
                                    {renderAddBankToggleButton()}
                                </div>
                                <select
                                    value={posBankAccountId}
                                    onChange={(e) => setPosBankAccountId(e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-500 bg-white"
                                >
                                    <option value="">Default POS Terminal Account</option>
                                    {bankAccounts.map(b => (
                                        <option key={b._id} value={b._id}>
                                            {b.accountName} - {b.bankName} ({b.accountNumber})
                                        </option>
                                    ))}
                                </select>
                                {isAddBankModalOpen && renderInlineAddBankForm()}
                                {!isAddBankModalOpen && bankAccounts.length === 0 && (
                                    <p className="text-[11px] text-amber-700 mt-1">
                                        No bank accounts yet — click <strong>+ Add Bank Account</strong> to add one.
                                    </p>
                                )}
                            </div>
                        </div>
                    )}

                    {/* METHOD 3: BANK TRANSFER */}
                    {posPaymentMethod === 'bank_transfer' && (
                        <div className="space-y-3.5 pt-1">
                            <div className="p-3 bg-purple-50/70 border border-purple-100 rounded-xl flex items-center justify-between text-xs">
                                <span className="text-gray-600">Transfer Amount:</span>
                                <span className="font-bold text-purple-900 text-sm">{fmt(totals.grandTotal)}</span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-700 mb-1">Customer Bank Name</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. Commercial / BOC / Sampath"
                                        value={posBankName}
                                        onChange={(e) => setPosBankName(e.target.value)}
                                        className="w-full px-3 py-2 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700 mb-1">Transfer Ref / Slip No.</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. TXN9872145"
                                        value={posTransactionRef}
                                        onChange={(e) => setPosTransactionRef(e.target.value)}
                                        className="w-full px-3 py-2 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="block text-xs font-medium text-gray-700">Receiving Bank Account</label>
                                    {renderAddBankToggleButton()}
                                </div>
                                <select
                                    value={posBankAccountId}
                                    onChange={(e) => setPosBankAccountId(e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-500 bg-white"
                                >
                                    <option value="">Default Business Account</option>
                                    {bankAccounts.map(b => (
                                        <option key={b._id} value={b._id}>
                                            {b.accountName} - {b.bankName} ({b.accountNumber})
                                        </option>
                                    ))}
                                </select>
                                {isAddBankModalOpen && renderInlineAddBankForm()}
                                {!isAddBankModalOpen && bankAccounts.length === 0 && (
                                    <p className="text-[11px] text-amber-700 mt-1">
                                        No bank accounts yet — click <strong>+ Add Bank Account</strong> to add one.
                                    </p>
                                )}
                            </div>
                        </div>
                    )}

                    {/* METHOD 4: CHEQUE */}
                    {posPaymentMethod === 'cheque' && (
                        <div className="space-y-3.5 pt-1">
                            <div className="p-3 bg-amber-50/70 border border-amber-100 rounded-xl flex items-center justify-between text-xs">
                                <span className="text-gray-600">Cheque Amount:</span>
                                <span className="font-bold text-amber-900 text-sm">{fmt(totals.grandTotal)}</span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-gray-700 mb-1">Cheque Number *</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. CHQ-482910"
                                        value={posChequeNumber}
                                        onChange={(e) => setPosChequeNumber(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-gray-700 mb-1">Cheque Date</label>
                                    <input
                                        type="date"
                                        value={posChequeDate}
                                        onChange={(e) => setPosChequeDate(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">Bank &amp; Branch Name</label>
                                <input
                                    type="text"
                                    placeholder="e.g. HNB - Kollupitiya"
                                    value={posBankName}
                                    onChange={(e) => setPosBankName(e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-500"
                                />
                            </div>

                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="block text-xs font-medium text-gray-700">Deposit To Bank Account</label>
                                    {renderAddBankToggleButton()}
                                </div>
                                <select
                                    value={posBankAccountId}
                                    onChange={(e) => setPosBankAccountId(e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-200 focus:border-indigo-500 bg-white"
                                >
                                    <option value="">Default Business Account</option>
                                    {bankAccounts.map((b) => (
                                        <option key={b._id} value={b._id}>
                                            {b.accountName} - {b.bankName} ({b.accountNumber})
                                        </option>
                                    ))}
                                </select>
                                {isAddBankModalOpen && renderInlineAddBankForm()}
                                {!isAddBankModalOpen && bankAccounts.length === 0 && (
                                    <p className="text-[11px] text-amber-700 mt-1">
                                        No bank accounts yet — click <strong>+ Add Bank Account</strong> to add one.
                                    </p>
                                )}
                            </div>
                        </div>
                    )}

                    {returnItems.length > 0 && (
                        <div className="bg-orange-50 border border-orange-200 rounded-xl p-3 space-y-2">
                            <label className="block text-xs font-semibold text-orange-800 uppercase tracking-wider">
                                Return Refund / Excess Credit Method
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setReturnRefundMethod('cash')}
                                    className={`py-2 px-3 rounded-lg border text-xs font-semibold transition ${
                                        returnRefundMethod === 'cash'
                                            ? 'border-orange-600 bg-white text-orange-700 shadow-sm'
                                            : 'border-orange-200 bg-orange-50/50 text-gray-700'
                                    }`}
                                >
                                    Cash Refund
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setReturnRefundMethod('credit_note')}
                                    className={`py-2 px-3 rounded-lg border text-xs font-semibold transition ${
                                        returnRefundMethod === 'credit_note'
                                            ? 'border-orange-600 bg-white text-orange-700 shadow-sm'
                                            : 'border-orange-200 bg-orange-50/50 text-gray-700'
                                    }`}
                                >
                                    Credit Note
                                </button>
                            </div>
                        </div>
                    )}

                    {/* METHOD 5: CREDIT PAYMENT */}
                    {posPaymentMethod === 'credit_payment' && (
                        <div className="space-y-3.5 pt-1">
                            <div className="p-3 bg-indigo-50/70 border border-indigo-100 rounded-xl flex items-center justify-between text-xs">
                                <span className="text-gray-600">Charge to Credit:</span>
                                <span className="font-bold text-indigo-900 text-sm">{fmt(totals.netPayable)}</span>
                            </div>

                            <div className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-medium text-gray-600">Customer Available Credit:</span>
                                    <span className="text-sm font-bold text-green-600">{fmt(selectedCustomer?.creditStatus?.availableCredit || 0)}</span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-medium text-gray-600">Amount to Charge:</span>
                                    <span className="text-sm font-bold text-indigo-600">{fmt(totals.netPayable)}</span>
                                </div>
                                <div className="flex items-center justify-between pt-2 border-t border-gray-200">
                                    <span className="text-xs font-semibold text-gray-700">Remaining Credit After:</span>
                                    <span className="text-sm font-bold text-gray-900">{fmt((selectedCustomer?.creditStatus?.availableCredit || 0) - totals.netPayable)}</span>
                                </div>
                            </div>

                            {(selectedCustomer?.creditStatus?.availableCredit || 0) < totals.netPayable && (
                                <div className="flex items-center gap-2 text-xs font-medium text-red-600 bg-red-50 border border-red-100 rounded-lg p-2.5">
                                    <AlertCircle size={16} />
                                    <span>Insufficient credit! Customer has only {fmt(selectedCustomer?.creditStatus?.availableCredit || 0)} available.</span>
                                </div>
                            )}

                            <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1">Credit Payment Reference (Optional)</label>
                                <input
                                    type="text"
                                    placeholder="e.g. Reference # or Notes"
                                    value={posTransactionRef}
                                    onChange={(e) => setPosTransactionRef(e.target.value)}
                                    className="w-full px-3 py-2 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                            </div>
                        </div>
                    )}

                    {/* Bill Delivery Option: Print / SMS / Both */}
                    {cart.length > 0 && (
                    <div className="pt-2 border-t border-gray-100 space-y-3">
                        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider">
                            Bill Delivery Option
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                            <button
                                type="button"
                                onClick={() => setReceiptDelivery('print')}
                                className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl border text-xs font-semibold transition ${
                                    receiptDelivery === 'print'
                                        ? 'border-indigo-600 bg-indigo-50 text-indigo-700 shadow-sm ring-1 ring-indigo-600'
                                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                                }`}
                            >
                                <Printer size={16} />
                                <span>Print Bill</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setReceiptDelivery('sms')}
                                className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl border text-xs font-semibold transition ${
                                    receiptDelivery === 'sms'
                                        ? 'border-emerald-600 bg-emerald-50 text-emerald-700 shadow-sm ring-1 ring-emerald-600'
                                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                                }`}
                            >
                                <MessageSquare size={16} />
                                <span>Send SMS</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setReceiptDelivery('both')}
                                className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl border text-xs font-semibold transition ${
                                    receiptDelivery === 'both'
                                        ? 'border-purple-600 bg-purple-50 text-purple-700 shadow-sm ring-1 ring-purple-600'
                                        : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                                }`}
                            >
                                <div className="flex items-center gap-1">
                                    <Printer size={14} />
                                    <span>+</span>
                                    <MessageSquare size={14} />
                                </div>
                                <span>Print & SMS</span>
                            </button>
                        </div>

                        {['sms', 'both'].includes(receiptDelivery) && (
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5">
                                <label className="block text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                                    <Phone size={13} className="text-emerald-600" />
                                    Customer Mobile Number (SMS Bill & Link) *
                                </label>
                                <input
                                    type="tel"
                                    placeholder="07X XXX XXXX"
                                    value={checkoutSmsPhone}
                                    onChange={(e) => {
                                        const val = toPhoneInput(e.target.value);
                                        setCheckoutSmsPhone(val);
                                        setCustomerPhone(val);
                                    }}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                                />
                                {!isValidSmsPhone(checkoutSmsPhone) ? (
                                    <p className="text-[11px] text-amber-700 font-medium flex items-center gap-1">
                                        <AlertCircle size={12} />
                                        Enter a valid mobile number (e.g. 0771234567) to send the bill link via SMS.
                                    </p>
                                ) : (
                                    <p className="text-[11px] text-emerald-700 font-medium">
                                        Bill summary & digital receipt link will be sent via SMSlenz.
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                    )}

                    {/* Transaction Summary */}
                    {settleDebtOption !== 'none' && (
                        <div className="bg-slate-100 border border-slate-300 rounded-xl p-4 space-y-2">
                            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-2">Transaction Summary</h3>
                            <div className="space-y-1.5 text-xs">
                                <div className="flex justify-between items-center">
                                    <span className="text-slate-600">Previous Debt Payment</span>
                                    <span className="font-semibold text-emerald-600">
                                        {fmt(settleDebtOption === 'full' ? outstandingDebts?.summary?.totalOutstanding : parseFloat(checkoutDebtAmount) || 0)}
                                    </span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-slate-600">New Sale Amount</span>
                                    <span className="font-semibold text-indigo-600">{fmt(totals.grandTotal)}</span>
                                </div>
                                {posPaymentMethod === 'credit_payment' && (
                                    <div className="flex justify-between items-center">
                                        <span className="text-slate-600">New Credit Amount</span>
                                        <span className="font-semibold text-amber-600">{fmt(totals.grandTotal)}</span>
                                    </div>
                                )}
                                <div className="border-t border-slate-300 pt-2 mt-2">
                                    <div className="flex justify-between items-center">
                                        <span className="font-semibold text-slate-800">Total Payment Now</span>
                                        <span className="font-bold text-slate-900">
                                            {fmt(
                                                (settleDebtOption === 'full' ? outstandingDebts?.summary?.totalOutstanding : parseFloat(checkoutDebtAmount) || 0) +
                                                (posPaymentMethod === 'credit_payment' ? 0 : totals.grandTotal)
                                            )}
                                        </span>
                                    </div>
                                </div>
                                <div className="bg-white rounded-lg p-2 mt-2">
                                    <div className="flex justify-between items-center text-[11px]">
                                        <span className="text-slate-500">Updated Outstanding Balance</span>
                                        <span className="font-semibold text-slate-700">
                                            {fmt(
                                                (outstandingDebts?.summary?.totalOutstanding || 0) -
                                                (settleDebtOption === 'full' ? outstandingDebts?.summary?.totalOutstanding : parseFloat(checkoutDebtAmount) || 0) +
                                                (posPaymentMethod === 'credit_payment' ? totals.grandTotal : 0)
                                            )}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Actions */}
                    <div className="flex gap-3 pt-3 border-t">
                        <Button
                            variant="outline"
                            className="flex-1 py-2.5"
                            onClick={() => setIsCalculatorModalOpen(false)}
                        >
                            Cancel
                        </Button>
                        {cart.length === 0 && returnItems.length > 0 ? (
                            <Button
                                variant="primary"
                                className="flex-1 py-2.5 bg-orange-600 hover:bg-orange-700 text-white"
                                disabled={(!customerId && !customerSearch.trim() && !customerPhone.trim()) || isProcessingReturn}
                                onClick={handleProcessStandaloneReturn}
                            >
                                {isProcessingReturn ? 'Processing Return...' : 'Confirm & Complete Return'}
                            </Button>
                        ) : (
                        <Button
                            variant="primary"
                            className="flex-1 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white"
                            disabled={
                                (!customerId && !customerSearch.trim() && !customerPhone.trim()) ||
                                (posPaymentMethod === 'cash' && totals.netPayable > 0 && (!calculatorCashReceived || (parseFloat(calculatorCashReceived) || 0) < totals.netPayable)) ||
                                (posPaymentMethod === 'cheque' && !posChequeNumber.trim()) ||
                                (['sms', 'both'].includes(receiptDelivery) && !isValidSmsPhone(checkoutSmsPhone)) ||
                                (settleDebtOption === 'partial' && (!checkoutDebtAmount || parseFloat(checkoutDebtAmount) <= 0)) ||
                                (settleDebtOption === 'partial' && parseFloat(checkoutDebtAmount) > (outstandingDebts?.summary?.totalOutstanding || 0)) ||
                                createOrder.isPending
                            }
                            onClick={async () => {
                                const phone = (checkoutSmsPhone || customerPhone).trim();
                                if (!customerId && phone && !isCompletePhone(phone)) {
                                    toast.error(PHONE_ERROR);
                                    return;
                                }
                                setIsCalculatorModalOpen(false);
                                await handleCheckout(false, {
                                    method: posPaymentMethod,
                                    cashReceived: posPaymentMethod === 'cash' ? (parseFloat(calculatorCashReceived) || 0) : totals.netPayable,
                                    changeReturned: posPaymentMethod === 'cash' ? Math.max(0, (parseFloat(calculatorCashReceived) || 0) - totals.netPayable) : 0,
                                    transactionReference: posTransactionRef || undefined,
                                    bankName: posBankName || undefined,
                                    chequeNumber: posChequeNumber || undefined,
                                    chequeDate: posChequeDate || undefined,
                                    bankAccountId: posBankAccountId || undefined,
                                    receiptDelivery,
                                    smsPhone: checkoutSmsPhone.trim() || undefined,
                                });
                            }}
                        >
                            {createOrder.isPending
                                ? 'Processing...'
                                : receiptDelivery === 'sms'
                                ? 'Complete & Send SMS'
                                : receiptDelivery === 'both'
                                ? 'Complete, Print & SMS'
                                : 'Complete & Print Bill'}
                        </Button>
                        )}
                    </div>
                </div>
            </Modal>

            {/* Outstanding Debts Modal */}
            <Modal
                isOpen={isOutstandingDebtsModalOpen}
                onClose={() => setIsOutstandingDebtsModalOpen(false)}
                title="Customer Outstanding Debts"
                size="lg"
            >
                {outstandingDebts ? (
                    <div className="p-6 space-y-4">
                        {/* Customer Info */}
                        <div className="bg-gray-50 rounded-lg p-3 flex items-center justify-between">
                            <div>
                                <p className="font-semibold text-gray-800">{outstandingDebts.customer.name}</p>
                                <p className="text-xs text-gray-500">{outstandingDebts.customer.code} • {outstandingDebts.customer.phone}</p>
                            </div>
                            <div className="text-right">
                                <p className="text-xs text-gray-500">Total Outstanding</p>
                                <p className="text-lg font-bold text-red-600">{fmt(outstandingDebts.summary.totalOutstanding)}</p>
                            </div>
                        </div>

                        {/* Invoice Table */}
                        <div className="border rounded-lg overflow-hidden">
                            <table className="w-full text-sm">
                                <thead className="bg-gray-100">
                                    <tr>
                                        <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600">Invoice</th>
                                        <th className="px-3 py-2 text-right text-xs font-semibold text-gray-600">Original</th>
                                        <th className="px-3 py-2 text-right text-xs font-semibold text-gray-600">Paid</th>
                                        <th className="px-3 py-2 text-right text-xs font-semibold text-gray-600">Balance</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {outstandingDebts.invoices.map((inv) => (
                                        <tr key={inv.id} className="border-t">
                                            <td className="px-3 py-2">
                                                <p className="font-medium text-gray-800">{inv.invoiceNumber}</p>
                                                <p className="text-[10px] text-gray-500">{new Date(inv.invoiceDate).toLocaleDateString()}</p>
                                            </td>
                                            <td className="px-3 py-2 text-right">{fmt(inv.grandTotal)}</td>
                                            <td className="px-3 py-2 text-right text-green-600">{fmt(inv.amountPaid)}</td>
                                            <td className="px-3 py-2 text-right font-semibold text-red-600">{fmt(inv.balanceDue)}</td>
                                        </tr>
                                    ))}
                                    <tr className="bg-gray-50 font-semibold">
                                        <td className="px-3 py-2">Total</td>
                                        <td className="px-3 py-2 text-right">{fmt(outstandingDebts.summary.totalOriginal)}</td>
                                        <td className="px-3 py-2 text-right text-green-600">{fmt(outstandingDebts.summary.totalPaid)}</td>
                                        <td className="px-3 py-2 text-right text-red-600">{fmt(outstandingDebts.summary.totalOutstanding)}</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>

                        {/* Payment Options */}
                        <div className="grid grid-cols-2 gap-3">
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setIsOutstandingDebtsModalOpen(false);
                                    setIsDebtPaymentModalOpen(true);
                                    setDebtPaymentAmount(outstandingDebts.summary.totalOutstanding.toString());
                                }}
                            >
                                Make Full Payment
                            </Button>
                            <Button
                                variant="outline"
                                onClick={() => {
                                    setIsOutstandingDebtsModalOpen(false);
                                    setIsDebtPaymentModalOpen(true);
                                    setDebtPaymentAmount('');
                                }}
                            >
                                Make Partial Payment
                            </Button>
                        </div>

                        {/* Recent Payments */}
                        {outstandingDebts.recentPayments.length > 0 && (
                            <div>
                                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Recent Payments</p>
                                <div className="space-y-2 max-h-32 overflow-y-auto">
                                    {outstandingDebts.recentPayments.map((pay) => (
                                        <div key={pay.id} className="bg-gray-50 rounded-lg p-2 flex items-center justify-between text-xs">
                                            <div>
                                                <p className="font-medium text-gray-800">{pay.paymentNumber}</p>
                                                <p className="text-[10px] text-gray-500">{new Date(pay.paymentDate).toLocaleDateString()} • {pay.method}</p>
                                            </div>
                                            <p className="font-semibold text-green-600">{fmt(pay.amount)}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="p-6 text-center text-gray-500">Loading...</div>
                )}
            </Modal>

            {/* Debt Payment Modal */}
            <Modal
                isOpen={isDebtPaymentModalOpen}
                onClose={() => setIsDebtPaymentModalOpen(false)}
                title="Settle Outstanding Debt"
                size="md"
            >
                <div className="p-6 space-y-4">
                    {outstandingDebts && (
                        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                            <p className="text-xs text-blue-600">Total Outstanding Balance</p>
                            <p className="text-xl font-bold text-blue-800">{fmt(outstandingDebts.summary.totalOutstanding)}</p>
                        </div>
                    )}

                    <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Payment Amount</label>
                        <input
                            type="number"
                            className="w-full px-3 py-2 border rounded-lg text-sm"
                            value={debtPaymentAmount}
                            onChange={(e) => setDebtPaymentAmount(e.target.value)}
                            placeholder="Enter amount..."
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-2">Payment Method</label>
                        <div className="grid grid-cols-3 gap-2">
                            {['cash', 'card', 'bank_transfer', 'cheque'].map((method) => (
                                <button
                                    key={method}
                                    type="button"
                                    onClick={() => setDebtPaymentMethod(method)}
                                    className={`py-2 px-2 rounded-lg border text-xs font-semibold capitalize ${
                                        debtPaymentMethod === method
                                            ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                                            : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                                    }`}
                                >
                                    {method.replace('_', ' ')}
                                </button>
                            ))}
                        </div>
                    </div>

                    {debtPaymentMethod === 'bank_transfer' && (
                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1">Bank Account</label>
                            <Select
                                value={debtBankAccountId}
                                onChange={(e) => setDebtBankAccountId(e.target.value)}
                                options={bankAccounts.map(acc => ({ value: acc._id, label: acc.accountName }))}
                                placeholder="Select bank account"
                            />
                        </div>
                    )}

                    {debtPaymentMethod === 'cheque' && (
                        <>
                            <div>
                                <label className="block text-xs font-semibold text-gray-600 mb-1">Cheque Number</label>
                                <input
                                    type="text"
                                    className="w-full px-3 py-2 border rounded-lg text-sm"
                                    value={debtChequeNumber}
                                    onChange={(e) => setDebtChequeNumber(e.target.value)}
                                    placeholder="Cheque number..."
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-600 mb-1">Cheque Date</label>
                                <input
                                    type="date"
                                    className="w-full px-3 py-2 border rounded-lg text-sm"
                                    value={debtChequeDate}
                                    onChange={(e) => setDebtChequeDate(e.target.value)}
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-600 mb-1">Bank Name</label>
                                <input
                                    type="text"
                                    className="w-full px-3 py-2 border rounded-lg text-sm"
                                    value={debtBankName}
                                    onChange={(e) => setDebtBankName(e.target.value)}
                                    placeholder="Bank name..."
                                />
                            </div>
                        </>
                    )}

                    <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Transaction Reference (Optional)</label>
                        <input
                            type="text"
                            className="w-full px-3 py-2 border rounded-lg text-sm"
                            value={debtTransactionRef}
                            onChange={(e) => setDebtTransactionRef(e.target.value)}
                            placeholder="Reference number..."
                        />
                    </div>

                    <Button
                        className="w-full"
                        onClick={async () => {
                            if (!debtPaymentAmount || parseFloat(debtPaymentAmount) <= 0) {
                                toast.error('Please enter a valid amount');
                                return;
                            }
                            try {
                                await paymentsApi.recordCustomerDebtPayment({
                                    customerId,
                                    amount: parseFloat(debtPaymentAmount),
                                    method: debtPaymentMethod,
                                    bankAccountId: debtPaymentMethod === 'bank_transfer' ? debtBankAccountId : undefined,
                                    transactionReference: debtTransactionRef || undefined,
                                    bankName: debtPaymentMethod === 'cheque' ? debtBankName : undefined,
                                    chequeNumber: debtPaymentMethod === 'cheque' ? debtChequeNumber : undefined,
                                    chequeDate: debtPaymentMethod === 'cheque' ? debtChequeDate : undefined,
                                });
                                toast.success('Payment recorded successfully');
                                setIsDebtPaymentModalOpen(false);
                                refetchOutstandingDebts();
                                setDebtPaymentAmount('');
                                setDebtTransactionRef('');
                                setDebtBankName('');
                                setDebtChequeNumber('');
                            } catch (error) {
                                toast.error(error.response?.data?.message || 'Failed to record payment');
                            }
                        }}
                    >
                        Record Payment (FIFO Allocation)
                    </Button>
                </div>
            </Modal>


            <QuickCreateCustomerModal
                isOpen={isCustomerModalOpen}
                onClose={() => {
                    setIsCustomerModalOpen(false);
                    if (returnToCheckoutAfterCustomerEdit) {
                        setReturnToCheckoutAfterCustomerEdit(false);
                        setIsCalculatorModalOpen(true);
                    }
                }}
                onSuccess={(updatedCustomer) => {
                    setCustomerId(updatedCustomer._id);
                    setCustomerSearch('');
                    setPhoneSearch('');
                    setCustomerPhone(updatedCustomer.primaryContact?.phone || updatedCustomer.primaryContact?.mobile || '');
                    setCheckoutSmsPhone(updatedCustomer.primaryContact?.phone || updatedCustomer.primaryContact?.mobile || '');
                    queryClient.invalidateQueries({ queryKey: ['customers'] });
                }}
                initialData={selectedCustomer || ((customerSearch || customerPhone) ? { displayName: customerSearch, primaryContact: { phone: customerPhone } } : null)}
                isPosMode={true}
            />

            <ConfirmDialog
                isOpen={isClearCartConfirmOpen}
                onClose={() => setIsClearCartConfirmOpen(false)}
                onConfirm={handleConfirmClearCart}
                title="Clear all items?"
                message="Are you sure you want to remove all items from the cart? This action cannot be undone."
                confirmText="Clear All"
                cancelText="Cancel"
                variant="danger"
            />

            <style dangerouslySetInnerHTML={{
                __html: `
                .no-scrollbar::-webkit-scrollbar { display: none; }
                .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
            `}} />
        </div>
    );
}