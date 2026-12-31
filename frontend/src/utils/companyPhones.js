/** Both company numbers from Settings as one text for documents: "0771234567 / 0112345678". */
export const companyPhones = (settings) =>
    [settings?.phone, settings?.secondaryPhone].map((p) => String(p || '').trim()).filter(Boolean).join(' / ');
