import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { productsApi } from './productsApi';

// List products with filters
export const useProducts = (filters = {}) => {
    return useQuery({
        queryKey: ['products', filters],
        queryFn: () => productsApi.list(filters),
        placeholderData: (prev) => prev,
    });
};

// Single product
export const useProduct = (id) => {
    return useQuery({
        queryKey: ['product', id],
        queryFn: () => productsApi.getById(id),
        enabled: !!id,
    });
};

// Create product
export const useCreateProduct = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: productsApi.create,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['products'] });
            toast.success('Product created');
        },
        onError: (err) => {
            toast.error(err.response?.data?.message || 'Failed to create product');
        },
    });
};

// Update product
export const useUpdateProduct = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: ({ id, data }) => productsApi.update(id, data),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['products'] });
            toast.success('Product updated');
        },
        onError: (err) => {
            toast.error(err.response?.data?.message || 'Failed to update product');
        },
    });
};

// Delete product
export const useDeleteProduct = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: productsApi.delete,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['products'] });
            toast.success('Product deleted');
        },
        onError: (err) => {
            toast.error(err.response?.data?.message || 'Failed to delete product');
        },
    });
};

// Bulk import products
export const useBulkImportProducts = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: productsApi.bulkImport,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['products'] });
            queryClient.invalidateQueries({ queryKey: ['categories'] });
            queryClient.invalidateQueries({ queryKey: ['brands'] });
            queryClient.invalidateQueries({ queryKey: ['stock'] });
        },
        onError: (err) => {
            toast.error(err.response?.data?.message || 'Failed to import products');
        },
    });
};

// Bulk update products
export const useBulkUpdateProducts = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: productsApi.bulkUpdate,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['products'] });
            queryClient.invalidateQueries({ queryKey: ['stock'] });
        },
        onError: (err) => {
            toast.error(err.response?.data?.message || 'Failed to bulk update products');
        },
    });
};

// Reference data (categories, brands, uoms)
export const useCategories = () => {
    return useQuery({
        queryKey: ['categories'],
        queryFn: () => productsApi.listCategories({ isActive: true }),
        staleTime: 5 * 60 * 1000,
    });
};

export const useCreateCategory = () => {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: productsApi.createCategory,
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['categories'] });
        },
        onError: (err) => {
            toast.error(err.response?.data?.message || 'Failed to create category');
        },
    });
};

export const useBrands = () => {
    return useQuery({
        queryKey: ['brands'],
        queryFn: () => productsApi.listBrands(),
        staleTime: 5 * 60 * 1000,
    });
};

export const useUoms = () => {
    return useQuery({
        queryKey: ['uoms'],
        queryFn: () => productsApi.listUoms(),
        staleTime: 10 * 60 * 1000,
    });
};