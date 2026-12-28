import { useState, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Eye, Plus, Edit, Trash2, FolderTree, Search, X } from 'lucide-react';

import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import Input from '../components/ui/Input';
import Select from '../components/ui/Select';
import Textarea from '../components/ui/Textarea';
import Table from '../components/ui/Table';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import ReportExportButtons from '../components/reports/ReportExportButtons';
import { productsApi } from '../features/products/productsApi';
import { categoryFormSchema } from '../features/products/productSchemas';
import { useAuthStore } from '../store/authStore';

export default function CategoriesPage() {
    const { user } = useAuthStore();
    const canManage = ['admin', 'manager'].includes(user?.role);
    const qc = useQueryClient();

    const [isFormOpen, setIsFormOpen] = useState(false);
    const [isView, setIsView] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [filters, setFilters] = useState({ search: '', type: '', status: '', parent: '' });

    const { data, isLoading } = useQuery({
        queryKey: ['categories', 'all'],
        queryFn: () => productsApi.listCategories(),
    });

    const createMutation = useMutation({
        mutationFn: productsApi.createCategory,
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['categories'] });
            toast.success('Category created');
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to create'),
    });

    const updateMutation = useMutation({
        mutationFn: ({ id, data }) => productsApi.updateCategory(id, data),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['categories'] });
            toast.success('Category updated');
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to update'),
    });

    const deleteMutation = useMutation({
        mutationFn: productsApi.deleteCategory,
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['categories'] });
            toast.success('Category deleted');
        },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to delete'),
    });

    const {
        register,
        handleSubmit,
        reset,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(categoryFormSchema),
        defaultValues: { type: 'product', isActive: true },
    });

    const openForm = (category = null, viewMode = false) => {
        setIsView(viewMode);
        setEditing(category);
        if (category) {
            reset({
                name: category.name,
                description: category.description || '',
                parentCategory: category.parentCategory?._id || '',
                type: category.type,
                isActive: category.isActive,
            });
        } else {
            reset({ name: '', description: '', parentCategory: '', type: 'product', isActive: true });
        }
        setIsFormOpen(true);
    };

    const onSubmit = async (formData) => {
        const payload = {
            ...formData,
            parentCategory: formData.parentCategory || null,
            description: formData.description || undefined,
        };
        try {
            if (editing) {
                await updateMutation.mutateAsync({ id: editing._id, data: payload });
            } else {
                await createMutation.mutateAsync(payload);
            }
            setIsFormOpen(false); setEditing(null); setIsView(false);
        } catch { }
    };

    const handleDelete = async () => {
        await deleteMutation.mutateAsync(deleting._id);
        setDeleting(null);
    };

    const categories = data?.data || [];
    const parentOptions = categories
        .filter((c) => c._id !== editing?._id) // prevent self-parent
        .map((c) => ({ value: c._id, label: c.name }));

    const parentFilterOptions = useMemo(() => {
        const parents = categories.map((c) => ({ value: c._id, label: c.name }));
        return [{ value: 'top_level', label: 'Top Level Only' }, ...parents];
    }, [categories]);

    const filteredCategories = useMemo(() => {
        const q = filters.search.trim().toLowerCase();
        return categories.filter((c) => {
            if (q) {
                const nameMatch = c.name?.toLowerCase().includes(q);
                const descMatch = c.description?.toLowerCase().includes(q);
                const parentMatch = c.parentCategory?.name?.toLowerCase().includes(q);
                if (!nameMatch && !descMatch && !parentMatch) return false;
            }
            if (filters.type && c.type !== filters.type) return false;
            if (filters.status === 'active' && !c.isActive) return false;
            if (filters.status === 'inactive' && c.isActive) return false;
            if (filters.parent === 'top_level' && c.parentCategory) return false;
            if (filters.parent && filters.parent !== 'top_level' && (c.parentCategory?._id || c.parentCategory) !== filters.parent) return false;
            return true;
        });
    }, [categories, filters]);

    const hasActiveFilters = Boolean(filters.search || filters.type || filters.status || filters.parent);

    const activeCount = categories.filter((c) => c.isActive).length;
    const productCount = categories.filter((c) => c.type === 'product' || c.type === 'both').length;
    const rawMaterialCount = categories.filter((c) => c.type === 'raw_material' || c.type === 'both').length;

    const typeLabel = {
        product: 'Product',
        raw_material: 'Raw Material',
        both: 'Both',
    };
    const typeVariant = {
        product: 'info',
        raw_material: 'warning',
        both: 'default',
    };

    const columns = [
        { key: 'name', label: 'Name', render: (r) => <span className="text-[15px] text-gray-900">{r.name}</span> },
        { key: 'parentCategory', label: 'Parent', render: (r) => r.parentCategory?.name || '—' },
        {
            key: 'type',
            label: 'Type',
            render: (r) => <Badge variant={typeVariant[r.type] || 'default'}>{typeLabel[r.type] || r.type}</Badge>,
        },
        {
            key: 'isActive',
            label: 'Active',
            render: (r) => <Badge variant={r.isActive ? 'success' : 'default'}>{r.isActive ? 'Yes' : 'No'}</Badge>,
        },
        {
            key: 'actions',
            label: 'Actions',
            width: '120px',
            render: (r) =>
                canManage && (
                    <div className="flex gap-1">
                        <button type="button" onClick={() => openForm(r, true)} className="p-1.5 text-gray-500 hover:text-blue-600 hover:bg-blue-50 rounded transition" title="View"><Eye size={16} /></button>
                        <button
                            type="button"
                            onClick={() => openForm(r)}
                            className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded transition"
                            title="Edit"
                        >
                            <Edit size={16} />
                        </button>
                        <button
                            type="button"
                            onClick={() => setDeleting(r)}
                            className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition"
                            title="Delete"
                        >
                            <Trash2 size={16} />
                        </button>
                    </div>
                ),
        },
    ];

    const exportSubtitleParts = [
        filters.type ? `Type: ${typeLabel[filters.type] || filters.type}` : 'All Types',
        filters.status ? `Status: ${filters.status}` : 'All Statuses',
        filters.parent
            ? `Parent: ${parentFilterOptions.find((o) => o.value === filters.parent)?.label || filters.parent}`
            : null,
        filters.search ? `Search: "${filters.search}"` : null,
    ].filter(Boolean);

    const exportSummary = [
        { label: 'Total Categories', value: categories.length },
        { label: 'Showing Categories', value: filteredCategories.length },
        { label: 'Active', value: filteredCategories.filter((c) => c.isActive).length },
        { label: 'Inactive', value: filteredCategories.filter((c) => !c.isActive).length },
    ];

    const exportSections = [{
        title: 'Categories',
        headers: ['Category Name', 'Parent Category', 'Type', 'Description', 'Status'],
        rows: filteredCategories.map((r) => [
            r.name || '',
            r.parentCategory?.name || '—',
            typeLabel[r.type] || r.type || '',
            r.description || '',
            r.isActive ? 'Active' : 'Inactive',
        ]),
    }];

    return (
        <div>
            <PageHeader
                title="Categories"
                description="Organize products into categories"
                actions={
                    <>
                        <ReportExportButtons
                            title="Categories Report"
                            subtitle={exportSubtitleParts.join(' | ')}
                            filename="categories-report"
                            summary={exportSummary}
                            sections={exportSections}
                            disabled={filteredCategories.length === 0}
                        />
                        {canManage && (
                            <Button variant="primary" onClick={() => openForm()}>
                                <Plus size={16} className="mr-1.5" />
                                Add Category
                            </Button>
                        )}
                    </>
                }
            />

            {/* Overview boxes */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total Categories</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{categories.length}</p>
                    <p className="text-xs opacity-75 mt-0.5">All records</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Active</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{activeCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">{categories.length - activeCount} inactive</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                    <p className="text-xs font-medium">Product Categories</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{productCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">Includes both</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 min-w-0">
                    <p className="text-xs font-medium">Raw Material</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{rawMaterialCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">Includes both</p>
                </div>
            </div>

            <Card>
                <div className="p-4 border-b border-gray-200 flex flex-wrap gap-3 items-center">
                    <div className="relative flex-1 min-w-[200px]">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search by name, parent, or description..."
                            className="w-full h-[40px] pl-9 pr-3 border border-gray-300 rounded-lg text-[13px] focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500"
                            value={filters.search}
                            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                        />
                    </div>
                    <div className="w-40">
                        <Select
                            placeholder="All Types"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={[
                                { value: 'product', label: 'Product' },
                                { value: 'raw_material', label: 'Raw Material' },
                                { value: 'both', label: 'Both' },
                            ]}
                            value={filters.type}
                            onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value }))}
                        />
                    </div>
                    <div className="w-44">
                        <Select
                            placeholder="All Parents"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={parentFilterOptions}
                            value={filters.parent}
                            onChange={(e) => setFilters((f) => ({ ...f, parent: e.target.value }))}
                        />
                    </div>
                    <div className="w-36">
                        <Select
                            placeholder="All Statuses"
                            selectClassName="text-[13px] py-2 h-[40px]"
                            options={[
                                { value: 'active', label: 'Active' },
                                { value: 'inactive', label: 'Inactive' },
                            ]}
                            value={filters.status}
                            onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}
                        />
                    </div>
                    {hasActiveFilters && (
                        <Button
                            variant="outline"
                            className="h-[40px] text-[13px] shrink-0"
                            onClick={() => setFilters({ search: '', type: '', status: '', parent: '' })}
                        >
                            <X size={14} className="mr-1" /> Reset
                        </Button>
                    )}
                </div>

                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading...</div>
                ) : filteredCategories.length === 0 ? (
                    <EmptyState
                        icon={FolderTree}
                        title={hasActiveFilters ? 'No matching categories' : 'No categories yet'}
                        description={hasActiveFilters ? 'Try adjusting or resetting your filters' : 'Categories help organize your products'}
                        action={
                            hasActiveFilters ? (
                                <Button variant="outline" onClick={() => setFilters({ search: '', type: '', status: '', parent: '' })}>
                                    Reset Filters
                                </Button>
                            ) : (
                                canManage && (
                                    <Button variant="primary" onClick={() => openForm()}>
                                        <Plus size={16} className="mr-1.5" />Add Category
                                    </Button>
                                )
                            )
                        }
                    />
                ) : (
                    <Table columns={columns} data={filteredCategories} />
                )}
            </Card>

            <Modal
                isOpen={isFormOpen}
                onClose={() => { setIsFormOpen(false); setEditing(null); setIsView(false); }}
                title={isView ? 'View Category' : editing ? 'Edit Category' : 'New Category'}
                size="md"
            >
                <form onSubmit={handleSubmit(onSubmit)}>
                    <div className="p-6 space-y-4">
                        <Input disabled={isView} label="Name" required error={errors.name?.message} {...register('name')} />
                        <Select disabled={isView} 
                            label="Type"
                            required
                            error={errors.type?.message}
                            options={[
                                { value: 'product', label: 'Product' },
                                { value: 'raw_material', label: 'Raw Material' },
                                { value: 'both', label: 'Both' },
                            ]}
                            {...register('type')}
                        />
                        <Select disabled={isView} 
                            label="Parent Category (optional)"
                            options={parentOptions}
                            {...register('parentCategory')}
                        />
                        <Textarea disabled={isView} label="Description" rows={2} error={errors.description?.message} {...register('description')} />
                        <div className="flex items-center gap-2">
                            <input type="checkbox" disabled={isView} id="isActive" {...register('isActive')} />
                            <label htmlFor="isActive" className="text-sm text-gray-700">Active</label>
                        </div>
                    </div>
                    <div className="flex justify-end gap-2 px-6 py-4 border-t bg-gray-50">
                        <Button variant="outline" type="button" onClick={() => setIsFormOpen(false)}>Cancel</Button>
                        {!isView && (<Button type="submit" variant="primary" loading={createMutation.isPending || updateMutation.isPending}>
                            {editing ? 'Update' : 'Create'}
                        </Button>)}
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                onConfirm={handleDelete}
                title="Delete Category"
                message={`Delete "${deleting?.name}"? Products in this category will need to be reassigned.`}
                loading={deleteMutation.isPending}
            />
        </div>
    );
}