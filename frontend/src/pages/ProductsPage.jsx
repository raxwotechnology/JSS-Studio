import { useState } from 'react';
import {
    Eye, Plus, Search, Edit, Trash2, Package,
    FileSpreadsheet, FileText, Upload, Edit3, X, Gift,
} from 'lucide-react';
import toast from 'react-hot-toast';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Pagination from '../components/ui/Pagination';
import EmptyState from '../components/ui/EmptyState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import ProductFormModal from '../features/products/ProductFormModal';
import PackageFormModal from '../features/products/PackageFormModal';
import { isPackage, packageParts } from '../features/products/packages';
import ProductImportModal from '../features/products/ProductImportModal';
import ProductBulkEditModal from '../features/products/ProductBulkEditModal';
import { useProducts, useCategories, useBrands, useDeleteProduct } from '../features/products/useProducts';
import { useSuppliers } from '../features/suppliers/useSuppliers';
import { productsApi } from '../features/products/productsApi';
import { useCompanySettings } from '../features/settings/useSettings';
import { companyPhones } from '../utils/companyPhones';
import { exportReportToExcel, exportReportToPdf } from '../utils/reportExport';
import { useAuthStore } from '../store/authStore';

const statusVariant = {
    active: 'success',
    inactive: 'default',
    draft: 'warning',
    discontinued: 'danger',
};

