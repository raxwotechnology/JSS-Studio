import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { settingsApi } from './settingsApi';

export const useCompanySettings = () => {
    return useQuery({
        queryKey: ['company-settings'],
        queryFn: settingsApi.getCompanySettings,
    });
};

export const useUpdateCompanySettings = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: settingsApi.updateCompanySettings,
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['company-settings'] });
        },
    });
};

export const useSmsSettings = (enabled = true) => {
    return useQuery({
        queryKey: ['sms-settings'],
        queryFn: settingsApi.getSmsSettings,
        enabled,
    });
};

export const useUpdateSmsSettings = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: settingsApi.updateSmsSettings,
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['sms-settings'] });
        },
    });
};

export const useEmailSettings = (enabled = true) => {
    return useQuery({
        queryKey: ['email-settings'],
        queryFn: settingsApi.getEmailSettings,
        enabled,
    });
};

export const useUpdateEmailSettings = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: settingsApi.updateEmailSettings,
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['email-settings'] });
        },
    });
};
