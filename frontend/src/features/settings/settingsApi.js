import api from '../../api/axios';

export const settingsApi = {
    getCompanySettings: async () => (await api.get('/settings/company')).data,
    updateCompanySettings: async (data) => (await api.put('/settings/company', data)).data,
    getSmsSettings: async () => (await api.get('/settings/sms')).data,
    updateSmsSettings: async (data) => (await api.put('/settings/sms', data)).data,
    getEmailSettings: async () => (await api.get('/settings/email')).data,
    updateEmailSettings: async (data) => (await api.put('/settings/email', data)).data,
};
