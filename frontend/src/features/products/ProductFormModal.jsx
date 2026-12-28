import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Package, DollarSign } from 'lucide-react';
import toast from 'react-hot-toast';

import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import SearchableSelect from '../../components/ui/SearchableSelect';
import { productFormSchema } from './productSchemas';
import {
    useCategories,
    useCreateCategory,
    useBrands,
    useUoms,
    useCreateProduct,
    useUpdateProduct,
} from './useProducts';
import { useSuppliers } from '../suppliers/useSuppliers';
import CategorySelectWithOther from './CategorySelectWithOther';
import { OTHER_CATEGORY_VALUE, resolveCategoryId } from './categoryHelpers';
import QuantityPriceFields from './QuantityPriceFields';
import { rowsToTiers, tiersToRows, validateQuantityRows } from './quantityPricing';

export default function ProductFormModal({ isOpen, onClose, product = null }) {
    const [otherCategoryName, setOtherCategoryName] = useState('');
    const [otherCategoryError, setOtherCategoryError] = useState('');
    const [quantityRows, setQuantityRows] = useState([]);
    const [quantityErrors, setQuantityErrors] = useState({});
    const isEdit = !!product;

    const { data: categoriesData } = useCategories();
    const createCategory = useCreateCategory();
    const { data: brandsData } = useBrands();
    const { data: suppliersData } = useSuppliers({ limit: 500 });
    const { data: uomsData } = useUoms();
    const createProduct = useCreateProduct();
    const updateProduct = useUpdateProduct();

    const {
        register,
        handleSubmit,
        reset,
        watch,
        setValue,
        formState: { errors },
    } = useForm({
        resolver: zodResolver(productFormSchema),
        defaultValues: {
            name: '',
            categoryId: '',
            brandId: '',
            supplierId: '',
            unitOfMeasure: '',
            sku: '',
            barcode: '',
            status: 'active',
            type: 'trading',
            productType: 'finished_good',
            productNature: 'single',
            buyingPrice: 0,
            profitPercentage: 0,
            basePrice: 0,
            callPrice: 0,
        },
    });

    useEffect(() => {
        if (isOpen && product) {
            const cost = product.costs?.standardCost || product.purchasePrice || 0;
            const sell = product.basePrice || 0;
            const profitPct = cost > 0 && sell ? +(((sell - cost) / cost) * 100).toFixed(2) : 0;
            reset({
                name: product.name || '',
                categoryId: product.categoryId?._id || product.categoryId || '',
                brandId: product.brandId?._id || product.brandId || '',
                supplierId: product.supplierId?._id || product.supplierId || '',
                unitOfMeasure: product.unitOfMeasure || '',
                sku: product.sku || '',
                barcode: product.barcode || '',
                status: product.status || 'active',
                type: product.type || 'trading',
                productType: product.productType || 'finished_good',
                productNature: product.productNature || 'single',
                buyingPrice: cost,
                profitPercentage: profitPct,
                basePrice: sell,
                callPrice: product.callPrice || 0,
            });
        } else if (isOpen && !product) {
            reset({
                name: '',
                categoryId: '',
                brandId: '',
                supplierId: '',
                unitOfMeasure: '',
                sku: '',
                barcode: '',
                status: 'active',
                type: 'trading',
                productType: 'finished_good',
                productNature: 'single',
                buyingPrice: 0,
                profitPercentage: 0,
                basePrice: 0,
                callPrice: 0,
            });
        }
        setOtherCategoryName('');
        setOtherCategoryError('');
        setQuantityRows(tiersToRows(product?.tierPricing));
        setQuantityErrors({});
    }, [isOpen, product, reset]);

    const unit = watch('unitOfMeasure');
    const wholeOnly = uomsData?.data?.find((u) => u.symbol === unit)?.type === 'count';

    const onSubmit = async (data) => {
        const rowErrors = validateQuantityRows(quantityRows, { wholeOnly, unit });
        setQuantityErrors(rowErrors);
        if (Object.keys(rowErrors).length > 0) {
            toast.error('Please check the quantity prices');
            return;
        }

        let resolvedCategoryId = data.categoryId;
        if (data.categoryId === OTHER_CATEGORY_VALUE) {
            if (!otherCategoryName.trim()) {
                setOtherCategoryError('Please enter a category name');
                return;
            }
            try {
                resolvedCategoryId = await resolveCategoryId({
                    categoryId: data.categoryId,
                    otherCategoryName,
                    categories: categoriesData?.data || [],
                    createCategoryAsync: createCategory.mutateAsync,
                });
            } catch {
                return;
            }
        }

        const purchasePrice = Number(data.buyingPrice) || 0;
        const sellPrice = Number(data.basePrice) || 0;
        const callPrice = Number(data.callPrice) || 0;

        const payload = {
            name: data.name.trim(),
            categoryId: resolvedCategoryId,
            brandId: data.brandId || (isEdit ? null : undefined),
            supplierId: data.supplierId || (isEdit ? null : undefined),
            unitOfMeasure: data.unitOfMeasure,
            sku: data.sku?.trim() || undefined,
            barcode: data.barcode?.trim() || undefined,
            status: data.status || 'active',
            type: product?.type || 'trading',
            productType: product?.productType || 'finished_good',
            productNature: product?.productNature || 'single',
            canBeSold: product?.canBeSold ?? true,
            canBePurchased: product?.canBePurchased ?? true,
            canBeManufactured: product?.canBeManufactured ?? false,
            basePrice: sellPrice,
            purchasePrice,
            callPrice: callPrice > 0 ? callPrice : 0,
            costs: {
                ...(product?.costs || {}),
                standardCost: purchasePrice,
            },
            tax: product?.tax || { taxable: false, taxRate: 0 },
            tierPricing: rowsToTiers(quantityRows, unit),
        };

        try {
            if (isEdit) {
                await updateProduct.mutateAsync({ id: product._id, data: payload });
            } else {
                await createProduct.mutateAsync(payload);
            }
            onClose();
        } catch {
            // Errors already toasted via hook
        }
    };

    const onInvalid = (formErrors) => {
        const firstErr = Object.values(formErrors).find((e) => e?.message);
        toast.error(firstErr?.message || 'Please fill in all required fields');
    };

    const brandOptions = (brandsData?.data || []).map((b) => ({
        value: b._id,
        label: b.name,
    }));
    const supplierOptions = (suppliersData?.data || []).map((s) => ({
        value: s._id,
        label:
            s.companyName && s.companyName !== s.displayName
                ? `${s.displayName} (${s.companyName})`
                : s.displayName,
    }));
    const uomOptions = (uomsData?.data || []).map((u) => ({
        value: u.symbol,
        label: `${u.name} (${u.symbol})`,
    }));

    const isLoading =
        createProduct.isPending || updateProduct.isPending || createCategory.isPending;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={isEdit ? `Edit Product — ${product?.productCode}` : 'Add New Product'}
            size="xl"
        >
            <form onSubmit={handleSubmit(onSubmit, onInvalid)} noValidate>
                <div className="p-6 space-y-6">
                    {/* Product Details */}
                    <div className="space-y-4">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5 border-b border-gray-100 pb-2">
                            <Package size={14} className="text-[#EA6A12]" /> Product Details
                        </h4>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="md:col-span-2">
                                <Input
                                    label="Product Name"
                                    required
                                    placeholder="e.g. Steel Hammer 16oz"
                                    error={errors.name?.message}
                                    {...register('name')}
                                />
                            </div>

                            <CategorySelectWithOther
                                label="Category"
                                required
                                categories={categoriesData?.data || []}
                                value={watch('categoryId') || ''}
                                onChange={(val) => {
                                    setValue('categoryId', val, { shouldValidate: true });
                                    setOtherCategoryError('');
                                }}
                                otherName={otherCategoryName}
                                onOtherNameChange={(val) => {
                                    setOtherCategoryName(val);
                                    if (otherCategoryError) setOtherCategoryError('');
                                }}
                                error={otherCategoryError || errors.categoryId?.message}
                            />

                            <SearchableSelect
                                label="Unit of Measure"
                                required
                                placeholder="Select unit..."
                                searchPlaceholder="Search unit..."
                                error={errors.unitOfMeasure?.message}
                                options={uomOptions}
                                value={watch('unitOfMeasure') || ''}
                                onChange={(val) => setValue('unitOfMeasure', val, { shouldValidate: true })}
                            />

                            <SearchableSelect
                                label="Brand"
                                placeholder="Select brand (optional)"
                                searchPlaceholder="Search brand..."
                                error={errors.brandId?.message}
                                options={brandOptions}
                                value={watch('brandId') || ''}
                                onChange={(val) => setValue('brandId', val, { shouldValidate: true })}
                            />

                            <SearchableSelect
                                label="Supplier"
                                placeholder="Select supplier (optional)"
                                searchPlaceholder="Search supplier..."
                                error={errors.supplierId?.message}
                                options={supplierOptions}
                                value={watch('supplierId') || ''}
                                onChange={(val) => setValue('supplierId', val, { shouldValidate: true })}
                            />

                            {unit && (
                                <QuantityPriceFields
                                    rows={quantityRows}
                                    onChange={(rows) => {
                                        setQuantityRows(rows);
                                        setQuantityErrors({});
                                    }}
                                    errors={quantityErrors}
                                    unit={unit}
                                    wholeOnly={wholeOnly}
                                    sellPrice={Number(watch('basePrice')) || 0}
                                />
                            )}

                            <Input
                                label="SKU (optional)"
                                placeholder="e.g. HAM-16OZ"
                                error={errors.sku?.message}
                                {...register('sku')}
                            />

                            <Input
                                label="Barcode (optional)"
                                placeholder="Scan or enter barcode"
                                error={errors.barcode?.message}
                                {...register('barcode')}
                            />

                            <Select
                                label="Status"
                                required
                                error={errors.status?.message}
                                options={[
                                    { value: 'active', label: 'Active' },
                                    { value: 'inactive', label: 'Inactive' },
                                    { value: 'draft', label: 'Draft' },
                                    { value: 'discontinued', label: 'Discontinued' },
                                ]}
                                {...register('status')}
                            />
                        </div>
                    </div>

                    {/* Pricing */}
                    <div className="space-y-4">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5 border-b border-gray-100 pb-2">
                            <DollarSign size={14} className="text-[#0F2744]" /> Pricing (LKR)
                        </h4>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <Input
                                label="Purchase Price (LKR)"
                                type="number"
                                step="0.01"
                                min="0"
                                placeholder="0.00"
                                error={errors.buyingPrice?.message}
                                {...register('buyingPrice', {
                                    onChange: (e) => {
                                        const buy = parseFloat(e.target.value) || 0;
                                        const profit = parseFloat(watch('profitPercentage')) || 0;
                                        if (profit !== 0) {
                                            setValue('basePrice', parseFloat((buy * (1 + profit / 100)).toFixed(2)));
                                        }
                                    },
                                })}
                            />
                            <Input
                                label="Profit (%)"
                                type="number"
                                step="0.01"
                                placeholder="0"
                                error={errors.profitPercentage?.message}
                                {...register('profitPercentage', {
                                    onChange: (e) => {
                                        const profit = parseFloat(e.target.value) || 0;
                                        const buy = parseFloat(watch('buyingPrice')) || 0;
                                        if (buy > 0) {
                                            setValue('basePrice', parseFloat((buy * (1 + profit / 100)).toFixed(2)));
                                        }
                                    },
                                })}
                            />
                            <Input
                                label="Sell Price (LKR)"
                                type="number"
                                step="0.01"
                                min="0"
                                required
                                placeholder="0.00"
                                error={errors.basePrice?.message}
                                {...register('basePrice', {
                                    onChange: (e) => {
                                        const sell = parseFloat(e.target.value) || 0;
                                        const buy = parseFloat(watch('buyingPrice')) || 0;
                                        if (buy > 0) {
                                            setValue(
                                                'profitPercentage',
                                                parseFloat((((sell - buy) / buy) * 100).toFixed(2))
                                            );
                                        }
                                    },
                                })}
                            />
                            <div>
                                <Input
                                    label="Call Price (optional)"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    placeholder="0.00"
                                    error={errors.callPrice?.message}
                                    {...register('callPrice')}
                                />
                                {product?.callPriceUpdatedAt && (
                                    <p className="text-[11px] text-gray-500 mt-1">
                                        Updated: {new Date(product.callPriceUpdatedAt).toLocaleDateString()}
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Sticky Footer */}
                <div className="sticky bottom-0 flex items-center justify-end gap-2.5 px-6 py-4 border-t border-gray-200 bg-gray-50 rounded-b-xl">
                    <Button variant="outline" onClick={onClose} type="button" disabled={isLoading}>
                        Cancel
                    </Button>
                    <Button type="submit" variant="primary" loading={isLoading}>
                        {isEdit ? 'Update Product' : 'Create Product'}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
