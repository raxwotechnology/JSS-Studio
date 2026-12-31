import mongoose from 'mongoose';

const companySettingsSchema = new mongoose.Schema({
    companyName: { type: String, default: 'JSS Studio', trim: true },
    address: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    secondaryPhone: { type: String, default: '', trim: true }, // optional; printed after phone
    email: { type: String, default: 'jssstudio@gmail.com', trim: true },
    website: { type: String, trim: true },
    taxRegistrationNumber: { type: String, trim: true },
    receiptFooterMessage: { type: String, default: 'THANK YOU FOR YOUR BUSINESS!\nPLEASE VISIT AGAIN.', trim: true },
    logoUrl: { type: String, default: '' },
    tagline: { type: String, default: 'HARDWARE & WHOLESALE MANAGEMENT', trim: true },
    systemSubtitle: { type: String, default: 'Smart hardware inventory, POS, and financial management.', trim: true },
    loginTitle: { type: String, default: '', trim: true, maxlength: 60 }, // empty: "<company name> – Photography Studio"
    smsEnabled: { type: Boolean, default: true },
    smsBaseUrl: { type: String, default: 'https://smslenz.lk/api', trim: true },
    smsUserId: { type: String, default: '', trim: true, select: false },
    smsApiKey: { type: String, default: '', trim: true, select: false },
    smsSenderId: { type: String, default: '', trim: true },
    smsInvoiceTemplate: { type: String, default: '' },
    smsPaymentTemplate: { type: String, default: '' },

    // Password reset recovery email & SMTP configuration
    passwordResetEmail: { type: String, default: '', trim: true, lowercase: true },
    smtpEnabled: { type: Boolean, default: false },
    smtpHost: { type: String, default: 'smtp.gmail.com', trim: true },
    smtpPort: { type: Number, default: 587 },
    smtpUser: { type: String, default: '', trim: true, select: false },
    smtpPass: { type: String, default: '', trim: true, select: false },
    smtpFrom: { type: String, default: '', trim: true },
    emailResetSubject: { type: String, default: '' },
    emailResetBody: { type: String, default: '' },

    // Letterhead
    letterhead: {
        headerTitle: { type: String, default: '', trim: true },
        subHeader: { type: String, default: '', trim: true },
        showLogo: { type: Boolean, default: true },
        showAddress: { type: Boolean, default: true },
        showPhone: { type: Boolean, default: true },
        showEmail: { type: Boolean, default: true },
        showTaxNumber: { type: Boolean, default: true },
    },

    // Document colors
    docColors: {
        primary: { type: String, default: '#0F2744', trim: true },
        accent: { type: String, default: '#EA6A12', trim: true },
        headerText: { type: String, default: '#FFFFFF', trim: true },
        softRowBg: { type: String, default: '#F4F7FB', trim: true },
    },

    // Document numbering & defaults
    documents: {
        invoicePrefix: { type: String, default: 'INV', trim: true },
        salesOrderPrefix: { type: String, default: 'SO', trim: true },
        purchaseOrderPrefix: { type: String, default: 'PO', trim: true },
        grnPrefix: { type: String, default: 'GRN', trim: true },
        billPrefix: { type: String, default: 'BILL', trim: true },
        paymentPrefix: { type: String, default: 'PAY', trim: true },
        defaultPaymentTerms: { type: String, default: 'Cash / 30 Days Credit', trim: true },
        defaultTermsNotes: { type: String, default: 'Goods once sold cannot be returned without the original bill.', trim: true },
    },

    // Formatting & localization
    formatting: {
        currencyCode: { type: String, default: 'LKR', trim: true },
        currencySymbol: { type: String, default: 'LKR', trim: true },
        decimalPlaces: { type: Number, default: 2 },
        dateFormat: { type: String, default: 'DD/MM/YYYY', trim: true },
        timezone: { type: String, default: 'Asia/Colombo', trim: true },
        paperSize: { type: String, default: 'A4', trim: true },
    },

    // Signatures
    signatures: {
        signatoryName: { type: String, default: '', trim: true },
        signatoryTitle: { type: String, default: 'Authorized Signatory', trim: true },
        preparedByLabel: { type: String, default: 'Prepared By', trim: true },
        approvedByLabel: { type: String, default: 'Approved By', trim: true },
        signatureImageUrl: { type: String, default: '' },
    },

    // Map / Location
    map: {
        googleMapsUrl: { type: String, default: '', trim: true },
        embedUrl: { type: String, default: '', trim: true },
        latitude: { type: String, default: '', trim: true },
        longitude: { type: String, default: '', trim: true },
        directionsNote: { type: String, default: '', trim: true },
    },
}, { timestamps: true });

const CompanySettings = mongoose.model('CompanySettings', companySettingsSchema);
export default CompanySettings;
