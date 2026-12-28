import { useState, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Eye, Plus, Edit, Trash2, Award, Search, X } from 'lucide-react';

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
import { brandFormSchema } from '../features/products/productSchemas';
import { useAuthStore } from '../store/authStore';

export default function BrandsPage() {
    const { user } = useAuthStore();
    const canManage = ['admin', 'manager'].includes(user?.role);
    const qc = useQueryClient();

    const [isFormOpen, setIsFormOpen] = useState(false);
    const [isView, setIsView] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deleting, setDeleting] = useState(null);
    const [filters, setFilters] = useState({ search: '', type: '', status: '' });

    const { data, isLoading } = useQuery({
        queryKey: ['brands'],
        queryFn: () => productsApi.listBrands(),
    });

    const createMutation = useMutation({
        mutationFn: productsApi.createBrand,
        onSuccess: () => { qc.invalidateQueries({ queryKey: ['brands'] }); toast.success('Brand created'); },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to create'),
    });

    const updateMutation = useMutation({
        mutationFn: ({ id, data }) => productsApi.updateBrand(id, data),
        onSuccess: () => { qc.invalidateQueries({ queryKey: ['brands'] }); toast.success('Brand updated'); },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to update'),
    });

    const deleteMutation = useMutation({
        mutationFn: productsApi.deleteBrand,
        onSuccess: () => { qc.invalidateQueries({ queryKey: ['brands'] }); toast.success('Brand deleted'); },
        onError: (err) => toast.error(err.response?.data?.message || 'Failed to delete'),
    });

    const {
        register,
        handleSubmit,
        reset,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(brandFormSchema),
        defaultValues: { isOwnBrand: true, isActive: true },
    });

    const openForm = (brand = null, viewMode = false) => {
        setIsView(viewMode);
        setEditing(brand);
        if (brand) {
            reset({
                name: brand.name,
                description: brand.description || '',
                isOwnBrand: brand.isOwnBrand,
                isActive: brand.isActive,
            });
        } else {
            reset({ name: '', description: '', isOwnBrand: true, isActive: true });
        }
        setIsFormOpen(true);
    };

    const onSubmit = async (formData) => {
        try {
            if (editing) {
                await updateMutation.mutateAsync({ id: editing._id, data: formData });
            } else {
                await createMutation.mutateAsync(formData);
            }
            setIsFormOpen(false); setEditing(null); setIsView(false);
        } catch { }
    };

    const brands = data?.data || [];

    const filteredBrands = useMemo(() => {
        const q = filters.search.trim().toLowerCase();
        return brands.filter((b) => {
            if (q) {
                const nameMatch = b.name?.toLowerCase().includes(q);
                const descMatch = b.description?.toLowerCase().includes(q);
                if (!nameMatch && !descMatch) return false;
            }
            if (filters.type === 'own' && !b.isOwnBrand) return false;
            if (filters.type === 'third_party' && b.isOwnBrand) return false;
            if (filters.status === 'active' && !b.isActive) return false;
            if (filters.status === 'inactive' && b.isActive) return false;
            return true;
        });
    }, [brands, filters]);

    const hasActiveFilters = Boolean(filters.search || filters.type || filters.status);

    const activeCount = brands.filter((b) => b.isActive).length;
    const ownBrandCount = brands.filter((b) => b.isOwnBrand).length;
    const thirdPartyCount = brands.filter((b) => !b.isOwnBrand).length;

    const columns = [
        { key: 'name', label: 'Name', render: (r) => <span className="text-[15px] text-gray-900">{r.name}</span> },
        {
            key: 'isOwnBrand',
            label: 'Type',
            render: (r) => <Badge variant={r.isOwnBrand ? 'primary' : 'default'}>{r.isOwnBrand ? 'Own Brand' : 'Third-Party'}</Badge>,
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
                        <button type="button" onClick={() => openForm(r)} className="p-1.5 text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded transition" title="Edit">
                            <Edit size={16} />
                        </button>
                        <button type="button" onClick={() => setDeleting(r)} className="p-1.5 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded transition" title="Delete">
                            <Trash2 size={16} />
                        </button>
                    </div>
                ),
        },
    ];

    const exportSubtitleParts = [
        filters.type === 'own' ? 'Type: Own Brand' : filters.type === 'third_party' ? 'Type: Third-Party' : 'All Types',
        filters.status ? `Status: ${filters.status}` : 'All Statuses',
        filters.search ? `Search: "${filters.search}"` : null,
    ].filter(Boolean);

    const exportSummary = [
        { label: 'Total Brands', value: brands.length },
        { label: 'Showing Brands', value: filteredBrands.length },
        { label: 'Own Brands', value: filteredBrands.filter((b) => b.isOwnBrand).length },
        { label: 'Third-Party', value: filteredBrands.filter((b) => !b.isOwnBrand).length },
    ];

    const exportSections = [{
        title: 'Brands',
        headers: ['Brand Name', 'Type', 'Description', 'Status'],
        rows: filteredBrands.map((r) => [
            r.name || '',
            r.isOwnBrand ? 'Own Brand' : 'Third-Party',
            r.description || '',
            r.isActive ? 'Active' : 'Inactive',
        ]),
    }];

    return (
        <div>
            <PageHeader
                title="Brands"
                description="Manage product brands"
                actions={
                    <>
                        <ReportExportButtons
                            title="Brands Report"
                            subtitle={exportSubtitleParts.join(' | ')}
                            filename="brands-report"
                            summary={exportSummary}
                            sections={exportSections}
                            disabled={filteredBrands.length === 0}
                        />
                        {canManage && (
                            <Button variant="primary" onClick={() => openForm()}>
                                <Plus size={16} className="mr-1.5" />Add Brand
                            </Button>
                        )}
                    </>
                }
            />

            {/* Overview boxes */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
                <div className="border rounded-lg p-3.5 bg-blue-50 text-blue-700 border-blue-200 min-w-0">
                    <p className="text-xs font-medium">Total Brands</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{brands.length}</p>
                    <p className="text-xs opacity-75 mt-0.5">All records</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-green-50 text-green-700 border-green-200 min-w-0">
                    <p className="text-xs font-medium">Active</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{activeCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">{brands.length - activeCount} inactive</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-indigo-50 text-indigo-700 border-indigo-200 min-w-0">
                    <p className="text-xs font-medium">Own Brands</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{ownBrandCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">Manufactured in-house</p>
                </div>
                <div className="border rounded-lg p-3.5 bg-yellow-50 text-yellow-700 border-yellow-200 min-w-0">
                    <p className="text-xs font-medium">Third-Party</p>
                    <p className="text-lg sm:text-xl font-bold tabular-nums mt-0.5 truncate">{thirdPartyCount}</p>
                    <p className="text-xs opacity-75 mt-0.5">External brands</p>
                </div>
            </div>

            <Card>
                <div className="p-4 border-b border-gray-200 flex flex-wrap gap-3 items-center">
                    <div className="relative flex-1 min-w-[200px]">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search by brand name or description..."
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
                                { value: 'own', label: 'Own Brand' },
                                { value: 'third_party', label: 'Third-Party' },
                            ]}
                            value={filters.type}
                            onChange={(e) => setFilters((f) => ({ ...f, type: e.target.value }))}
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
                            onClick={() => setFilters({ search: '', type: '', status: '' })}
                        >
                            <X size={14} className="mr-1" /> Reset
                        </Button>
                    )}
                </div>

                {isLoading ? (
                    <div className="py-16 text-center text-gray-500">Loading...</div>
                ) : filteredBrands.length === 0 ? (
                    <EmptyState
                        icon={Award}
                        title={hasActiveFilters ? 'No matching brands' : 'No brands yet'}
                        description={hasActiveFilters ? 'Try adjusting or resetting your filters' : 'Add brands to classify your products'}
                        action={
                            hasActiveFilters ? (
                                <Button variant="outline" onClick={() => setFilters({ search: '', type: '', status: '' })}>
                                    Reset Filters
                                </Button>
                            ) : (
                                canManage && (
                                    <Button variant="primary" onClick={() => openForm()}>
                                        <Plus size={16} className="mr-1.5" />Add Brand
                                    </Button>
                                )
                            )
                        }
                    />
                ) : (
                    <Table columns={columns} data={filteredBrands} />
                )}
            </Card>

            <Modal
                isOpen={isFormOpen}
                onClose={() => { setIsFormOpen(false); setEditing(null); setIsView(false); }}
                title={isView ? 'View Brand' : editing ? 'Edit Brand' : 'New Brand'}
                size="md"
            >
                <form onSubmit={handleSubmit(onSubmit)}>
                    <div className="p-6 space-y-4">
                        <Input disabled={isView} label="Name" required error={errors.name?.message} {...register('name')} />
                        <Textarea disabled={isView} label="Description" rows={2} error={errors.description?.message} {...register('description')} />
                        <div className="flex items-center gap-4">
                            <div className="flex items-center gap-2">
                                <input type="checkbox" disabled={isView} id="isOwnBrand" {...register('isOwnBrand')} />
                                <label htmlFor="isOwnBrand" className="text-sm text-gray-700">Own brand (we manufacture)</label>
                            </div>
                            <div className="flex items-center gap-2">
                                <input type="checkbox" disabled={isView} id="isActiveB" {...register('isActive')} />
                                <label htmlFor="isActiveB" className="text-sm text-gray-700">Active</label>
                            </div>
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
                onConfirm={async () => { await deleteMutation.mutateAsync(deleting._id); setDeleting(null); }}
                title="Delete Brand"
                message={`Delete brand "${deleting?.name}"?`}
                loading={deleteMutation.isPending}
            />
        </div>
    );
}