import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, PackageCheck, Trash2, X, Eye, Edit } from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Pagination from '../components/ui/Pagination';
import EmptyState from '../components/ui/EmptyState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import api from '../api/axios';

export default function GrnsPage() {
    const queryClient = useQueryClient();
    const [filters, setFilters] = useState({
        search: '',
        supplierId: '',
        warehouseId: '',
        status: '',
        grnType: '',
        startDate: '',
        endDate: '',
        page: 1,
        limit: 15,
    });
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [cancellingGrn, setCancellingGrn] = useState(null);
    const [viewingGrn, setViewingGrn] = useState(null);
    const [editingGrn, setEditingGrn] = useState(null);
    const [editForm, setEditForm] = useState({
        receiptDate: '',
        supplierDeliveryNoteNumber: '',
        supplierInvoiceNumber: '',
        vehicleNumber: '',
        driverName: '',
        transportCompany: '',
        notes: '',
    });

    const openEditGrn = (grn) => {
        setEditingGrn(grn);
        setEditForm({
            receiptDate: grn.receiptDate ? new Date(grn.receiptDate).toISOString().split('T')[0] : '',
            supplierDeliveryNoteNumber: grn.supplierDeliveryNoteNumber || '',
            supplierInvoiceNumber: grn.supplierInvoiceNumber || '',
            vehicleNumber: grn.vehicleNumber || '',
            driverName: grn.driverName || '',
            transportCompany: grn.transportCompany || '',
            notes: grn.notes || '',
        });
    };

    const isClientFiltering = Boolean(filters.grnType || filters.startDate || filters.endDate);
    const queryParams = useMemo(() => {
        const p = {
            page: isClientFiltering ? 1 : filters.page,
            limit: isClientFiltering ? 1000 : filters.limit,
        };
        if (filters.search.trim()) p.search = filters.search.trim();
        if (filters.supplierId) p.supplierId = filters.supplierId;
        if (filters.warehouseId) p.warehouseId = filters.warehouseId;
        if (filters.status) p.status = filters.status;
        return p;
    }, [filters, isClientFiltering]);

    // Form state for new GRN (direct)
    const [supplierId, setSupplierId] = useState('');
    const [warehouseId, setWarehouseId] = useState('');
    const [items, setItems] = useState([{ productId: '', receivedQuantity: 1, unitPrice: 0, discountPercent: 0, discountAmount: 0, freeQuantity: 0 }]);
    const [billDiscountPercent, setBillDiscountPercent] = useState('');
    const [billDiscountAmount, setBillDiscountAmount] = useState('');

    const { data, isLoading } = useQuery({
        queryKey: ['grns', queryParams],
        queryFn: async () => {
            const { data } = await api.get('/grns', { params: queryParams });
            return data;
        }
    });

    const { data: suppliersData } = useQuery({ queryKey: ['suppliers', 'active'], queryFn: async () => (await api.get('/suppliers?status=active')).data });
    const { data: warehousesData } = useQuery({ queryKey: ['warehouses', 'active'], queryFn: async () => (await api.get('/warehouses?isActive=true')).data });
    const { data: productsData } = useQuery({ queryKey: ['products', 'all'], queryFn: async () => (await api.get('/products?limit=500')).data });

    const createMutation = useMutation({
        mutationFn: async (payload) => {
            const res = await api.post('/grns', payload);
            return res.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['grns'] });
            queryClient.invalidateQueries({ queryKey: ['stock'] });
            queryClient.invalidateQueries({ queryKey: ['products'] });
            queryClient.invalidateQueries({ queryKey: ['purchaseOrders'] });
            queryClient.invalidateQueries({ queryKey: ['dashboard'] });
            toast.success('Goods received and added directly to stock');
            setIsFormOpen(false);
            setItems([{ productId: '', receivedQuantity: 1, unitPrice: 0, discountPercent: 0, discountAmount: 0, freeQuantity: 0 }]);
            setBillDiscountPercent('');
            setBillDiscountAmount('');
        }
    });

    const updateMutation = useMutation({
        mutationFn: async ({ id, payload }) => (await api.put(`/grns/${id}`, payload)).data,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['grns'] });
            toast.success('GRN updated');
            setEditingGrn(null);
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Update failed'),
    });

    const deleteMutation = useMutation({
        mutationFn: async (id) => (await api.delete(`/grns/${id}`)).data,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['grns'] });
            queryClient.invalidateQueries({ queryKey: ['products'] });
            queryClient.invalidateQueries({ queryKey: ['warehouses'] });
            toast.success('GRN cancelled and stock reversed');
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Cancellation failed')
    });

    const rawGrns = data?.data || [];
    const total = data?.total || 0;
    const totalPages = data?.totalPages || 1;

    const grns = useMemo(() => {
        return rawGrns.filter((r) => {
            if (filters.grnType === 'po' && !r.poNumber) return false;
            if (filters.grnType === 'direct' && r.poNumber) return false;
            if (filters.startDate) {
                const d = new Date(r.receiptDate);
                if (d < new Date(`${filters.startDate}T00:00:00`)) return false;
            }
            if (filters.endDate) {
                const d = new Date(r.receiptDate);
                if (d > new Date(`${filters.endDate}T23:59:59.999`)) return false;
            }
            return true;
        });
    }, [rawGrns, filters.grnType, filters.startDate, filters.endDate]);

    const supplierOptions = (suppliersData?.data || []).map((s) => ({
        value: s._id,
        label: s.displayName || s.companyName || 'Unnamed',
    }));
    const warehouseOptions = (warehousesData?.data || []).map((w) => ({
        value: w._id,
        label: `${w.name} (${w.warehouseCode})`,
    }));

    const hasActiveFilters = Boolean(
        filters.search ||
        filters.supplierId ||
        filters.warehouseId ||
        filters.status ||
        filters.grnType ||
        filters.startDate ||
        filters.endDate
    );

    const resetFilters = () =>
        setFilters((f) => ({
            ...f,
            search: '',
            supplierId: '',
            warehouseId: '',
            status: '',
            grnType: '',
            startDate: '',
            endDate: '',
            page: 1,
        }));

    const receivedCount = grns.filter((g) => g.status !== 'cancelled').length;
    const cancelledCount = grns.filter((g) => g.status === 'cancelled').length;
    const totalReceivedValue = grns.reduce(
        (s, g) => s + (g.status !== 'cancelled' ? Number(g.totalReceivedValue) || 0 : 0),
        0
    );

    const fmt = (n) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(n || 0);
    const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-LK') : '—');

    const columns = [
        { key: 'grnNumber', label: 'GRN #', render: (r) => <span className="text-xs font-semibold text-gray-800 tabular-nums whitespace-nowrap">{r.grnNumber}</span> },
        { key: 'receiptDate', label: 'Date', render: (r) => <span className="text-sm text-gray-700 tabular-nums whitespace-nowrap">{fmtDate(r.receiptDate)}</span> },
        { key: 'supplier', label: 'Supplier', render: (r) => <span className="text-sm text-gray-900 whitespace-nowrap">{r.supplierName || r.supplierId?.displayName || '—'}</span> },
        { key: 'warehouse', label: 'Warehouse', render: (r) => <span className="text-sm text-gray-800 whitespace-nowrap">{r.warehouseId?.name || '—'}</span> },
        { key: 'po', label: 'PO #', render: (r) => r.poNumber ? <Badge variant="info">{r.poNumber}</Badge> : <span className="text-gray-400">Direct</span> },
        { key: 'value', label: 'Total Value', render: (r) => <span className="font-semibold tabular-nums whitespace-nowrap">{fmt(r.totalReceivedValue)}</span> },
        { key: 'status', label: 'Status', render: (r) => <Badge variant={r.status === 'cancelled' ? 'danger' : 'success'}>{r.status}</Badge> },
        {
            key: 'actions', label: 'Actions', width: '120px', render: (r) => (
                <div className="flex gap-1 justify-end">
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setViewingGrn(r); }}
                        className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded transition-colors"
                        title="View GRN"
                    >
                        <Eye size={16} />
                    </button>
                    {r.status !== 'cancelled' && (
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); openEditGrn(r); }}
                            className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                            title="Edit GRN"
                        >
                            <Edit size={16} />
                        </button>
                    )}
                    {r.status !== 'cancelled' && (
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setCancellingGrn(r); }}
                            className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                            title="Cancel / Delete GRN"
                            disabled={deleteMutation.isPending}
                        >
                            <Trash2 size={16} />
                        </button>
                    )}
                </div>
            )
        }
    ];

    const addLine = () => setItems([...items, { productId: '', receivedQuantity: 1, unitPrice: 0, discountPercent: 0, discountAmount: 0, freeQuantity: 0 }]);
    const removeLine = (idx) => setItems(items.filter((_, i) => i !== idx));
    const updateLine = (idx, f, v) => {
        const newItems = [...items];
        newItems[idx] = { ...newItems[idx], [f]: v };
        
        if (f === 'productId' && v) {
            const p = productsData?.data?.find(x => x._id === v);
            if (p) {
                newItems[idx].unitPrice = p.basePrice || 0;
                const lineTotal = (+newItems[idx].receivedQuantity || 0) * (+p.basePrice || 0);
                if (+newItems[idx].discountPercent > 0) {
                    newItems[idx].discountAmount = ((lineTotal * (+newItems[idx].discountPercent)) / 100).toFixed(2);
                }
            }
        } else if (f === 'receivedQuantity' || f === 'unitPrice') {
            const lineTotal = (+newItems[idx].receivedQuantity || 0) * (+newItems[idx].unitPrice || 0);
            if (+newItems[idx].discountPercent > 0) {
                newItems[idx].discountAmount = ((lineTotal * (+newItems[idx].discountPercent)) / 100).toFixed(2);
            }
        } else if (f === 'discountPercent') {
            const lineTotal = (+newItems[idx].receivedQuantity || 0) * (+newItems[idx].unitPrice || 0);
            newItems[idx].discountAmount = v ? ((lineTotal * (+v)) / 100).toFixed(2) : '';
        } else if (f === 'discountAmount') {
            const lineTotal = (+newItems[idx].receivedQuantity || 0) * (+newItems[idx].unitPrice || 0);
            newItems[idx].discountPercent = v && lineTotal > 0 ? (((+v) / lineTotal) * 100).toFixed(2) : '';
        }

        setItems(newItems);
    };

    const submit = () => {
        if (!supplierId || !warehouseId) return toast.error('Select supplier and warehouse');
        const validItems = items.filter(i => i.productId && i.receivedQuantity > 0);
        if (validItems.length === 0) return toast.error('Add at least one item');

        createMutation.mutate({
            supplierId, warehouseId,
            billDiscountPercent: +billDiscountPercent || 0,
            billDiscountAmount: +billDiscountAmount || 0,
            items: validItems.map(i => ({ 
                ...i, 
                receivedQuantity: +i.receivedQuantity, 
                acceptedQuantity: +i.receivedQuantity, 
                unitPrice: +i.unitPrice,
                discountPercent: +i.discountPercent || 0,
                discountAmount: +i.discountAmount || 0,
                freeQuantity: +i.freeQuantity || 0
            }))
        });
    };

    const calculateDirectTotals = () => {
        const subtotal = items.reduce((s, i) => {
            const qty = +i.receivedQuantity || 0;
            const price = +i.unitPrice || 0;
            return s + (qty * price);
        }, 0);

        const lineDiscounts = items.reduce((s, i) => {
            const qty = +i.receivedQuantity || 0;
            const price = +i.unitPrice || 0;
            const lineTotal = qty * price;
            const discount = +i.discountAmount || (lineTotal * (+i.discountPercent || 0) / 100);
            return s + discount;
        }, 0);

        const valueBeforeBillDiscount = Math.max(0, subtotal - lineDiscounts);

        const billDiscPercentVal = +billDiscountPercent || 0;
        const billDiscPercentAmt = (valueBeforeBillDiscount * billDiscPercentVal) / 100;
        const billDiscFixedAmt = +billDiscountAmount || 0;
        const totalBillDiscount = billDiscPercentAmt + billDiscFixedAmt;

        const grandTotal = Math.max(0, valueBeforeBillDiscount - totalBillDiscount);

        return {
            subtotal,
            lineDiscounts,
            valueBeforeBillDiscount,
            totalBillDiscount,
            grandTotal
        };
    };

    const directTotals = calculateDirectTotals();

    const exportSubtitleParts = [
        filters.supplierId ? `Supplier: ${supplierOptions.find((s) => s.value === filters.supplierId)?.label || ''}` : null,
        filters.warehouseId ? `Warehouse: ${warehouseOptions.find((w) => w.value === filters.warehouseId)?.label || ''}` : null,
        filters.status ? `Status: ${filters.status}` : 'All Statuses',
        filters.grnType === 'po' ? 'Type: PO GRN' : filters.grnType === 'direct' ? 'Type: Direct GRN' : null,
        filters.startDate || filters.endDate ? `Period: ${filters.startDate || '...'} to ${filters.endDate || '...'}` : null,
        filters.search ? `Search: "${filters.search}"` : null,
    ].filter(Boolean);

    const exportSummary = [
        { label: 'Total GRNs', value: isClientFiltering ? grns.length : total },
        { label: 'Received (shown)', value: receivedCount },
        { label: 'Cancelled (shown)', value: cancelledCount },
        { label: 'Total Value (shown)', value: fmt(totalReceivedValue) },
    ];

    const exportSections = [{
        title: 'Goods Received Notes',
        headers: ['GRN #', 'Date', 'Supplier', 'Warehouse', 'PO #', 'Total Value (LKR)', 'Status'],
        rows: grns.map((r) => [
            r.grnNumber || '',
            fmtDate(r.receiptDate),
            r.supplierName || r.supplierId?.displayName || '—',
            r.warehouseId?.name || '—',
            r.poNumber || 'Direct',
            Number(r.totalReceivedValue || 0).toFixed(2),
            r.status || '',
        ]),
    }];

    return (
        <div className="space-y-6">
            <PageHeader
                title="Goods Received Notes"
                description="View and record incoming goods (GRNs)"
                actions={
                    <>
                        <ReportExportButtons
                            title="Goods Received Notes (GRN) Report"
                            subtitle={exportSubtitleParts.join(' | ')}
                            filename="grns-report"
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={grns.length === 0}
                        />
                        <Button variant="primary" onClick={() => setIsFormOpen(true)}>
                            <Plus size={16} className="mr-1.5" /> New Direct GRN
                        </Button>
                    </>
                }
            />

            {/* Overview boxes */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total GRNs</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">
                        {isClientFiltering ? grns.length : total}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">All records</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Received</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{receivedCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">Active receipts</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-red-50 text-red-700 border-red-200 min-w-0">
                    <p className="text-xs font-medium">Cancelled</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{cancelledCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">Reversed GRNs</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                    <p className="text-xs font-medium">Total Received Value</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate" title={fmt(totalReceivedValue)}>
                        {fmt(totalReceivedValue)}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">Shown active GRNs</p>
                </div>
            </div>

            <Card>
                <div className="p-4 border-b border-gray-200 flex flex-wrap gap-3 items-end">
                    <div className="flex-1 min-w-[200px]">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Search
                        </label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                            <input
                                type="text"
                                placeholder="Search by GRN number..."
                                className="w-full h-[40px] pl-9 pr-3 border border-gray-300 rounded-lg text-[13px] outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                value={filters.search}
                                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                            />
                        </div>
                    </div>
                    <div className="w-44">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Supplier
                        </label>
                        <Select
                            placeholder="All Suppliers"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={supplierOptions}
                            value={filters.supplierId}
                            onChange={(e) => setFilters((f) => ({ ...f, supplierId: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-48">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Warehouse
                        </label>
                        <Select
                            placeholder="All Warehouses"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={warehouseOptions}
                            value={filters.warehouseId}
                            onChange={(e) => setFilters((f) => ({ ...f, warehouseId: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-36">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Type
                        </label>
                        <Select
                            placeholder="All Types"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={[
                                { value: 'direct', label: 'Direct GRN' },
                                { value: 'po', label: 'PO GRN' },
                            ]}
                            value={filters.grnType}
                            onChange={(e) => setFilters((f) => ({ ...f, grnType: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-36">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Status
                        </label>
                        <Select
                            placeholder="All Statuses"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={[
                                { value: 'received', label: 'Received' },
                                { value: 'cancelled', label: 'Cancelled' },
                            ]}
                            value={filters.status}
                            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-36">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            From Date
                        </label>
                        <input
                            type="date"
                            className="w-full h-[40px] px-2.5 border border-gray-300 rounded-lg text-[13px] text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                            value={filters.startDate}
                            onChange={(e) => setFilters((f) => ({ ...f, startDate: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-36">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            To Date
                        </label>
                        <input
                            type="date"
                            className="w-full h-[40px] px-2.5 border border-gray-300 rounded-lg text-[13px] text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                            value={filters.endDate}
                            onChange={(e) => setFilters((f) => ({ ...f, endDate: e.target.value, page: 1 }))}
                        />
                    </div>
                    {hasActiveFilters && (
                        <Button variant="outline" className="h-[40px] text-[13px] shrink-0" onClick={resetFilters}>
                            <X size={14} className="mr-1" /> Reset
                        </Button>
                    )}
                </div>
                {isLoading ? (
                    <div className="py-20 text-center text-gray-500">Loading...</div>
                ) : grns.length === 0 ? (
                    <EmptyState
                        icon={PackageCheck}
                        title={hasActiveFilters ? 'No matching GRNs' : 'No goods received notes'}
                        description={hasActiveFilters ? 'Try adjusting or resetting your filters' : 'Record your first direct GRN'}
                        action={
                            hasActiveFilters ? (
                                <Button variant="outline" onClick={resetFilters}>Reset Filters</Button>
                            ) : (
                                <Button variant="primary" onClick={() => setIsFormOpen(true)}>
                                    <Plus size={16} className="mr-1.5" /> New Direct GRN
                                </Button>
                            )
                        }
                    />
                ) : (
                    <>
                        <Table columns={columns} data={grns} onRowClick={(r) => setViewingGrn(r)} />
                        {!isClientFiltering && (
                            <Pagination
                                page={filters.page}
                                totalPages={totalPages}
                                total={total}
                                onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))}
                            />
                        )}
                    </>
                )}
            </Card>

            <Modal isOpen={!!viewingGrn} onClose={() => setViewingGrn(null)} title={`GRN Details — ${viewingGrn?.grnNumber || ''}`} size="lg">
                {viewingGrn && (
                    <div className="p-6 space-y-4 text-sm">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gray-50 border rounded-lg p-3.5">
                            <div>
                                <p className="text-[11px] text-gray-500 uppercase font-medium">Date</p>
                                <p className="font-semibold text-gray-900 mt-0.5">{fmtDate(viewingGrn.receiptDate)}</p>
                            </div>
                            <div>
                                <p className="text-[11px] text-gray-500 uppercase font-medium">Supplier</p>
                                <p className="font-semibold text-gray-900 mt-0.5">{viewingGrn.supplierName || viewingGrn.supplierId?.displayName || '—'}</p>
                            </div>
                            <div>
                                <p className="text-[11px] text-gray-500 uppercase font-medium">Warehouse</p>
                                <p className="font-semibold text-gray-900 mt-0.5">{viewingGrn.warehouseId?.name || '—'}</p>
                            </div>
                            <div>
                                <p className="text-[11px] text-gray-500 uppercase font-medium">Status</p>
                                <div className="mt-0.5"><Badge variant={viewingGrn.status === 'cancelled' ? 'danger' : 'success'}>{viewingGrn.status}</Badge></div>
                            </div>
                            <div>
                                <p className="text-[11px] text-gray-500 uppercase font-medium">PO #</p>
                                <p className="font-medium text-gray-800 mt-0.5">{viewingGrn.poNumber || 'Direct'}</p>
                            </div>
                            <div>
                                <p className="text-[11px] text-gray-500 uppercase font-medium">Supplier Inv #</p>
                                <p className="font-medium text-gray-800 mt-0.5">{viewingGrn.supplierInvoiceNumber || '—'}</p>
                            </div>
                            <div>
                                <p className="text-[11px] text-gray-500 uppercase font-medium">Delivery Note</p>
                                <p className="font-medium text-gray-800 mt-0.5">{viewingGrn.supplierDeliveryNoteNumber || '—'}</p>
                            </div>
                            <div>
                                <p className="text-[11px] text-gray-500 uppercase font-medium">Vehicle / Driver</p>
                                <p className="font-medium text-gray-800 mt-0.5">{[viewingGrn.vehicleNumber, viewingGrn.driverName].filter(Boolean).join(' · ') || '—'}</p>
                            </div>
                        </div>

                        <div className="border rounded-lg overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead className="bg-gray-50 border-b text-xs uppercase text-gray-500">
                                    <tr>
                                        <th className="px-3 py-2 text-left">Product</th>
                                        <th className="px-3 py-2 text-right">Qty</th>
                                        <th className="px-3 py-2 text-right">Free</th>
                                        <th className="px-3 py-2 text-right">Unit Price</th>
                                        <th className="px-3 py-2 text-right">Line Total</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y">
                                    {(viewingGrn.items || []).map((item, idx) => {
                                        const gross = (item.receivedQuantity || 0) * (item.unitPrice || 0);
                                        const disc = item.discountAmount || (gross * (item.discountPercent || 0)) / 100;
                                        const lineTotal = Math.max(0, gross - disc);
                                        return (
                                            <tr key={item._id || idx}>
                                                <td className="px-3 py-2">
                                                    <p className="font-medium text-gray-900">{item.productName || item.productId?.name || '—'}</p>
                                                    {item.productCode && <p className="text-xs text-gray-500">{item.productCode}</p>}
                                                </td>
                                                <td className="px-3 py-2 text-right tabular-nums">{item.receivedQuantity} {item.unitOfMeasure || ''}</td>
                                                <td className="px-3 py-2 text-right tabular-nums">{item.freeQuantity || 0}</td>
                                                <td className="px-3 py-2 text-right tabular-nums">{fmt(item.unitPrice)}</td>
                                                <td className="px-3 py-2 text-right font-semibold tabular-nums">{fmt(lineTotal)}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        <div className="flex flex-col sm:flex-row justify-between gap-3 items-start sm:items-end">
                            <div className="text-xs text-gray-600 max-w-md">
                                {viewingGrn.notes && (
                                    <p><span className="font-semibold text-gray-700">Notes:</span> {viewingGrn.notes}</p>
                                )}
                            </div>
                            <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-2.5 text-right min-w-[200px]">
                                <p className="text-xs text-blue-700 font-medium">Total Received Value</p>
                                <p className="text-lg font-bold text-blue-800 tabular-nums">{fmt(viewingGrn.totalReceivedValue)}</p>
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-3 border-t">
                            {viewingGrn.status !== 'cancelled' && (
                                <Button
                                    variant="outline"
                                    onClick={() => {
                                        const g = viewingGrn;
                                        setViewingGrn(null);
                                        openEditGrn(g);
                                    }}
                                >
                                    <Edit size={15} className="mr-1.5" /> Edit Details
                                </Button>
                            )}
                            <Button variant="primary" onClick={() => setViewingGrn(null)}>Close</Button>
                        </div>
                    </div>
                )}
            </Modal>

            <Modal isOpen={!!editingGrn} onClose={() => setEditingGrn(null)} title={`Edit GRN — ${editingGrn?.grnNumber || ''}`} size="md">
                {editingGrn && (
                    <div className="p-6 space-y-4">
                        <p className="text-xs bg-amber-50 border border-amber-200 text-amber-800 rounded-lg px-3 py-2">
                            Received stock quantities are locked to keep inventory audit accurate. To change quantities, cancel this GRN and create a new one.
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <Input
                                label="Receipt Date"
                                type="date"
                                value={editForm.receiptDate}
                                onChange={(e) => setEditForm((f) => ({ ...f, receiptDate: e.target.value }))}
                            />
                            <Input
                                label="Supplier Invoice #"
                                value={editForm.supplierInvoiceNumber}
                                onChange={(e) => setEditForm((f) => ({ ...f, supplierInvoiceNumber: e.target.value }))}
                            />
                            <Input
                                label="Delivery Note #"
                                value={editForm.supplierDeliveryNoteNumber}
                                onChange={(e) => setEditForm((f) => ({ ...f, supplierDeliveryNoteNumber: e.target.value }))}
                            />
                            <Input
                                label="Vehicle #"
                                value={editForm.vehicleNumber}
                                onChange={(e) => setEditForm((f) => ({ ...f, vehicleNumber: e.target.value }))}
                            />
                            <Input
                                label="Driver Name"
                                value={editForm.driverName}
                                onChange={(e) => setEditForm((f) => ({ ...f, driverName: e.target.value }))}
                            />
                            <Input
                                label="Transport Company"
                                value={editForm.transportCompany}
                                onChange={(e) => setEditForm((f) => ({ ...f, transportCompany: e.target.value }))}
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                            <textarea
                                rows={3}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                value={editForm.notes}
                                onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
                            />
                        </div>
                        <div className="flex justify-end gap-2 pt-2 border-t">
                            <Button variant="outline" onClick={() => setEditingGrn(null)}>Cancel</Button>
                            <Button
                                variant="primary"
                                loading={updateMutation.isPending}
                                onClick={() => updateMutation.mutate({ id: editingGrn._id, payload: editForm })}
                            >
                                Save Changes
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>

            <ConfirmDialog
                isOpen={!!cancellingGrn}
                onClose={() => setCancellingGrn(null)}
                onConfirm={async () => {
                    await deleteMutation.mutateAsync(cancellingGrn._id);
                    setCancellingGrn(null);
                }}
                title="Cancel GRN"
                message={`Cancel GRN "${cancellingGrn?.grnNumber}"? Received stock will be reversed.`}
                confirmText="Cancel GRN"
                variant="danger"
                loading={deleteMutation.isPending}
            />

            <Modal isOpen={isFormOpen} onClose={() => setIsFormOpen(false)} title="New Direct GRN (No PO)" size="lg">
                <div className="p-6 space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                        <Select label="Supplier" required options={(suppliersData?.data || []).map(s => ({ value: s._id, label: s.displayName }))}
                            value={supplierId} onChange={(e) => setSupplierId(e.target.value)} />
                        <Select label="Warehouse" required options={(warehousesData?.data || []).map(w => ({ value: w._id, label: w.name }))}
                            value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} />
                    </div>

                    <div>
                        <div className="flex justify-between items-center mb-2">
                            <h4 className="text-sm font-semibold">Items</h4>
                            <Button size="sm" variant="outline" onClick={addLine}>Add Item</Button>
                        </div>
                        <div className="space-y-2 max-h-[300px] overflow-y-auto">
                            {items.map((item, idx) => (
                                <div key={idx} className="border p-3 rounded space-y-2">
                                    <div className="flex justify-between items-start">
                                        <div className="flex-1 mr-2">
                                            <Select placeholder="Product..." options={(productsData?.data || []).map(p => ({ value: p._id, label: p.name }))}
                                                value={item.productId} onChange={(e) => updateLine(idx, 'productId', e.target.value)} />
                                        </div>
                                        <Button variant="outline" size="sm" onClick={() => removeLine(idx)} className="text-red-600 mt-1">Remove</Button>
                                    </div>
                                    <div className="grid grid-cols-5 gap-2 items-end">
                                        <Input type="number" label="Qty" value={item.receivedQuantity} onChange={(e) => updateLine(idx, 'receivedQuantity', e.target.value)} />
                                        <Input type="number" label="Unit Price" value={item.unitPrice} onChange={(e) => updateLine(idx, 'unitPrice', e.target.value)} />
                                        <Input type="number" label="Free Qty" value={item.freeQuantity} onChange={(e) => updateLine(idx, 'freeQuantity', e.target.value)} />
                                        <Input type="number" label="Disc(%)" value={item.discountPercent} onChange={(e) => updateLine(idx, 'discountPercent', e.target.value)} />
                                        <Input type="number" label="Disc(Rs)" value={item.discountAmount} onChange={(e) => updateLine(idx, 'discountAmount', e.target.value)} />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {items.length > 0 && (
                        <div className="border-t pt-4 flex flex-col md:flex-row md:justify-between items-start md:items-center gap-4">
                            <div className="grid grid-cols-2 gap-4 w-full md:max-w-md">
                                <Input 
                                    label="Bill Discount (%)" 
                                    type="number" 
                                    step="0.01" 
                                    min="0" 
                                    max="100" 
                                    value={billDiscountPercent} 
                                    onChange={(e) => {
                                        setBillDiscountPercent(e.target.value);
                                        if (e.target.value) setBillDiscountAmount('');
                                    }} 
                                />
                                <Input 
                                    label="Bill Discount (Rs)" 
                                    type="number" 
                                    step="0.01" 
                                    min="0" 
                                    value={billDiscountAmount} 
                                    onChange={(e) => {
                                        setBillDiscountAmount(e.target.value);
                                        if (e.target.value) setBillDiscountPercent('');
                                    }} 
                                />
                            </div>
                            <div className="bg-gray-50 border rounded-lg p-4 w-full md:max-w-xs space-y-1.5 text-sm self-stretch flex flex-col justify-center">
                                <div className="flex justify-between text-gray-600">
                                    <span>Subtotal:</span>
                                    <span className="font-semibold">{fmt(directTotals.subtotal)}</span>
                                </div>
                                {directTotals.lineDiscounts > 0 && (
                                    <div className="flex justify-between text-red-600">
                                        <span>Line Discounts:</span>
                                        <span>-{fmt(directTotals.lineDiscounts)}</span>
                                    </div>
                                )}
                                {directTotals.totalBillDiscount > 0 && (
                                    <div className="flex justify-between text-red-600 font-medium">
                                        <span>Bill Discount:</span>
                                        <span>-{fmt(directTotals.totalBillDiscount)}</span>
                                    </div>
                                )}
                                <div className="flex justify-between font-bold text-base border-t pt-1.5 text-gray-950">
                                    <span>Grand Total:</span>
                                    <span>{fmt(directTotals.grandTotal)}</span>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="pt-4 flex gap-2">
                        <Button variant="primary" fullWidth onClick={submit} loading={createMutation.isPending}>Confirm Receipt</Button>
                        <Button variant="outline" fullWidth onClick={() => setIsFormOpen(false)}>Cancel</Button>
                    </div>
                </div>
            </Modal>
        </div>
    );
}
