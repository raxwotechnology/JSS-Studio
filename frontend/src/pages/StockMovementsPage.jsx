import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Search, History, X } from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Select from '../components/ui/Select';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Pagination from '../components/ui/Pagination';
import EmptyState from '../components/ui/EmptyState';
import ReportExportButtons from '../components/reports/ReportExportButtons';

import { useStockMovements } from '../features/stock/useStock';
import { useWarehouses } from '../features/warehouses/useWarehouses';
import { useUsers } from '../features/users/useUsers';

const movementTypeLabels = {
    opening_stock: 'Opening Stock',
    purchase_receipt: 'Purchase',
    sale_dispatch: 'Sale',
    sale_return: 'Return',
    transfer_out: 'Transfer Out',
    transfer_in: 'Transfer In',
    adjustment_in: 'Adjustment (+)',
    adjustment_out: 'Adjustment (−)',
    damage: 'Damage',
};

const directionVariant = {
    in: 'success',
    out: 'warning',
};

export default function StockMovementsPage() {
    const navigate = useNavigate();
    const [filters, setFilters] = useState({
        search: '',
        movementType: '',
        warehouseId: '',
        performedBy: '',
        page: 1,
        limit: 25,
    });

    const isClientFiltering = Boolean(filters.search.trim() || filters.performedBy);
    const queryFilters = useMemo(() => {
        const q = {
            page: isClientFiltering ? 1 : filters.page,
            limit: isClientFiltering ? 1000 : filters.limit,
        };
        if (filters.movementType) q.movementType = filters.movementType;
        if (filters.warehouseId) q.warehouseId = filters.warehouseId;
        return q;
    }, [filters.movementType, filters.warehouseId, filters.page, filters.limit, isClientFiltering]);

    const { data, isLoading } = useStockMovements(queryFilters);
    const { data: warehousesData } = useWarehouses();
    const { data: usersData } = useUsers({ limit: 500 });

    const rawMovements = data?.data || [];
    const total = data?.total || 0;
    const totalPages = data?.totalPages || 1;

    const warehouseOptions = (warehousesData?.data || []).map((w) => ({
        value: w._id, label: `${w.name} (${w.warehouseCode})`,
    }));

    const userOptions = useMemo(() => {
        const map = new Map();
        (usersData?.data || []).forEach((u) => {
            const label = `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email;
            if (u._id && label) map.set(u._id, label);
        });
        rawMovements.forEach((m) => {
            if (m.performedBy?._id && !map.has(m.performedBy._id)) {
                const label = `${m.performedBy.firstName || ''} ${m.performedBy.lastName || ''}`.trim();
                if (label) map.set(m.performedBy._id, label);
            }
        });
        return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
    }, [usersData, rawMovements]);

    const movements = useMemo(() => {
        const q = filters.search.trim().toLowerCase();
        return rawMovements.filter((r) => {
            if (filters.performedBy && (r.performedBy?._id || r.performedBy) !== filters.performedBy) {
                return false;
            }
            if (q) {
                const byName = r.performedBy
                    ? `${r.performedBy.firstName || ''} ${r.performedBy.lastName || ''}`.toLowerCase()
                    : '';
                const match =
                    r.movementNumber?.toLowerCase().includes(q) ||
                    r.productName?.toLowerCase().includes(q) ||
                    r.productCode?.toLowerCase().includes(q) ||
                    r.sourceDocument?.number?.toLowerCase().includes(q) ||
                    r.warehouseId?.name?.toLowerCase().includes(q) ||
                    byName.includes(q);
                if (!match) return false;
            }
            return true;
        });
    }, [rawMovements, filters.search, filters.performedBy]);

    const hasActiveFilters = Boolean(
        filters.search || filters.movementType || filters.warehouseId || filters.performedBy
    );

    const inCount = movements.filter((m) => m.direction === 'in').length;
    const outCount = movements.filter((m) => m.direction === 'out').length;
    const uniqueProducts = new Set(movements.map((m) => m.productCode || m.productName)).size;

    const fmt = (n) => new Intl.NumberFormat('en-LK').format(n || 0);
    const fmtDate = (d) =>
        d
            ? new Date(d).toLocaleString('en-LK', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
              })
            : '—';

    const columns = [
        {
            key: 'movementNumber', label: 'Ref #', width: '100px',
            render: (r) => <span className="text-xs font-medium text-gray-800 tabular-nums whitespace-nowrap">{r.movementNumber}</span>,
        },
        {
            key: 'timestamp', label: 'Date',
            render: (r) => <span className="text-xs text-gray-700 tabular-nums whitespace-nowrap">{fmtDate(r.timestamp)}</span>,
        },
        {
            key: 'product', label: 'Product',
            render: (r) => (
                <div>
                    <p className="text-sm font-medium text-gray-900 whitespace-nowrap">{r.productName}</p>
                    <p className="text-xs text-gray-500 tabular-nums">{r.productCode}</p>
                </div>
            ),
        },
        {
            key: 'type', label: 'Type',
            render: (r) => (
                <div className="flex flex-col items-start gap-1">
                    <Badge variant={directionVariant[r.direction]}>{r.direction.toUpperCase()}</Badge>
                    <span className="text-xs text-gray-700 whitespace-nowrap">{movementTypeLabels[r.movementType] || r.movementType}</span>
                </div>
            ),
        },
        {
            key: 'qty', label: 'Qty',
            render: (r) => (
                <span className={`text-sm font-semibold tabular-nums whitespace-nowrap ${r.direction === 'in' ? 'text-green-600' : 'text-red-600'}`}>
                    {r.direction === 'in' ? '+' : '−'}{fmt(r.quantity)} {r.unitOfMeasure}
                </span>
            ),
        },
        {
            key: 'warehouse', label: 'Warehouse',
            render: (r) => {
                if (r.movementType === 'transfer_out') return <span className="whitespace-nowrap">{r.warehouseId?.name} → …</span>;
                if (r.movementType === 'transfer_in') return <span className="whitespace-nowrap">… → {r.warehouseId?.name}</span>;
                return <span className="whitespace-nowrap">{r.warehouseId?.name || '—'}</span>;
            },
        },
        {
            key: 'balance', label: 'Balance',
            render: (r) => <span className="text-sm tabular-nums">{fmt(r.balanceAfter)}</span>,
        },
        {
            key: 'ref', label: 'Ref',
            render: (r) => r.sourceDocument?.number ? (
                <span className="text-xs text-gray-600 tabular-nums whitespace-nowrap">{r.sourceDocument.number}</span>
            ) : <span className="text-gray-400">—</span>,
        },
        {
            key: 'by', label: 'By',
            render: (r) => (
                <span className="text-sm text-gray-800 whitespace-nowrap">
                    {r.performedBy ? `${r.performedBy.firstName || ''} ${r.performedBy.lastName || ''}`.trim() : '—'}
                </span>
            ),
        },
    ];

    const exportSubtitleParts = [
        filters.movementType ? `Type: ${movementTypeLabels[filters.movementType] || filters.movementType}` : 'All Types',
        filters.warehouseId
            ? `Warehouse: ${warehouseOptions.find((w) => w.value === filters.warehouseId)?.label || ''}`
            : 'All Warehouses',
        filters.performedBy
            ? `By: ${userOptions.find((u) => u.value === filters.performedBy)?.label || ''}`
            : null,
        filters.search ? `Search: "${filters.search}"` : null,
    ].filter(Boolean);

    const exportSummary = [
        { label: 'Total Movements', value: isClientFiltering ? movements.length : total },
        { label: 'Showing Movements', value: movements.length },
        { label: 'Stock In', value: inCount },
        { label: 'Stock Out', value: outCount },
    ];

    const exportSections = [{
        title: 'Stock Movements',
        headers: ['Ref #', 'Date', 'Product', 'Code', 'Dir', 'Type', 'Qty', 'Unit', 'Warehouse', 'Balance', 'Source Ref', 'By'],
        rows: movements.map((r) => [
            r.movementNumber || '',
            fmtDate(r.timestamp),
            r.productName || '',
            r.productCode || '',
            (r.direction || '').toUpperCase(),
            movementTypeLabels[r.movementType] || r.movementType || '',
            r.direction === 'in' ? Number(r.quantity || 0) : -Number(r.quantity || 0),
            r.unitOfMeasure || '',
            r.warehouseId?.name || '—',
            r.balanceAfter ?? '',
            r.sourceDocument?.number || '—',
            r.performedBy ? `${r.performedBy.firstName || ''} ${r.performedBy.lastName || ''}`.trim() : '—',
        ]),
    }];

    return (
        <div>
            <PageHeader
                title="Stock Movements"
                description="Complete audit trail of every stock change"
                actions={
                    <>
                        <ReportExportButtons
                            title="Stock Movements Report"
                            subtitle={exportSubtitleParts.join(' | ')}
                            filename="stock-movements-report"
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={movements.length === 0}
                        />
                        <Button variant="outline" onClick={() => navigate('/stock')}>
                            <ArrowLeft size={16} className="mr-1.5" /> Back to Stock
                        </Button>
                    </>
                }
            />

            {/* Overview boxes */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total Movements</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">
                        {isClientFiltering ? movements.length : total}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">Audit records</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Stock In</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{inCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">Inbound entries</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 min-w-0">
                    <p className="text-xs font-medium">Stock Out</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{outCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">Outbound entries</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                    <p className="text-xs font-medium">Unique Products</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{uniqueProducts}</p>
                    <p className="text-xs opacity-75 mt-0.5">Moved items</p>
                </div>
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
                                placeholder="Search ref #, product, code, doc #..."
                                className="w-full h-[40px] pl-9 pr-3 border border-gray-300 rounded-lg text-[13px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                value={filters.search}
                                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                            />
                        </div>
                    </div>
                    <div className="w-44">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Type
                        </label>
                        <Select
                            placeholder="All Types"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={Object.entries(movementTypeLabels).map(([v, l]) => ({ value: v, label: l }))}
                            value={filters.movementType}
                            onChange={(e) => setFilters((f) => ({ ...f, movementType: e.target.value, page: 1 }))}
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
                    <div className="w-44">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            By
                        </label>
                        <Select
                            placeholder="All Users"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={userOptions}
                            value={filters.performedBy}
                            onChange={(e) => setFilters((f) => ({ ...f, performedBy: e.target.value, page: 1 }))}
                        />
                    </div>
                    {hasActiveFilters && (
                        <Button
                            variant="outline"
                            className="h-[40px] text-[13px] shrink-0"
                            onClick={() =>
                                setFilters((f) => ({
                                    ...f,
                                    search: '',
                                    movementType: '',
                                    warehouseId: '',
                                    performedBy: '',
                                    page: 1,
                                }))
                            }
                        >
                            <X size={14} className="mr-1" /> Reset
                        </Button>
                    )}
                </div>

                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading...</div>
                ) : movements.length === 0 ? (
                    <EmptyState
                        icon={History}
                        title={hasActiveFilters ? 'No matching movements' : 'No movements yet'}
                        description={
                            hasActiveFilters
                                ? 'Try adjusting or resetting your filters'
                                : 'Stock movements appear here as they happen'
                        }
                        action={
                            hasActiveFilters && (
                                <Button
                                    variant="outline"
                                    onClick={() =>
                                        setFilters((f) => ({
                                            ...f,
                                            search: '',
                                            movementType: '',
                                            warehouseId: '',
                                            performedBy: '',
                                            page: 1,
                                        }))
                                    }
                                >
                                    Reset Filters
                                </Button>
                            )
                        }
                    />
                ) : (
                    <>
                        <Table columns={columns} data={movements} />
                        {!isClientFiltering && (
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