export default function ProductsPage() {
    const { user } = useAuthStore();
    const canManage = ['admin', 'manager'].includes(user?.role);

    const [filters, setFilters] = useState({
        search: '',
        categoryId: '',
        brandId: '',
        supplierId: '',
        status: '',
        type: '',
        page: 1,
        limit: 10,
    });
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [isView, setIsView] = useState(false);
    const [editingProduct, setEditingProduct] = useState(null);
    const [deletingProduct, setDeletingProduct] = useState(null);
    const [exportingType, setExportingType] = useState(null); // 'excel' | 'pdf' | null
    const [isImportOpen, setIsImportOpen] = useState(false);
    const [isBulkEditOpen, setIsBulkEditOpen] = useState(false);
    const [bulkEditProducts, setBulkEditProducts] = useState([]);
    const [selectedIds, setSelectedIds] = useState([]);
    const [packageForm, setPackageForm] = useState(null); // { product, initialIds, readOnly }

    const { data, isLoading, isFetching } = useProducts(filters);
    const { data: categoriesData } = useCategories();
    const { data: brandsData } = useBrands();
    const { data: suppliersData } = useSuppliers({ limit: 500 });
    const { data: settingsRes } = useCompanySettings();
    const deleteProduct = useDeleteProduct();

    const products = data?.data || [];
    const total = data?.total || 0;
    const totalPages = data?.totalPages || 1;

    const categoryOptions = (categoriesData?.data || []).map((c) => ({
        value: c._id,
        label: c.name,
    }));
    const brandOptions = (brandsData?.data || []).map((b) => ({
        value: b._id,
        label: b.name,
    }));
    const supplierOptions = (suppliersData?.data || []).map((s) => ({
        value: s._id,
        label: s.displayName || s.companyName || 'Unnamed',
    }));

    const hasActiveFilters = Boolean(
        filters.search || filters.categoryId || filters.brandId || filters.supplierId || filters.status || filters.type
    );

    const activeOnPage = products.filter((p) => p.status === 'active').length;
    const callPriceOnPage = products.filter((p) => (p.callPrice || 0) > 0).length;
    const avgSellPrice = products.length > 0
        ? products.reduce((sum, p) => sum + (Number(p.basePrice) || 0), 0) / products.length
        : 0;

    const formatPrice = (price) => {
        return new Intl.NumberFormat('en-LK', {
            style: 'currency',
            currency: 'LKR',
            minimumFractionDigits: 2,
        }).format(price || 0);
    };

    const allVisibleSelected =
        products.length > 0 && products.every((p) => selectedIds.includes(p._id));

    const toggleSelectAll = () => {
        if (allVisibleSelected) {
            const visibleSet = new Set(products.map((p) => p._id));
            setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
        } else {
            setSelectedIds((prev) => [...new Set([...prev, ...products.map((p) => p._id)])]);
        }
    };

    const toggleSelectOne = (id) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
        );
    };

    const openBulkEdit = (customList = null) => {
        if (Array.isArray(customList) && customList.length > 0) {
            setBulkEditProducts(customList);
            setIsBulkEditOpen(true);
            return;
        }
        const selected = products.filter((p) => selectedIds.includes(p._id));
        const targets = selected.length > 0 ? selected : products;
        if (targets.length === 0) {
            toast.error('No products available to edit');
            return;
        }
        setBulkEditProducts(targets);
        setIsBulkEditOpen(true);
    };

    const columns = [
        ...(canManage
            ? [
                  {
                      key: 'select',
                      width: '44px',
                      label: (
                          <input
                              type="checkbox"
                              checked={allVisibleSelected}
                              onChange={toggleSelectAll}
                              className="w-4 h-4 rounded border-gray-300 text-[#0F2744] focus:ring-[#0F2744] cursor-pointer"
                              aria-label="Select all products"
                          />
                      ),
                      render: (row) => (
                          <input
                              type="checkbox"
                              checked={selectedIds.includes(row._id)}
                              onChange={() => toggleSelectOne(row._id)}
                              onClick={(e) => e.stopPropagation()}
                              className="w-4 h-4 rounded border-gray-300 text-[#0F2744] focus:ring-[#0F2744] cursor-pointer"
                              aria-label={`Select ${row.name}`}
                          />
                      ),
                  },
              ]
            : []),
        {
            key: 'productCode',
            label: 'Code',
            width: '110px',
            render: (row) => <span className="text-xs font-medium text-gray-700 tabular-nums whitespace-nowrap">{row.productCode}</span>,
        },
        {
            key: 'name',
            label: 'Product',
            render: (row) => (
                <div>
                    {isPackage(row) ? (
                        <>
                            <p className="font-bold text-[#0F2744] flex flex-wrap items-center gap-1.5">
                                {row.name}
                                <span className="inline-flex items-center gap-1 rounded bg-amber-300 text-[#0F2744] text-[10px] font-extrabold uppercase px-1.5 py-0.5">
                                    <Gift size={10} /> Package
                                </span>
                            </p>
                            <p className="text-xs text-gray-500">
                                {packageParts(row).map((p) => `${p.quantity} × ${p.name}`).join(', ')}
                            </p>
                        </>
                    ) : (
                        <p className="font-medium text-gray-900">{row.name}</p>
                    )}
                    {row.sku && <p className="text-xs text-gray-500">SKU: {row.sku}</p>}
                </div>
            ),
        },
        {
            key: 'categoryId',
            label: 'Category',
            render: (row) => row.categoryId?.name || '—',
        },
        {
            key: 'brandId',
            label: 'Brand',
            render: (row) => row.brandId?.name || '—',
        },
        {
            key: 'supplierId',
            label: 'Supplier',
            render: (row) => row.supplierId?.displayName || '—',
        },
        {
            key: 'purchasePrice',
            label: 'Purchase Price',
            render: (row) => <span className="font-medium">{formatPrice(row.purchasePrice || row.costs?.standardCost)}</span>,
        },
        {
            key: 'basePrice',
            label: 'Sell Price',
            render: (row) => <span className="font-medium text-primary-600">{formatPrice(row.basePrice)}</span>,
        },
        {
            key: 'callPrice',
            label: 'Call Price',
            render: (row) => row.callPrice > 0 ? (
                <div className="flex flex-col">
                    <span className="font-medium text-amber-700">{formatPrice(row.callPrice)}</span>
                    {row.callPriceUpdatedAt && (
                        <span className="text-[10px] text-gray-500 mt-0.5 whitespace-nowrap" title="Call Price Last Updated">
                            {new Date(row.callPriceUpdatedAt).toLocaleString()}
                        </span>
                    )}
                </div>
            ) : (
                <span className="text-gray-400 text-xs">—</span>
            ),
        },
        {
            key: 'profit',
            label: 'Profit (%)',
            render: (row) => {
                const cost = row.costs?.standardCost || 0;
                const price = row.basePrice || 0;
                if (cost <= 0) return <span className="text-gray-400">—</span>;
                const profit = ((price - cost) / cost * 100).toFixed(1);
                return (
                    <span className={`font-semibold ${+profit > 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {profit}%
                    </span>
                );
            },
        },
        {
            key: 'status',
            label: 'Status',
            render: (row) => <Badge variant={statusVariant[row.status]}>{row.status}</Badge>,
        },
        {
            key: 'actions',
            label: 'Actions',
            width: '120px',
            render: (row) => (
                <div className="flex gap-1">
                    {canManage && (
                        <>
                            <button onClick={(e) => { e.stopPropagation(); openProduct(row, true); }} className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition" title="View"><Eye size={16} /></button>
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    openProduct(row);
                                }}
                                className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded transition"
                                title="Edit"
                            >
                                <Edit size={16} />
                            </button>
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setDeletingProduct(row);
                                }}
                                className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition"
                                title="Delete"
                            >
                                <Trash2 size={16} />
                            </button>
                        </>
                    )}
                </div>
            ),
        },
    ];

    const handleDelete = async () => {
        if (!deletingProduct) return;
        await deleteProduct.mutateAsync(deletingProduct._id);
        setDeletingProduct(null);
    };

    const openProduct = (row, view = false) => {
        if (isPackage(row)) {
            setPackageForm({ product: row, readOnly: view });
            return;
        }
        setEditingProduct(row);
        setIsView(view);
        setIsFormOpen(true);
    };

    const handleClose = () => {
        setIsFormOpen(false);
        setEditingProduct(null); setIsView(false);
    };

    const handleExport = async (type) => {
        setExportingType(type);
        try {
            const res = await productsApi.list({
                search: filters.search || undefined,
                categoryId: filters.categoryId || undefined,
                brandId: filters.brandId || undefined,
                supplierId: filters.supplierId || undefined,
                status: filters.status || undefined,
                type: filters.type || undefined,
                page: 1,
                limit: 10000,
            });
            const exportItems = res?.data || [];
            if (exportItems.length === 0) {
                toast.error('No products to export');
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

            const selectedCat = categoryOptions.find((c) => c.value === filters.categoryId)?.label || 'All Categories';
            const selectedBrand = brandOptions.find((b) => b.value === filters.brandId)?.label;
            const selectedSupplier = supplierOptions.find((sp) => sp.value === filters.supplierId)?.label;
            const subtitleParts = [selectedCat];
            if (selectedBrand) subtitleParts.push(`Brand: ${selectedBrand}`);
            if (selectedSupplier) subtitleParts.push(`Supplier: ${selectedSupplier}`);
            if (filters.status) subtitleParts.push(`Status: ${filters.status}`);
            if (filters.search) subtitleParts.push(`Search: "${filters.search}"`);
            const subtitle = subtitleParts.join(' • ');

            const activeCount = exportItems.filter((p) => p.status === 'active').length;
            const withCallPriceCount = exportItems.filter((p) => (p.callPrice || 0) > 0).length;
            const totalSellValue = exportItems.reduce((sum, p) => sum + (Number(p.basePrice) || 0), 0);

            const summary = [
                { label: 'Total Products', value: exportItems.length },
                { label: 'Active Products', value: activeCount },
                { label: 'With Call Price', value: withCallPriceCount },
                { label: 'Avg. Sell Price', value: formatPrice(totalSellValue / exportItems.length) },
            ];

            const headers = [
                'Code',
                'Product Name',
                'SKU',
                'Category',
                'Brand',
                'Supplier',
                'Purchase Price (LKR)',
                'Sell Price (LKR)',
                'Call Price (LKR)',
                'Profit (%)',
                'Status',
            ];

            const rows = exportItems.map((r) => {
                const purchasePrice = Number(r.purchasePrice || r.costs?.standardCost || 0);
                const sellPrice = Number(r.basePrice || 0);
                const callPrice = Number(r.callPrice || 0);
                const cost = Number(r.costs?.standardCost || r.purchasePrice || 0);
                const profit = cost > 0 ? `${(((sellPrice - cost) / cost) * 100).toFixed(1)}%` : '—';
                return [
                    r.productCode || '',
                    r.name || '',
                    r.sku || '—',
                    r.categoryId?.name || '—',
                    r.brandId?.name || '—',
                    r.supplierId?.displayName || '—',
                    purchasePrice > 0 ? purchasePrice.toFixed(2) : '0.00',
                    sellPrice.toFixed(2),
                    callPrice > 0 ? callPrice.toFixed(2) : '—',
                    profit,
                    r.status || '',
                ];
            });

            if (type === 'excel') {
                await exportReportToExcel({
                    title: 'Product Catalog Report',
                    subtitle,
                    filename: 'products-report',
                    companyName: company.name,
                    summary,
                    sheets: [{ name: 'Products', headers, rows }],
                });
                toast.success('Excel report downloaded');
            } else {
                const saved = await exportReportToPdf({
                    title: 'Product Catalog Report',
                    subtitle,
                    filename: 'products-report',
                    company,
                    summary,
                    sections: [{ title: 'Product Catalog', headers, rows }],
                    orientation: 'landscape',
                });
                if (saved) toast.success('PDF report downloaded');
            }
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to export products');
        } finally {
            setExportingType(null);
        }
    };

    return (
        <div>
            <PageHeader
                title="Products"
                description="Manage your product catalog"
                actions={
                    <div className="flex flex-wrap gap-2">
                        {canManage && (
                            <>
                                <Button
                                    variant="outline"
                                    onClick={() => setIsImportOpen(true)}
                                    className="border-[#EA6A12]/50 text-[#EA6A12] hover:bg-orange-50"
                                >
                                    <Upload size={16} className="mr-1.5" /> Import Excel
                                </Button>
                                <Button
                                    variant="outline"
                                    onClick={() => openBulkEdit()}
                                    disabled={products.length === 0}
                                    className="border-[#0F2744]/30 text-[#0F2744] hover:bg-[#0F2744]/5"
                                >
                                    <Edit3 size={16} className="mr-1.5" />
                                    Bulk Edit{selectedIds.length > 0 ? ` (${selectedIds.length})` : ''}
                                </Button>
                            </>
                        )}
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
                        {canManage && (
                            <>
                                <Button
                                    variant="outline"
                                    onClick={() => setPackageForm({ initialIds: selectedIds })}
                                    className="!border-amber-400 !bg-amber-300 !text-[#0F2744] font-bold hover:!bg-amber-400"
                                >
                                    <Gift size={16} className="mr-1.5" /> Create Package
                                </Button>
                                <Button variant="primary" onClick={() => setIsFormOpen(true)}>
                                    <Plus size={16} className="mr-1.5" />
                                    Add Product
                                </Button>
                            </>
                        )}
                    </div>
                }
            />

            {/* Overview boxes */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total Products</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{total}</p>
                    <p className="text-xs opacity-75 mt-0.5">Matching filter</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Active</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{activeOnPage}</p>
                    <p className="text-xs opacity-75 mt-0.5">On this page</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 min-w-0">
                    <p className="text-xs font-medium">With Call Price</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{callPriceOnPage}</p>
                    <p className="text-xs opacity-75 mt-0.5">On this page</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                    <p className="text-xs font-medium">Avg. Sell Price</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate" title={formatPrice(avgSellPrice)}>
                        {formatPrice(avgSellPrice)}
                    </p>
                    <p className="text-xs opacity-75 mt-0.5">Shown products</p>
                </div>
            </div>

            <Card>
                {/* Filters */}
                <div className="p-4 border-b border-gray-200 flex flex-wrap gap-3 items-center">
                    <div className="relative flex-1 min-w-[200px]">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search by name, SKU, code..."
                            className="w-full h-[40px] pl-9 pr-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 text-[13px]"
                            value={filters.search}
                            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-44">
                        <Select
                            placeholder="All Categories"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={categoryOptions}
                            value={filters.categoryId}
                            onChange={(e) => setFilters((f) => ({ ...f, categoryId: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-40">
                        <Select
                            placeholder="All Brands"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={brandOptions}
                            value={filters.brandId}
                            onChange={(e) => setFilters((f) => ({ ...f, brandId: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-44">
                        <Select
                            placeholder="All Suppliers"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={supplierOptions}
                            value={filters.supplierId}
                            onChange={(e) => setFilters((f) => ({ ...f, supplierId: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-36">
                        <Select
                            placeholder="All Statuses"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={[
                                { value: 'active', label: 'Active' },
                                { value: 'inactive', label: 'Inactive' },
                                { value: 'draft', label: 'Draft' },
                                { value: 'discontinued', label: 'Discontinued' },
                            ]}
                            value={filters.status}
                            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
                        />
                    </div>
                    <div className="w-40">
                        <Select
                            placeholder="All Types"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={[{ value: 'bundle', label: 'Packages only' }]}
                            value={filters.type}
                            onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value, page: 1 }))}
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
                                    categoryId: '',
                                    brandId: '',
                                    supplierId: '',
                                    status: '',
                                    type: '',
                                    page: 1,
                                }))
                            }
                        >
                            <X size={14} className="mr-1" /> Reset
                        </Button>
                    )}
                </div>

                {/* Bulk Selection Bar */}
                {canManage && selectedIds.length > 0 && (
                    <div className="px-4 py-2.5 bg-blue-50/80 border-b border-blue-200 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#0F2744]">
                            {selectedIds.length} product(s) selected
                        </span>
                        <div className="flex items-center gap-2">
                            <Button
                                size="sm"
                                variant="primary"
                                onClick={() => openBulkEdit()}
                                className="bg-[#0F2744] hover:bg-[#16365e] text-white"
                            >
                                <Edit3 size={14} className="mr-1" /> Bulk Edit Selected
                            </Button>
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setPackageForm({ initialIds: selectedIds })}
                                className="!border-amber-400 !bg-amber-300 !text-[#0F2744] font-bold hover:!bg-amber-400"
                            >
                                <Gift size={14} className="mr-1" /> Make Package
                            </Button>
                            <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setSelectedIds([])}
                            >
                                <X size={14} className="mr-1" /> Clear
                            </Button>
                        </div>
                    </div>
                )}

                {/* Table / Empty / Loading */}
                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading products...</div>
                ) : products.length === 0 ? (
                    <EmptyState
                        icon={Package}
                        title="No products found"
                        description={
                            filters.search || filters.categoryId || filters.status
                                ? 'Try adjusting your filters'
                                : 'Get started by adding your first product'
                        }
                        action={
                            canManage && !filters.search && (
                                <Button variant="primary" onClick={() => setIsFormOpen(true)}>
                                    <Plus size={16} className="mr-1.5" />
                                    Add Product
                                </Button>
                            )
                        }
                    />
                ) : (
                    <>
                        <Table columns={columns} data={products} />
                        <Pagination
                            page={filters.page}
                            totalPages={totalPages}
                            total={total}
                            onPageChange={(p) => setFilters((f) => ({ ...f, page: p }))}
                        />
                    </>
                )}

                {isFetching && !isLoading && (
                    <div className="absolute inset-0 bg-white/30 pointer-events-none" />
                )}
            </Card>

            <ProductFormModal
                isOpen={isFormOpen}
                onClose={handleClose}
                product={editingProduct}
            />

            <PackageFormModal
                isOpen={!!packageForm}
                onClose={() => setPackageForm(null)}
                onSaved={() => setSelectedIds([])}
                product={packageForm?.product}
                initialIds={packageForm?.initialIds}
                readOnly={packageForm?.readOnly}
            />

            <ProductImportModal
                isOpen={isImportOpen}
                onClose={() => setIsImportOpen(false)}
                onImportedBulkEdit={(importedProducts) => openBulkEdit(importedProducts)}
            />

            <ProductBulkEditModal
                isOpen={isBulkEditOpen}
                onClose={() => {
                    setIsBulkEditOpen(false);
                    setBulkEditProducts([]);
                    setSelectedIds([]);
                }}
                products={bulkEditProducts}
            />

            <ConfirmDialog
                isOpen={!!deletingProduct}
                onClose={() => setDeletingProduct(null)}
                onConfirm={handleDelete}
                title="Delete Product"
                message={`Are you sure you want to delete "${deletingProduct?.name}"? This action soft-deletes the product but can be restored by an admin.`}
                confirmText="Delete"
                variant="danger"
                loading={deleteProduct.isPending}
            />
        </div>
    );
}