import { useState, useMemo } from 'react';
import { Plus, Search, AlertTriangle, X } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Select from '../components/ui/Select';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Input from '../components/ui/Input';
import Pagination from '../components/ui/Pagination';
import EmptyState from '../components/ui/EmptyState';
import Modal from '../components/ui/Modal';
import Textarea from '../components/ui/Textarea';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useDamages, useCreateDamage, useDamageSummary } from '../features/returns/useReturns';
import { productsApi } from '../features/products/productsApi';
import { useWarehouses } from '../features/warehouses/useWarehouses';

export default function DamagesPage() {
    const [filters, setFilters] = useState({
        search: '',
        source: '',
        disposition: '',
        warehouseId: '',
        writtenOff: '',
        startDate: '',
        endDate: '',
        page: 1,
        limit: 15,
    });
    const [isFormOpen, setIsFormOpen] = useState(false);

    const [productId, setProductId] = useState('');
    const [quantity, setQuantity] = useState(0);
    const [warehouseId, setWarehouseId] = useState('');
    const [source, setSource] = useState('warehouse_damage');
    const [description, setDescription] = useState('');
    const [disposition, setDisposition] = useState('pending');
    const [costPerUnit, setCostPerUnit] = useState(0);
    const [adjustStock, setAdjustStock] = useState(true);

    const isClientFiltering = Boolean(filters.search.trim() || filters.writtenOff);
    const queryParams = useMemo(() => {
        const p = {
            page: isClientFiltering ? 1 : filters.page,
            limit: isClientFiltering ? 1000 : filters.limit,
        };
        if (filters.source) p.source = filters.source;
        if (filters.disposition) p.disposition = filters.disposition;
        if (filters.warehouseId) p.warehouseId = filters.warehouseId;
        if (filters.startDate) p.startDate = filters.startDate;
        if (filters.endDate) p.endDate = `${filters.endDate}T23:59:59.999Z`;
        return p;
    }, [filters, isClientFiltering]);

    const { data, isLoading } = useDamages(queryParams);
    const { data: summaryData } = useDamageSummary();
    const { data: productsData } = useQuery({ queryKey: ['products', 'all'], queryFn: () => productsApi.list({ limit: 500 }) });
    const { data: warehousesData } = useWarehouses({ isActive: true });
    const createMutation = useCreateDamage();

    const rawDamages = data?.data || [];
    const damages = useMemo(() => {
        const q = filters.search.trim().toLowerCase();
        return rawDamages.filter((r) => {
            if (filters.writtenOff === 'yes' && !r.writtenOff) return false;
            if (filters.writtenOff === 'no' && r.writtenOff) return false;
            if (q) {
                const match =
                    r.damageNumber?.toLowerCase().includes(q) ||
                    r.productName?.toLowerCase().includes(q) ||
                    r.productCode?.toLowerCase().includes(q) ||
                    r.description?.toLowerCase().includes(q);
                if (!match) return false;
            }
            return true;
        });
    }, [rawDamages, filters.search, filters.writtenOff]);

    const hasActiveFilters = Boolean(
        filters.search ||
        filters.source ||
        filters.disposition ||
        filters.warehouseId ||
        filters.writtenOff ||
        filters.startDate ||
        filters.endDate
    );

    const resetFilters = () =>
        setFilters((f) => ({
            ...f,
            search: '',
            source: '',
            disposition: '',
            warehouseId: '',
            writtenOff: '',
            startDate: '',
            endDate: '',
            page: 1,
        }));

    const apiSummary = summaryData?.data;
    const summary = useMemo(() => {
        if (apiSummary && apiSummary.totalCount > 0) return apiSummary;
        const counts = new Map();
        let totalValue = 0;
        rawDamages.forEach((d) => {
            const key = d.source || 'other';
            counts.set(key, (counts.get(key) || 0) + 1);
            totalValue += Number(d.totalValue) || 0;
        });
        const bySource = Array.from(counts.entries())
            .map(([_id, count]) => ({ _id, count }))
            .sort((a, b) => b.count - a.count);
        return { bySource, totalCount: rawDamages.length, totalValue };
    }, [apiSummary, rawDamages]);

    const warehouseOptions = (warehousesData?.data || []).map((w) => ({
        value: w._id,
        label: `${w.name} (${w.warehouseCode})`,
    }));

    const fmt = (n) => new Intl.NumberFormat('en-LK', { style: 'currency', currency: 'LKR', minimumFractionDigits: 2 }).format(n || 0);
    const fmtDate = (d) => new Date(d).toLocaleDateString('en-LK');

    const columns = [
        { key: 'damageNumber', label: 'Ref #', render: (r) => <span className="text-xs font-medium text-gray-800 tabular-nums whitespace-nowrap">{r.damageNumber}</span> },
        { key: 'createdAt', label: 'Date', render: (r) => <span className="text-sm text-gray-700 tabular-nums whitespace-nowrap">{fmtDate(r.createdAt)}</span> },
        { key: 'product', label: 'Product', render: (r) => <div><p className="text-sm font-medium text-gray-900">{r.productName}</p><p className="text-xs text-gray-500 tabular-nums">{r.productCode}</p></div> },
        { key: 'quantity', label: 'Qty', render: (r) => <span className="tabular-nums whitespace-nowrap">{r.quantity} {r.unitOfMeasure || ''}</span> },
        { key: 'value', label: 'Value', render: (r) => <span className="font-medium tabular-nums whitespace-nowrap">{fmt(r.totalValue)}</span> },
        { key: 'source', label: 'Source', render: (r) => <Badge>{r.source.replace(/_/g, ' ')}</Badge> },
        { key: 'disposition', label: 'Disposition', render: (r) => <span className="capitalize whitespace-nowrap">{r.disposition.replace(/_/g, ' ')}</span> },
        { key: 'writtenOff', label: 'Written off', render: (r) => r.writtenOff ? <Badge variant="danger">Yes</Badge> : <Badge>No</Badge> },
    ];

    const submit = async () => {
        if (!productId || !quantity || !warehouseId) { toast.error('Required fields missing'); return; }
        try {
            await createMutation.mutateAsync({
                productId, quantity: +quantity, warehouseId, source, description,
                disposition, costPerUnit: +costPerUnit, adjustStock,
            });
            setIsFormOpen(false);
            setProductId(''); setQuantity(0); setWarehouseId(''); setDescription('');
        } catch { }
    };

    const exportSubtitleParts = [
        filters.source ? `Source: ${filters.source.replace(/_/g, ' ')}` : 'All Sources',
        filters.disposition ? `Disposition: ${filters.disposition.replace(/_/g, ' ')}` : null,
        filters.warehouseId
            ? `Warehouse: ${warehouseOptions.find((w) => w.value === filters.warehouseId)?.label || ''}`
            : null,
        filters.writtenOff ? `Written Off: ${filters.writtenOff}` : null,
        filters.startDate || filters.endDate
            ? `Period: ${filters.startDate || '...'} to ${filters.endDate || '...'}`
            : null,
        filters.search ? `Search: "${filters.search}"` : null,
    ].filter(Boolean);

    const exportSummary = [
        { label: 'Showing Records', value: damages.length },
        { label: 'Total Damages', value: summary.totalCount },
        { label: 'Total Value Lost (shown)', value: fmt(damages.reduce((s, d) => s + (Number(d.totalValue) || 0), 0)) },
        { label: 'Written Off (shown)', value: damages.filter((d) => d.writtenOff).length },
    ];

    const exportSections = [{
        title: 'Damages & Scrap',
        headers: ['Ref #', 'Date', 'Product', 'Code', 'Qty', 'Unit', 'Value (LKR)', 'Warehouse', 'Source', 'Disposition', 'Written Off'],
        rows: damages.map((r) => [
            r.damageNumber || '',
            fmtDate(r.createdAt),
            r.productName || '',
            r.productCode || '',
            Number(r.quantity || 0),
            r.unitOfMeasure || '',
            Number(r.totalValue || 0).toFixed(2),
            r.warehouseId?.name || '—',
            String(r.source || '').replace(/_/g, ' '),
            String(r.disposition || '').replace(/_/g, ' '),
            r.writtenOff ? 'Yes' : 'No',
        ]),
    }];

    return (
        <div>
            <PageHeader
                title="Damages & Scrap Register"
                description="Track damaged goods across the business"
                actions={
                    <>
                        <ReportExportButtons
                            title="Damages & Scrap Report"
                            subtitle={exportSubtitleParts.join(' | ')}
                            filename="damages-scrap-report"
                            summary={exportSummary}
                            sections={exportSections}
                            orientation="landscape"
                            disabled={damages.length === 0}
                        />
                        <Button variant="primary" onClick={() => setIsFormOpen(true)}>
                            <Plus size={16} className="mr-1.5" /> Record Damage
                        </Button>
                    </>
                }
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-6">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total Damages Recorded</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{summary.totalCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">All records</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-red-50 text-red-700 border-red-200 min-w-0">
                    <p className="text-xs font-medium">Total Value Lost</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{fmt(summary.totalValue)}</p>
                    <p className="text-xs opacity-75 mt-0.5">Estimated loss</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 min-w-0">
                    <p className="text-xs font-medium">Top Source</p>
                    <p className="text-lg sm:text-xl font-bold mt-0.5 capitalize truncate">
                        {summary.bySource[0]?._id?.replace(/_/g, ' ') || '—'}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">Highest frequency</p>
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
                                placeholder="Search ref #, product, code..."
                                className="w-full h-[40px] pl-9 pr-3 border border-gray-300 rounded-lg text-[13px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                                value={filters.search}
                                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                            />
                        </div>
                    </div>
                    <div className="w-44">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Source
                        </label>
                        <Select
                            placeholder="All Sources"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={[
                                { value: 'production_reject', label: 'Production reject' },
                                { value: 'warehouse_damage', label: 'Warehouse damage' },
                                { value: 'customer_return', label: 'Customer return' },
                                { value: 'supplier_delivery', label: 'Supplier delivery' },
                                { value: 'transit', label: 'Transit' },
                                { value: 'expired', label: 'Expired' },
                                { value: 'theft', label: 'Theft' },
                                { value: 'other', label: 'Other' },
                            ]}
                            value={filters.source}
                            onChange={(e) => setFilters((f) => ({ ...f, source: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-44">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Disposition
                        </label>
                        <Select
                            placeholder="All Dispositions"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={[
                                { value: 'pending', label: 'Pending' },
                                { value: 'scrap', label: 'Scrap' },
                                { value: 'repair', label: 'Send to repair' },
                                { value: 'return_to_supplier', label: 'Return to supplier' },
                                { value: 'write_off', label: 'Write off' },
                            ]}
                            value={filters.disposition}
                            onChange={(e) => setFilters((f) => ({ ...f, disposition: e.target.value, page: 1 }))}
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
                    <div className="w-32">
                        <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500 mb-1">
                            Written Off
                        </label>
                        <Select
                            placeholder="All"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={[
                                { value: 'yes', label: 'Yes' },
                                { value: 'no', label: 'No' },
                            ]}
                            value={filters.writtenOff}
                            onChange={(e) => setFilters((f) => ({ ...f, writtenOff: e.target.value, page: 1 }))}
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
                    <div className="py-16 text-center text-gray-500">Loading...</div>
                ) : damages.length === 0 ? (
                    <EmptyState
                        icon={AlertTriangle}
                        title={hasActiveFilters ? 'No matching damages' : 'No damages'}
                        description={hasActiveFilters ? 'Try adjusting or resetting your filters' : 'Record damage when found'}
                        action={
                            hasActiveFilters && (
                                <Button variant="outline" onClick={resetFilters}>
                                    Reset Filters
                                </Button>
                            )
                        }
                    />
                ) : (
                    <>
                        <Table columns={columns} data={damages} />
                        {!isClientFiltering && (
                            <Pagination
                                page={filters.page}
                                totalPages={data?.totalPages || 1}
                                total={data?.total || 0}
                                onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))}
                            />
                        )}
                    </>
                )}
            </Card>

            <Modal isOpen={isFormOpen} onClose={() => setIsFormOpen(false)} title="Record Damage" size="lg">
                <div className="p-5 space-y-3.5">
                    <Select
                        label="Product"
                        required
                        placeholder="Select product..."
                        options={(productsData?.data || []).map((p) => ({
                            value: p._id,
                            label: `${p.name} (${p.productCode})`,
                        }))}
                        value={productId}
                        onChange={(e) => {
                            const id = e.target.value;
                            setProductId(id);
                            const found = (productsData?.data || []).find((p) => p._id === id);
                            if (found && !Number(costPerUnit) && found.costs?.standardCost) {
                                setCostPerUnit(found.costs.standardCost);
                            }
                        }}
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                        <Input
                            label="Quantity"
                            required
                            type="number"
                            step="0.01"
                            min="0.01"
                            placeholder="e.g. 1"
                            value={quantity}
                            onChange={(e) => setQuantity(e.target.value)}
                        />
                        <Input
                            label="Cost per Unit (LKR)"
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="0.00"
                            value={costPerUnit}
                            onChange={(e) => setCostPerUnit(e.target.value)}
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                        <Select
                            label="Warehouse"
                            required
                            placeholder="Select warehouse..."
                            options={(warehousesData?.data || []).map((w) => ({
                                value: w._id,
                                label: `${w.name} (${w.warehouseCode})`,
                            }))}
                            value={warehouseId}
                            onChange={(e) => setWarehouseId(e.target.value)}
                        />
                        <Select
                            label="Source"
                            required
                            placeholder="Select source..."
                            options={[
                                { value: 'warehouse_damage', label: 'Warehouse damage' },
                                { value: 'production_reject', label: 'Production reject' },
                                { value: 'transit', label: 'Transit' },
                                { value: 'expired', label: 'Expired' },
                                { value: 'theft', label: 'Theft' },
                                { value: 'other', label: 'Other' },
                            ]}
                            value={source}
                            onChange={(e) => setSource(e.target.value)}
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                        <Select
                            label="Disposition"
                            placeholder="Select disposition..."
                            options={[
                                { value: 'pending', label: 'Pending' },
                                { value: 'scrap', label: 'Scrap' },
                                { value: 'repair', label: 'Send to repair' },
                                { value: 'return_to_supplier', label: 'Return to supplier' },
                                { value: 'write_off', label: 'Write off' },
                            ]}
                            value={disposition}
                            onChange={(e) => setDisposition(e.target.value)}
                        />
                        <label className="flex items-center gap-2.5 h-[42px] px-3.5 rounded-lg border border-gray-200 bg-gray-50 text-sm font-medium text-gray-800 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={adjustStock}
                                onChange={(e) => setAdjustStock(e.target.checked)}
                                className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                            />
                            Decrement stock immediately
                        </label>
                    </div>

                    <Textarea
                        label="Description"
                        rows={2}
                        placeholder="Brief note about the damage..."
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                    />
                </div>
                <div className="flex justify-end gap-2 px-5 py-3.5 border-t bg-gray-50 rounded-b-xl">
                    <Button variant="outline" onClick={() => setIsFormOpen(false)}>Cancel</Button>
                    <Button variant="primary" onClick={submit} loading={createMutation.isPending}>Record Damage</Button>
                </div>
            </Modal>
        </div>
    );
}