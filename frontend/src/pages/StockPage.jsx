import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Boxes, AlertTriangle, PackagePlus, ArrowRightLeft, Settings2, FileSpreadsheet, FileText, X } from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Select from '../components/ui/Select';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Pagination from '../components/ui/Pagination';
import EmptyState from '../components/ui/EmptyState';

import { useStockItems } from '../features/stock/useStock';
import { stockApi } from '../features/stock/stockApi';
import { useWarehouses } from '../features/warehouses/useWarehouses';
import { useCompanySettings } from '../features/settings/useSettings';
import { companyPhones } from '../utils/companyPhones';
import { exportReportToExcel, exportReportToPdf } from '../utils/reportExport';
import { useAuthStore } from '../store/authStore';

export default function StockPage() {
    const navigate = useNavigate();
    const { user } = useAuthStore();
    const canAdjust = ['admin', 'manager', 'warehouse_staff'].includes(user?.role);

    const [filters, setFilters] = useState({
        search: '', warehouseId: '', status: '',
        page: 1, limit: 20,
    });
    const [exportingType, setExportingType] = useState(null); // 'excel' | 'pdf' | null

    const queryFilters = useMemo(() => {
        const q = {
            page: filters.status ? 1 : filters.page,
            limit: filters.status ? 1000 : filters.limit,
        };
        if (filters.search) q.search = filters.search;
        if (filters.warehouseId) q.warehouseId = filters.warehouseId;
        return q;
    }, [filters]);

    const { data, isLoading } = useStockItems(queryFilters);
    const { data: warehousesData } = useWarehouses();
    const { data: settingsRes } = useCompanySettings();

    const rawItems = data?.data || [];
    const total = data?.total || 0;
    const totalPages = data?.totalPages || 1;

    const getStockStatus = (item) => {
        const onHand = item.quantities?.onHand ?? 0;
        const reorder = item.productId?.stockLevels?.reorderLevel || 0;
        const min = item.productId?.stockLevels?.minimumLevel || 0;

        if (onHand <= 0) return { key: 'out_of_stock', variant: 'danger', label: 'Out of stock' };
        if (onHand <= min) return { key: 'critical', variant: 'danger', label: 'Critical' };
        if (reorder && onHand <= reorder) return { key: 'low', variant: 'warning', label: 'Low' };
        return { key: 'in_stock', variant: 'success', label: 'In stock' };
    };

    const items = useMemo(() => {
        if (!filters.status) return rawItems;
        return rawItems.filter((item) => {
            const s = getStockStatus(item).key;
            if (filters.status === 'low_or_critical') {
                return s === 'low' || s === 'critical' || s === 'out_of_stock';
            }
            return s === filters.status;
        });
    }, [rawItems, filters.status]);

    const lowOrCriticalCount = useMemo(
        () =>
            rawItems.filter((item) => {
                const s = getStockStatus(item).key;
                return s === 'low' || s === 'critical' || s === 'out_of_stock';
            }).length,
        [rawItems]
    );

    const hasActiveFilters = Boolean(filters.search || filters.warehouseId || filters.status);

    const warehouseOptions = (warehousesData?.data || []).map((w) => ({
        value: w._id, label: `${w.name} (${w.warehouseCode})`,
    }));

    const fmt = (n) => new Intl.NumberFormat('en-LK', { minimumFractionDigits: 2 }).format(n || 0);
    const fmtMoney = (n) => new Intl.NumberFormat('en-LK', {
        style: 'currency', currency: 'LKR', minimumFractionDigits: 2,
    }).format(n || 0);

    const columns = [
        {
            key: 'product', label: 'Product',
            render: (r) => (
                <div>
                    <p className="font-medium text-gray-900">{r.productName}</p>
                    <p className="text-xs text-gray-500 tabular-nums">{r.productCode}</p>
                </div>
            ),
        },
        {
            key: 'warehouse', label: 'Warehouse',
            render: (r) => (
                <div>
                    <p className="text-sm">{r.warehouseId?.name}</p>
                    <p className="text-xs text-gray-500 tabular-nums">{r.warehouseId?.warehouseCode}</p>
                </div>
            ),
        },
        {
            key: 'onHand', label: 'On Hand',
            render: (r) => (
                <span className="font-medium">{fmt(r.quantities.onHand)} {r.unitOfMeasure}</span>
            ),
        },
        {
            key: 'reserved', label: 'Reserved',
            render: (r) => (
                <span className={r.quantities.reserved > 0 ? 'text-amber-600' : 'text-gray-400'}>
                    {fmt(r.quantities.reserved)}
                </span>
            ),
        },
        {
            key: 'available', label: 'Available',
            render: (r) => (
                <span className="font-medium text-green-700">
                    {fmt(r.quantities.onHand - r.quantities.reserved)}
                </span>
            ),
        },
        {
            key: 'unitCost', label: 'Unit Cost',
            render: (r) => {
                const cost = r.costPerUnit || r.productId?.costs?.averageCost || r.productId?.costs?.standardCost || r.productId?.purchasePrice || 0;
                return cost > 0
                    ? <span className="text-sm font-medium text-gray-700">{fmtMoney(cost)}</span>
                    : <span className="text-gray-400 text-xs">—</span>;
            },
        },
        {
            key: 'value', label: 'Stock Value',
            render: (r) => <span className="text-sm font-semibold text-indigo-700">{fmtMoney(r.totalValue)}</span>,
        },
        {
            key: 'status', label: 'Status',
            render: (r) => {
                const s = getStockStatus(r);
                return <Badge variant={s.variant}>{s.label}</Badge>;
            },
        },
    ];

    const totalValue = items.reduce((s, i) => s + (i.totalValue || 0), 0);

    const handleExport = async (type) => {
        setExportingType(type);
        try {
            const res = await stockApi.list({
                search: filters.search || undefined,
                warehouseId: filters.warehouseId || undefined,
                page: 1,
                limit: 10000,
            });
            let exportItems = res?.data || [];
            if (filters.status) {
                exportItems = exportItems.filter((item) => {
                    const s = getStockStatus(item).key;
                    if (filters.status === 'low_or_critical') {
                        return s === 'low' || s === 'critical' || s === 'out_of_stock';
                    }
                    return s === filters.status;
                });
            }
            if (exportItems.length === 0) {
                toast.error('No stock items to export');
                return;
            }

            const s = settingsRes?.data || {};
            const company = {
                name: s.companyName || 'JSS Studio',
                address: s.address || '',
                phone: companyPhones(s),
                email: s.email || 'jssstudio@gmail.com',
                logo: s.logoUrl,
            };

            const statusLabels = {
                in_stock: 'In Stock',
                low: 'Low Stock',
                critical: 'Critical',
                out_of_stock: 'Out of Stock',
                low_or_critical: 'Low / Critical / Out',
            };
            const selectedWarehouse = warehouseOptions.find((w) => w.value === filters.warehouseId)?.label || 'All Warehouses';
            const subtitleParts = [selectedWarehouse];
            if (filters.status) subtitleParts.push(`Status: ${statusLabels[filters.status] || filters.status}`);
            if (filters.search) subtitleParts.push(`Search: "${filters.search}"`);
            const subtitle = subtitleParts.join(' • ');

            const totalExportValue = exportItems.reduce((sum, i) => sum + (i.totalValue || 0), 0);
            const totalUnits = exportItems.reduce((sum, i) => sum + (i.quantities?.onHand || 0), 0);
            const outOfStockCount = exportItems.filter((i) => (i.quantities?.onHand || 0) <= 0).length;

            const summary = [
                { label: 'Total Items', value: exportItems.length },
                { label: 'Total On Hand Units', value: fmt(totalUnits) },
                { label: 'Total Stock Value', value: fmtMoney(totalExportValue) },
                { label: 'Out of Stock', value: outOfStockCount },
            ];

            const headers = [
                'Product Code', 'Product Name', 'Warehouse',
                'On Hand', 'Reserved', 'Available',
                'Unit Cost (LKR)', 'Stock Value (LKR)', 'Status',
            ];

            const rows = exportItems.map((r) => {
                const onHand = r.quantities?.onHand || 0;
                const reserved = r.quantities?.reserved || 0;
                const available = onHand - reserved;
                const cost = r.costPerUnit || r.productId?.costs?.averageCost || r.productId?.costs?.standardCost || r.productId?.purchasePrice || 0;
                return [
                    r.productCode || '',
                    r.productName || '',
                    r.warehouseId?.name || '',
                    `${fmt(onHand)} ${r.unitOfMeasure || ''}`.trim(),
                    fmt(reserved),
                    fmt(available),
                    Number(cost).toFixed(2),
                    Number(r.totalValue || 0).toFixed(2),
                    getStockStatus(r).label,
                ];
            });

            if (type === 'excel') {
                await exportReportToExcel({
                    title: 'Stock Overview Report',
                    subtitle,
                    filename: 'stock-overview-report',
                    companyName: company.name,
                    summary,
                    sheets: [{ name: 'Stock Levels', headers, rows }],
                });
                toast.success('Excel report downloaded');
            } else {
                const saved = await exportReportToPdf({
                    title: 'Stock Overview Report',
                    subtitle,
                    filename: 'stock-overview-report',
                    company,
                    summary,
                    sections: [{ title: 'Current Stock Levels', headers, rows }],
                    orientation: 'landscape',
                });
                if (saved) toast.success('PDF report downloaded');
            }
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to export report');
        } finally {
            setExportingType(null);
        }
    };

    return (
        <div>
            <PageHeader
                title="Stock Overview"
                description="Current inventory across all warehouses"
                actions={
                    <div className="flex items-center gap-2 shrink-0">
                        <Button
                            variant="excel"
                            onClick={() => handleExport('excel')}
                            loading={exportingType === 'excel'}
                            disabled={!!exportingType || total === 0}
                        >
                            <FileSpreadsheet size={16} className="mr-1.5" /> Export Excel
                        </Button>
                        <Button
                            variant="danger"
                            onClick={() => handleExport('pdf')}
                            loading={exportingType === 'pdf'}
                            disabled={!!exportingType || total === 0}
                        >
                            <FileText size={16} className="mr-1.5" /> Export PDF
                        </Button>
                    </div>
                }
            />

            {canAdjust && (
                <div className="flex flex-wrap items-center gap-2 -mt-3 mb-5">
                    <Button variant="outline" size="sm" onClick={() => navigate('/stock/opening')}>
                        <PackagePlus size={15} className="mr-1.5" /> Opening Stock
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => navigate('/stock/transfer')}>
                        <ArrowRightLeft size={15} className="mr-1.5" /> Transfer
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => navigate('/stock/adjustment')}>
                        <Settings2 size={15} className="mr-1.5" /> Adjust
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => navigate('/stock/movements')}>
                        History
                    </Button>
                </div>
            )}

            {/* Summary strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total Items</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{total}</p>
                    <p className="text-xs opacity-75 mt-0.5">Stock records</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Total Value (page)</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{fmtMoney(totalValue)}</p>
                    <p className="text-xs opacity-75 mt-0.5">Current valuation</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                    <p className="text-xs font-medium">Warehouses</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{warehouseOptions.length}</p>
                    <p className="text-xs opacity-75 mt-0.5">Active branches</p>
                </div>
                <button
                    type="button"
                    onClick={() => setFilters((f) => ({ ...f, status: f.status === 'low_or_critical' ? '' : 'low_or_critical', page: 1 }))}
                    className={`border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 text-left hover:shadow-sm transition min-w-0 cursor-pointer ${filters.status === 'low_or_critical' ? 'ring-2 ring-offset-1 ring-primary-500' : ''}`}
                >
                    <p className="text-xs font-medium flex items-center gap-1">
                        <AlertTriangle size={13} /> Low / Critical
                    </p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5">{lowOrCriticalCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">Click to filter</p>
                </button>
            </div>

            <Card>
                <div className="p-4 border-b border-gray-200 flex flex-wrap gap-3 items-end">
                    <div className="flex-1 min-w-[200px]">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Search
                        </label>
                        <div className="relative">
                            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input
                                type="text"
                                placeholder="Search product name or code..."
                                className="w-full h-[40px] pl-9 pr-3 border border-gray-300 rounded-lg text-[13px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                value={filters.search}
                                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                            />
                        </div>
                    </div>
                    <div className="w-56">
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
                    <div className="w-48">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Status
                        </label>
                        <Select
                            placeholder="All Statuses"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={[
                                { value: 'in_stock', label: 'In Stock' },
                                { value: 'low', label: 'Low Stock' },
                                { value: 'critical', label: 'Critical' },
                                { value: 'out_of_stock', label: 'Out of Stock' },
                                { value: 'low_or_critical', label: 'Low / Critical / Out' },
                            ]}
                            value={filters.status}
                            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
                        />
                    </div>
                    {hasActiveFilters && (
                        <Button
                            variant="outline"
                            className="h-[40px] text-[13px] shrink-0"
                            onClick={() => setFilters((f) => ({ ...f, search: '', warehouseId: '', status: '', page: 1 }))}
                        >
                            <X size={14} className="mr-1" /> Reset
                        </Button>
                    )}
                </div>

                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading...</div>
                ) : items.length === 0 ? (
                    <EmptyState
                        icon={Boxes}
                        title={hasActiveFilters ? 'No matching stock items' : 'No stock data'}
                        description={hasActiveFilters ? 'Try adjusting or resetting your filters' : 'Enter opening stock to get started'}
                        action={
                            hasActiveFilters ? (
                                <Button variant="outline" onClick={() => setFilters((f) => ({ ...f, search: '', warehouseId: '', status: '', page: 1 }))}>
                                    Reset Filters
                                </Button>
                            ) : (
                                canAdjust && (
                                    <Button variant="primary" onClick={() => navigate('/stock/opening')}>
                                        <PackagePlus size={16} className="mr-1.5" /> Enter Opening Stock
                                    </Button>
                                )
                            )
                        }
                    />
                ) : (
                    <>
                        <Table columns={columns} data={items} />
                        {!filters.status && (
                            <Pagination
                                page={filters.page} totalPages={totalPages} total={total}
                                onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))}
                            />
                        )}
                    </>
                )}
            </Card>
        </div>
    );
}