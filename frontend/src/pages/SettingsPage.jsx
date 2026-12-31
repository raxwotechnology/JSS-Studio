import { useEffect, useState, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    Settings, Save, Upload, Trash2, Building2, FileText, Palette,
    MessageSquare, Type, SlidersHorizontal, PenTool, MapPin, DatabaseBackup,
    ShieldCheck, Mail, KeyRound, Download, ExternalLink, RotateCcw,
    Users, CheckCircle2,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import {
    useCompanySettings,
    useUpdateCompanySettings,
    useSmsSettings,
    useUpdateSmsSettings,
    useEmailSettings,
    useUpdateEmailSettings,
} from '../features/settings/useSettings';
import { companyPhones } from '../utils/companyPhones';
import { PHONE_ERROR, toPhoneInput } from '../utils/phone';
import { useAuthStore } from '../store/authStore';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import Select from '../components/ui/Select';
import defaultLogo from '../images/logo.jpg';

const BRAND_DEFAULTS = {
    primary: '#0F2744',
    accent: '#EA6A12',
    headerText: '#FFFFFF',
    softRowBg: '#F4F7FB',
};

const DEFAULT_SMS_INVOICE_TPL = `{companyName}
Bill No: {invoiceNumber} ({date})
Items: {items}
Discount: Rs. {discount}
Total: Rs. {total}
View Bill: {billUrl}
Thank you for your purchase!`;

const DEFAULT_SMS_PAYMENT_TPL = `{companyName}
Payment Receipt: {paymentNumber}
Invoice: {invoiceNumber}
Paid Now: Rs. {amount}
Balance Due: Rs. {balanceDue}
View Bill: {billUrl}
Thank you for your payment!`;

const DEFAULT_EMAIL_SUBJECT = `{companyName} — Password Reset Code ({code})`;
const DEFAULT_EMAIL_BODY = `Hello {userName},

A password reset was requested for the account {userEmail}.
Use the 6-digit verification code below to reset the password:

{code}

This code expires in 10 minutes. If you did not request this reset, please ignore this email.`;

const TABS = [
    // Brand Management
    { key: 'profile', label: 'Profile', icon: Building2, group: 'brand' },
    { key: 'letterhead', label: 'Letterhead', icon: FileText, group: 'brand' },
    { key: 'doc_colors', label: 'Doc Colors', icon: Palette, group: 'brand' },
    { key: 'signatures', label: 'Signatures', icon: PenTool, group: 'brand' },
    // System Settings
    { key: 'sms', label: 'SMS & Email', icon: MessageSquare, group: 'settings', adminOnly: true },
    { key: 'documents', label: 'Documents', icon: Type, group: 'settings' },
    { key: 'formatting', label: 'Formatting', icon: SlidersHorizontal, group: 'settings' },
    { key: 'map', label: 'Map', icon: MapPin, group: 'settings' },
    { key: 'backup', label: 'Backup', icon: DatabaseBackup, group: 'settings' },
    { key: 'security', label: 'Security', icon: ShieldCheck, group: 'settings' },
];

const SECTION_META = {
    brand: {
        label: 'Brand Management',
        description: 'Company identity, logo, letterhead, bill preview, brand colors & signatures.',
        icon: Palette,
    },
    settings: {
        label: 'Settings',
        description: 'System configuration, SMS & email templates, document prefixes, formatting, map, backup & security.',
        icon: Settings,
    },
};

const inputClass =
    'w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-primary-200 focus:border-primary-500 transition';

export default function SettingsPage() {
    const navigate = useNavigate();
    const { user } = useAuthStore();
    const canManage = ['admin', 'manager'].includes(user?.role);

    const [searchParams, setSearchParams] = useSearchParams();
    const requestedTab = searchParams.get('tab');
    const requestedSection = searchParams.get('section');
    const visibleTabs = TABS.filter((t) => !t.adminOnly || canManage);
    const brandTabs = visibleTabs.filter((t) => t.group === 'brand');
    const systemTabs = visibleTabs.filter((t) => t.group === 'settings');

    const matchedTab = visibleTabs.find((t) => t.key === requestedTab);
    const activeSection = matchedTab
        ? matchedTab.group
        : requestedSection === 'brand'
        ? 'brand'
        : requestedSection === 'settings'
        ? 'settings'
        : 'settings';
    const sectionTabs = activeSection === 'brand' ? brandTabs : systemTabs;
    const activeTab = matchedTab ? matchedTab.key : (sectionTabs[0]?.key || 'profile');

    const setActiveSection = (sectionKey) => {
        const firstTab = visibleTabs.find((t) => t.group === sectionKey);
        if (firstTab) setSearchParams({ section: sectionKey, tab: firstTab.key });
        else setSearchParams({ section: sectionKey });
    };
    const setActiveTab = (key) => {
        const target = visibleTabs.find((t) => t.key === key);
        setSearchParams({ section: target?.group || activeSection, tab: key });
    };

    const { data: settingsRes, isLoading } = useCompanySettings();
    const updateSettings = useUpdateCompanySettings();
    const { data: smsSettingsRes } = useSmsSettings(canManage);
    const updateSmsSettings = useUpdateSmsSettings();
    const { data: emailSettingsRes } = useEmailSettings(canManage);
    const updateEmailSettings = useUpdateEmailSettings();

    const fileInputRef = useRef(null);
    const signatureInputRef = useRef(null);
    const [isDragging, setIsDragging] = useState(false);
    const [letterheadPreviewMode, setLetterheadPreviewMode] = useState('invoice');

    const [formData, setFormData] = useState({
        companyName: 'JSS Studio',
        address: '',
        phone: '',
        secondaryPhone: '',
        email: 'jssstudio@gmail.com',
        website: '',
        taxRegistrationNumber: '',
        receiptFooterMessage: 'THANK YOU FOR YOUR BUSINESS!\nPLEASE VISIT AGAIN.',
        logoUrl: '',
        tagline: 'HARDWARE & WHOLESALE MANAGEMENT',
        loginTitle: '',
        letterhead: {
            headerTitle: '',
            subHeader: '',
            showLogo: true,
            showAddress: true,
            showPhone: true,
            showEmail: true,
            showTaxNumber: true,
        },
        docColors: { ...BRAND_DEFAULTS },
        documents: {
            invoicePrefix: 'INV',
            salesOrderPrefix: 'SO',
            purchaseOrderPrefix: 'PO',
            grnPrefix: 'GRN',
            billPrefix: 'BILL',
            paymentPrefix: 'PAY',
            defaultPaymentTerms: 'Cash / 30 Days Credit',
            defaultTermsNotes: 'Goods once sold cannot be returned without the original bill.',
        },
        formatting: {
            currencyCode: 'LKR',
            currencySymbol: 'LKR',
            decimalPlaces: 2,
            dateFormat: 'DD/MM/YYYY',
            timezone: 'Asia/Colombo',
            paperSize: 'A4',
        },
        signatures: {
            signatoryName: '',
            signatoryTitle: 'Authorized Signatory',
            preparedByLabel: 'Prepared By',
            approvedByLabel: 'Approved By',
            signatureImageUrl: '',
        },
        map: {
            googleMapsUrl: '',
            embedUrl: '',
            latitude: '',
            longitude: '',
            directionsNote: '',
        },
    });

    const [smsForm, setSmsForm] = useState({
        smsEnabled: true,
        smsBaseUrl: 'https://smslenz.lk/api',
        smsUserId: '',
        smsApiKey: '',
        smsSenderId: '',
        smsInvoiceTemplate: DEFAULT_SMS_INVOICE_TPL,
        smsPaymentTemplate: DEFAULT_SMS_PAYMENT_TPL,
    });

    const [emailForm, setEmailForm] = useState({
        passwordResetEmail: '',
        smtpEnabled: false,
        smtpHost: 'smtp.gmail.com',
        smtpPort: 587,
        smtpUser: '',
        smtpPass: '',
        smtpFrom: '',
        hasSmtpPass: false,
        emailResetSubject: DEFAULT_EMAIL_SUBJECT,
        emailResetBody: DEFAULT_EMAIL_BODY,
    });

    useEffect(() => {
        if (settingsRes?.data) {
            const s = settingsRes.data;
            setFormData({
                companyName: s.companyName || 'JSS Studio',
                address: s.address || '',
                phone: s.phone || '',
                secondaryPhone: s.secondaryPhone || '',
                email: s.email || 'jssstudio@gmail.com',
                website: s.website || '',
                taxRegistrationNumber: s.taxRegistrationNumber || '',
                receiptFooterMessage: s.receiptFooterMessage || '',
                logoUrl: s.logoUrl || '',
                tagline: s.tagline || 'HARDWARE & WHOLESALE MANAGEMENT',
                loginTitle: s.loginTitle || '',
                letterhead: {
                    headerTitle: s.letterhead?.headerTitle || '',
                    subHeader: s.letterhead?.subHeader || '',
                    showLogo: s.letterhead?.showLogo !== false,
                    showAddress: s.letterhead?.showAddress !== false,
                    showPhone: s.letterhead?.showPhone !== false,
                    showEmail: s.letterhead?.showEmail !== false,
                    showTaxNumber: s.letterhead?.showTaxNumber !== false,
                },
                docColors: {
                    primary: s.docColors?.primary || BRAND_DEFAULTS.primary,
                    accent: s.docColors?.accent || BRAND_DEFAULTS.accent,
                    headerText: s.docColors?.headerText || BRAND_DEFAULTS.headerText,
                    softRowBg: s.docColors?.softRowBg || BRAND_DEFAULTS.softRowBg,
                },
                documents: {
                    invoicePrefix: s.documents?.invoicePrefix || 'INV',
                    salesOrderPrefix: s.documents?.salesOrderPrefix || 'SO',
                    purchaseOrderPrefix: s.documents?.purchaseOrderPrefix || 'PO',
                    grnPrefix: s.documents?.grnPrefix || 'GRN',
                    billPrefix: s.documents?.billPrefix || 'BILL',
                    paymentPrefix: s.documents?.paymentPrefix || 'PAY',
                    defaultPaymentTerms: s.documents?.defaultPaymentTerms || 'Cash / 30 Days Credit',
                    defaultTermsNotes: s.documents?.defaultTermsNotes || '',
                },
                formatting: {
                    currencyCode: s.formatting?.currencyCode || 'LKR',
                    currencySymbol: s.formatting?.currencySymbol || 'LKR',
                    decimalPlaces: s.formatting?.decimalPlaces ?? 2,
                    dateFormat: s.formatting?.dateFormat || 'DD/MM/YYYY',
                    timezone: s.formatting?.timezone || 'Asia/Colombo',
                    paperSize: s.formatting?.paperSize || 'A4',
                },
                signatures: {
                    signatoryName: s.signatures?.signatoryName || '',
                    signatoryTitle: s.signatures?.signatoryTitle || 'Authorized Signatory',
                    preparedByLabel: s.signatures?.preparedByLabel || 'Prepared By',
                    approvedByLabel: s.signatures?.approvedByLabel || 'Approved By',
                    signatureImageUrl: s.signatures?.signatureImageUrl || '',
                },
                map: {
                    googleMapsUrl: s.map?.googleMapsUrl || '',
                    embedUrl: s.map?.embedUrl || '',
                    latitude: s.map?.latitude || '',
                    longitude: s.map?.longitude || '',
                    directionsNote: s.map?.directionsNote || '',
                },
            });
        }
    }, [settingsRes]);

    useEffect(() => {
        if (smsSettingsRes?.data) {
            const s = smsSettingsRes.data;
            setSmsForm({
                smsEnabled: s.smsEnabled !== false,
                smsBaseUrl: s.smsBaseUrl || 'https://smslenz.lk/api',
                smsUserId: s.smsUserId || '',
                smsApiKey: s.smsApiKey || '',
                smsSenderId: s.smsSenderId || '',
                smsInvoiceTemplate: s.smsInvoiceTemplate || DEFAULT_SMS_INVOICE_TPL,
                smsPaymentTemplate: s.smsPaymentTemplate || DEFAULT_SMS_PAYMENT_TPL,
            });
        }
    }, [smsSettingsRes]);

    useEffect(() => {
        if (emailSettingsRes?.data) {
            const s = emailSettingsRes.data;
            setEmailForm({
                passwordResetEmail: s.passwordResetEmail || '',
                smtpEnabled: Boolean(s.smtpEnabled),
                smtpHost: s.smtpHost || 'smtp.gmail.com',
                smtpPort: s.smtpPort || 587,
                smtpUser: s.smtpUser || '',
                smtpPass: '',
                smtpFrom: s.smtpFrom || '',
                hasSmtpPass: Boolean(s.hasSmtpPass),
                emailResetSubject: s.emailResetSubject || DEFAULT_EMAIL_SUBJECT,
                emailResetBody: s.emailResetBody || DEFAULT_EMAIL_BODY,
            });
        }
    }, [emailSettingsRes]);

    const updateNested = (section, field, value) => {
        setFormData((prev) => ({
            ...prev,
            [section]: {
                ...prev[section],
                [field]: value,
            },
        }));
    };

    const handleImageUpload = (file, targetCallback) => {
        if (!file) return;
        if (!file.type.startsWith('image/')) {
            toast.error('Please upload an image file (PNG, JPG, SVG, WebP)');
            return;
        }
        if (file.size > 3 * 1024 * 1024) {
            toast.error('Image size must be less than 3MB');
            return;
        }
        const reader = new FileReader();
        reader.onload = (e) => {
            targetCallback(e.target.result);
            toast.success('Image selected! Click Save Settings to apply.');
        };
        reader.readAsDataURL(file);
    };

    const handleSaveSettings = async (e) => {
        e?.preventDefault();
        try {
            await updateSettings.mutateAsync(formData);
            toast.success('Settings saved successfully!');
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to save settings');
        }
    };

    const handleSmsSubmit = async (e) => {
        e.preventDefault();
        try {
            await updateSmsSettings.mutateAsync(smsForm);
            toast.success('SMSlenz settings saved successfully!');
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to save SMS settings');
        }
    };

    const handleEmailSubmit = async (e) => {
        e.preventDefault();
        try {
            await updateEmailSettings.mutateAsync({
                passwordResetEmail: emailForm.passwordResetEmail.trim(),
                smtpEnabled: emailForm.smtpEnabled,
                smtpHost: emailForm.smtpHost.trim() || 'smtp.gmail.com',
                smtpPort: Number(emailForm.smtpPort) || 587,
                smtpUser: emailForm.smtpUser.trim(),
                smtpPass: emailForm.smtpPass || undefined,
                smtpFrom: emailForm.smtpFrom.trim(),
                emailResetSubject: emailForm.emailResetSubject,
                emailResetBody: emailForm.emailResetBody,
            });
            setEmailForm((prev) => ({
                ...prev,
                smtpPass: '',
                hasSmtpPass: prev.hasSmtpPass || Boolean(prev.smtpPass),
            }));
            toast.success('Forgot password & email settings saved!');
        } catch (err) {
            toast.error(err.response?.data?.message || 'Failed to save email settings');
        }
    };

    const handleDownloadBackup = () => {
        const backup = {
            exportedAt: new Date().toISOString(),
            company: formData.companyName,
            settings: formData,
        };
        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ngh-settings-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast.success('Settings JSON backup downloaded!');
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center p-16 text-gray-500 font-medium">
                Loading settings...
            </div>
        );
    }

    const saveFooter = (
        <div className="pt-5 mt-5 border-t border-gray-100 flex justify-end">
            <Button type="submit" variant="primary" loading={updateSettings.isPending}>
                <Save size={16} className="mr-2" /> Save Settings
            </Button>
        </div>
    );

    const isConfigured = Boolean(formData.companyName && (formData.phone || formData.address));

    return (
        <div className="space-y-5">
            {/* Top Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                        {activeSection === 'brand' ? (
                            <Palette className="text-indigo-600" />
                        ) : (
                            <Settings className="text-indigo-600" />
                        )}
                        {SECTION_META[activeSection].label}
                    </h1>
                    <p className="text-sm text-gray-600 mt-0.5">
                        {SECTION_META[activeSection].description}
                    </p>
                </div>
                <span
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold ${
                        isConfigured
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                >
                    <CheckCircle2 size={14} /> {isConfigured ? 'Configured' : 'Setup Incomplete'}
                </span>
            </div>

            {/* Segmented Section Switcher: Settings vs Brand Management */}
            <div className="inline-flex flex-wrap rounded-xl border border-gray-200 bg-white p-1 shadow-xs">
                <button
                    type="button"
                    onClick={() => setActiveSection('settings')}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
                        activeSection === 'settings'
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                    }`}
                >
                    <Settings size={15} />
                    <span>Settings</span>
                    <span className={`text-[11px] px-1.5 py-0.5 rounded-full tabular-nums ${
                        activeSection === 'settings' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'
                    }`}>
                        {systemTabs.length}
                    </span>
                </button>
                <button
                    type="button"
                    onClick={() => setActiveSection('brand')}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition cursor-pointer ${
                        activeSection === 'brand'
                            ? 'bg-indigo-600 text-white shadow-sm'
                            : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                    }`}
                >
                    <Palette size={15} />
                    <span>Brand Management</span>
                    <span className={`text-[11px] px-1.5 py-0.5 rounded-full tabular-nums ${
                        activeSection === 'brand' ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'
                    }`}>
                        {brandTabs.length}
                    </span>
                </button>
            </div>

            {/* Sidebar Tabs + Content Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Left Vertical Navigation (scoped to active section) */}
                <Card className="lg:col-span-3 p-2.5 lg:sticky lg:top-4">
                    <p className="hidden lg:block px-3.5 pt-1.5 pb-2 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                        {SECTION_META[activeSection].label}
                    </p>
                    <nav className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible">
                        {sectionTabs.map((t) => {
                            const Icon = t.icon;
                            const active = activeTab === t.key;
                            return (
                                <button
                                    key={t.key}
                                    type="button"
                                    onClick={() => setActiveTab(t.key)}
                                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition whitespace-nowrap cursor-pointer text-left ${
                                        active
                                            ? 'bg-indigo-50 text-indigo-700 font-semibold'
                                            : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                                    }`}
                                >
                                    <Icon size={17} className={active ? 'text-indigo-600' : 'text-gray-400'} />
                                    <span>{t.label}</span>
                                </button>
                            );
                        })}
                    </nav>
                </Card>

                {/* Right Active Tab Panel */}
                <div className="lg:col-span-9 min-w-0">
                    {/* 1. PROFILE */}
                    {activeTab === 'profile' && (
                        <form onSubmit={handleSaveSettings}>
                            <Card className="p-6 space-y-6">
                                <div>
                                    <h2 className="text-lg font-bold text-gray-900">Company Profile</h2>
                                    <p className="text-sm text-gray-500">Branding shown on login screen, sidebar, receipts, and reports.</p>
                                </div>

                                {/* Logo Upload */}
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-center p-4 bg-gray-50 rounded-2xl border border-gray-200">
                                    <div className="flex flex-col items-center">
                                        <div className="w-40 h-28 bg-white rounded-xl border border-gray-200 p-2 flex items-center justify-center overflow-hidden">
                                            <img src={formData.logoUrl || defaultLogo} alt="Logo" className="max-w-full max-h-full object-contain" />
                                        </div>
                                        {formData.logoUrl && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setFormData((p) => ({ ...p, logoUrl: '' }));
                                                    if (fileInputRef.current) fileInputRef.current.value = '';
                                                }}
                                                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                                            >
                                                <Trash2 size={13} /> Remove Logo
                                            </button>
                                        )}
                                    </div>

                                    <div className="md:col-span-2 space-y-2.5">
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={(e) =>
                                                handleImageUpload(e.target.files?.[0], (url) =>
                                                    setFormData((p) => ({ ...p, logoUrl: url }))
                                                )
                                            }
                                        />
                                        <div
                                            onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                                            onDragLeave={() => setIsDragging(false)}
                                            onDrop={(e) => {
                                                e.preventDefault();
                                                setIsDragging(false);
                                                handleImageUpload(e.dataTransfer.files?.[0], (url) =>
                                                    setFormData((p) => ({ ...p, logoUrl: url }))
                                                );
                                            }}
                                            onClick={() => fileInputRef.current?.click()}
                                            className={`border-2 border-dashed rounded-xl p-4 text-center cursor-pointer transition ${
                                                isDragging ? 'border-indigo-500 bg-indigo-50' : 'border-gray-300 hover:border-indigo-400 bg-white'
                                            }`}
                                        >
                                            <Upload size={18} className="mx-auto text-indigo-600 mb-1" />
                                            <p className="text-sm font-semibold text-gray-700">Click to upload or drag &amp; drop logo</p>
                                            <p className="text-xs text-gray-500">PNG, JPG, WebP or SVG (max 3MB)</p>
                                        </div>
                                        <input
                                            type="url"
                                            placeholder="Or paste logo image URL..."
                                            value={formData.logoUrl}
                                            onChange={(e) => setFormData((p) => ({ ...p, logoUrl: e.target.value }))}
                                            className={inputClass}
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Company Name *</label>
                                        <input
                                            type="text"
                                            required
                                            value={formData.companyName}
                                            onChange={(e) => setFormData((p) => ({ ...p, companyName: e.target.value }))}
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Tagline</label>
                                        <input
                                            type="text"
                                            value={formData.tagline}
                                            onChange={(e) => setFormData((p) => ({ ...p, tagline: e.target.value }))}
                                            className={inputClass}
                                        />
                                    </div>
                                    <div className="md:col-span-2 p-4 rounded-xl border-2 border-purple-300 bg-purple-50">
                                        <label htmlFor="loginTitle" className="block text-sm font-bold text-purple-900 mb-1">Login Page Title</label>
                                        <input
                                            id="loginTitle"
                                            type="text"
                                            maxLength={60}
                                            value={formData.loginTitle}
                                            onChange={(e) => setFormData((p) => ({ ...p, loginTitle: e.target.value }))}
                                            placeholder={`${formData.companyName} – Photography Studio`}
                                            className={inputClass}
                                        />
                                        <p className="text-xs text-purple-800 mt-1.5">
                                            The big heading on the login page. Leave it empty to show &quot;{formData.companyName} – Photography Studio&quot;.
                                        </p>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Phone Number</label>
                                        <input
                                            type="text"
                                            value={formData.phone}
                                            onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value }))}
                                            placeholder="+94 11 XXX XXXX"
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="secondaryPhone" className="block text-sm font-medium text-gray-700 mb-1">
                                            Secondary Phone Number <span className="text-gray-400 font-normal">(optional)</span>
                                        </label>
                                        <input
                                            id="secondaryPhone"
                                            type="tel"
                                            value={formData.secondaryPhone}
                                            onChange={(e) => setFormData((p) => ({ ...p, secondaryPhone: toPhoneInput(e.target.value) }))}
                                            pattern="0[0-9]{9}"
                                            title={PHONE_ERROR}
                                            placeholder="07XXXXXXXX"
                                            className={inputClass}
                                        />
                                        <p className="text-xs text-gray-500 mt-1">Printed next to the phone number on every bill, receipt and report.</p>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Email Address</label>
                                        <input
                                            type="email"
                                            value={formData.email}
                                            onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
                                            className={inputClass}
                                        />
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Address</label>
                                        <input
                                            type="text"
                                            value={formData.address}
                                            onChange={(e) => setFormData((p) => ({ ...p, address: e.target.value }))}
                                            placeholder="Street, City, Sri Lanka"
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Website</label>
                                        <input
                                            type="text"
                                            value={formData.website}
                                            onChange={(e) => setFormData((p) => ({ ...p, website: e.target.value }))}
                                            placeholder="www.example.com"
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Tax / VAT Number</label>
                                        <input
                                            type="text"
                                            value={formData.taxRegistrationNumber}
                                            onChange={(e) => setFormData((p) => ({ ...p, taxRegistrationNumber: e.target.value }))}
                                            placeholder="VAT-XXXXXXXX"
                                            className={inputClass}
                                        />
                                    </div>
                                </div>
                                {saveFooter}
                            </Card>
                        </form>
                    )}

                    {/* 2. LETTERHEAD */}
                    {activeTab === 'letterhead' && (
                        <form onSubmit={handleSaveSettings}>
                            <Card className="p-6 space-y-5">
                                <div>
                                    <h2 className="text-lg font-bold text-gray-900">Letterhead</h2>
                                    <p className="text-sm text-gray-500">Customize printed invoice, receipt, and PDF report headers &amp; footers.</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Header Title (Optional override)</label>
                                        <input
                                            type="text"
                                            value={formData.letterhead.headerTitle}
                                            onChange={(e) => updateNested('letterhead', 'headerTitle', e.target.value)}
                                            placeholder={formData.companyName}
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Sub-header Note</label>
                                        <input
                                            type="text"
                                            value={formData.letterhead.subHeader}
                                            onChange={(e) => updateNested('letterhead', 'subHeader', e.target.value)}
                                            placeholder="e.g. Wholesale & Retail Hardware Dealers"
                                            className={inputClass}
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                    {[
                                        ['showLogo', 'Show Logo'],
                                        ['showAddress', 'Show Address'],
                                        ['showPhone', 'Show Phone'],
                                        ['showEmail', 'Show Email'],
                                        ['showTaxNumber', 'Show Tax / VAT #'],
                                    ].map(([field, label]) => (
                                        <label key={field} className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-gray-200 bg-gray-50 cursor-pointer text-sm font-medium text-gray-700">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(formData.letterhead[field])}
                                                onChange={(e) => updateNested('letterhead', field, e.target.checked)}
                                                className="w-4 h-4 rounded text-indigo-600 border-gray-300"
                                            />
                                            {label}
                                        </label>
                                    ))}
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Receipt / Invoice Footer Message</label>
                                    <textarea
                                        rows={3}
                                        value={formData.receiptFooterMessage}
                                        onChange={(e) => setFormData((p) => ({ ...p, receiptFooterMessage: e.target.value }))}
                                        className={inputClass}
                                    />
                                </div>

                                {/* Live Bill / Receipt Preview */}
                                <div className="space-y-3 pt-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <p className="text-sm font-semibold text-gray-800">Live Bill Preview</p>
                                            <p className="text-xs text-gray-500">Updates automatically as you change letterhead, colors, or footer settings.</p>
                                        </div>
                                        <div className="inline-flex rounded-lg border border-gray-200 bg-gray-100 p-0.5">
                                            <button
                                                type="button"
                                                onClick={() => setLetterheadPreviewMode('invoice')}
                                                className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                                                    letterheadPreviewMode === 'invoice'
                                                        ? 'bg-white text-gray-900 shadow-xs'
                                                        : 'text-gray-600 hover:text-gray-900'
                                                }`}
                                            >
                                                A4 Invoice
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setLetterheadPreviewMode('receipt')}
                                                className={`px-3 py-1 rounded-md text-xs font-medium transition ${
                                                    letterheadPreviewMode === 'receipt'
                                                        ? 'bg-white text-gray-900 shadow-xs'
                                                        : 'text-gray-600 hover:text-gray-900'
                                                }`}
                                            >
                                                Thermal Receipt (80mm)
                                            </button>
                                        </div>
                                    </div>

                                    {(() => {
                                        const cur = formData.formatting.currencySymbol || formData.formatting.currencyCode || 'LKR';
                                        const dec = Number.isFinite(Number(formData.formatting.decimalPlaces)) ? Number(formData.formatting.decimalPlaces) : 2;
                                        const fmtSample = (val) => `${cur} ${Number(val).toLocaleString('en-LK', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;
                                        const displayTitle = (formData.letterhead.headerTitle || formData.companyName || 'Company Name').toUpperCase();
                                        const contactParts = [
                                            formData.letterhead.showAddress && (formData.address || 'No. 123, Main Street, Colombo'),
                                            formData.letterhead.showPhone && (companyPhones(formData) || '011-2345678'),
                                            formData.letterhead.showEmail && formData.email,
                                            formData.letterhead.showTaxNumber && (formData.taxRegistrationNumber ? `VAT: ${formData.taxRegistrationNumber}` : null),
                                        ].filter(Boolean);
                                        const sampleItems = [
                                            { name: 'Portland Cement 50kg Bag', qty: 4, price: 2450 },
                                            { name: 'GI Pipe 1" (20ft)', qty: 2, price: 3200 },
                                            { name: 'Steel Wire Nails 2" (1kg)', qty: 3, price: 650 },
                                        ];
                                        const subtotal = sampleItems.reduce((s, it) => s + it.qty * it.price, 0);
                                        const discount = 500;
                                        const total = subtotal - discount;
                                        const invNo = `${formData.documents.invoicePrefix || 'INV'}-000123`;
                                        const todayStr = new Date().toLocaleDateString('en-LK');

                                        if (letterheadPreviewMode === 'receipt') {
                                            return (
                                                <div className="bg-gray-100 rounded-xl p-5 flex justify-center border border-gray-200">
                                                    <div className="w-[300px] bg-white border border-gray-300 shadow-sm rounded-sm px-4 py-5 text-[11px] text-gray-800 space-y-3">
                                                        <div className="text-center space-y-1">
                                                            {formData.letterhead.showLogo && (
                                                                <img src={formData.logoUrl || defaultLogo} alt="Logo" className="h-11 mx-auto object-contain mb-1" />
                                                            )}
                                                            <p className="font-bold text-xs tracking-wide text-gray-900">{displayTitle}</p>
                                                            {formData.letterhead.subHeader && (
                                                                <p className="text-[10px] text-gray-600">{formData.letterhead.subHeader}</p>
                                                            )}
                                                            {contactParts.map((part, i) => (
                                                                <p key={i} className="text-[10px] text-gray-500 leading-tight">{part}</p>
                                                            ))}
                                                        </div>

                                                        <div className="border-t border-dashed border-gray-400 pt-2 space-y-0.5 text-[10px]">
                                                            <div className="flex justify-between"><span>Receipt #:</span><span className="font-semibold tabular-nums">{invNo}</span></div>
                                                            <div className="flex justify-between"><span>Date:</span><span className="tabular-nums">{todayStr}</span></div>
                                                            <div className="flex justify-between"><span>Customer:</span><span>Walk-in Customer</span></div>
                                                        </div>

                                                        <div className="border-t border-b border-dashed border-gray-400 py-2 space-y-1.5">
                                                            <div className="flex justify-between font-semibold text-[10px]">
                                                                <span>ITEM</span>
                                                                <span>AMOUNT</span>
                                                            </div>
                                                            {sampleItems.map((it, i) => (
                                                                <div key={i} className="space-y-0.5">
                                                                    <p className="font-medium leading-tight">{it.name}</p>
                                                                    <div className="flex justify-between text-[10px] text-gray-600 tabular-nums">
                                                                        <span>{it.qty} × {fmtSample(it.price)}</span>
                                                                        <span>{fmtSample(it.qty * it.price)}</span>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>

                                                        <div className="space-y-1 text-[10px] tabular-nums">
                                                            <div className="flex justify-between"><span>Subtotal</span><span>{fmtSample(subtotal)}</span></div>
                                                            <div className="flex justify-between"><span>Discount</span><span>-{fmtSample(discount)}</span></div>
                                                            <div className="flex justify-between font-bold text-xs pt-1 border-t border-gray-300 text-gray-900">
                                                                <span>TOTAL</span>
                                                                <span>{fmtSample(total)}</span>
                                                            </div>
                                                            <div className="flex justify-between text-gray-600 pt-0.5"><span>Paid (Cash)</span><span>{fmtSample(total)}</span></div>
                                                        </div>

                                                        <div className="border-t border-dashed border-gray-400 pt-2.5 text-center text-[10px] text-gray-600 whitespace-pre-line leading-snug">
                                                            {formData.receiptFooterMessage || 'Footer message preview'}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        }

                                        return (
                                            <div className="bg-gray-100 rounded-xl p-4 sm:p-5 border border-gray-200">
                                                <div className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden">
                                                    {/* Header */}
                                                    <div
                                                        className="px-5 py-4 flex flex-wrap items-center justify-between gap-4"
                                                        style={{ backgroundColor: formData.docColors.primary, color: formData.docColors.headerText || '#FFFFFF' }}
                                                    >
                                                        <div className="flex items-center gap-3.5 min-w-0">
                                                            {formData.letterhead.showLogo && (
                                                                <div className="w-14 h-12 bg-white rounded-lg p-1 flex items-center justify-center shrink-0">
                                                                    <img src={formData.logoUrl || defaultLogo} alt="Logo" className="max-w-full max-h-full object-contain" />
                                                                </div>
                                                            )}
                                                            <div className="min-w-0">
                                                                <p className="font-bold text-base tracking-wide truncate">{displayTitle}</p>
                                                                {formData.letterhead.subHeader && (
                                                                    <p className="text-xs opacity-90">{formData.letterhead.subHeader}</p>
                                                                )}
                                                                <p className="text-[11px] opacity-80 mt-0.5">
                                                                    {contactParts.join('  •  ') || 'Add address/phone/email in Profile'}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <div className="text-left sm:text-right shrink-0">
                                                            <p className="text-lg font-extrabold tracking-widest uppercase">INVOICE</p>
                                                            <p className="text-xs opacity-90 tabular-nums">{invNo}</p>
                                                        </div>
                                                    </div>
                                                    <div className="h-1.5" style={{ backgroundColor: formData.docColors.accent }} />

                                                    {/* Bill Meta */}
                                                    <div className="p-5 space-y-4">
                                                        <div className="flex flex-wrap justify-between gap-4 text-xs">
                                                            <div>
                                                                <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-0.5">Bill To</p>
                                                                <p className="font-semibold text-gray-900">Sample Customer (Pvt) Ltd</p>
                                                                <p className="text-gray-500">No. 45, Kandy Road, Kadawatha</p>
                                                                <p className="text-gray-500 tabular-nums">077-1234567</p>
                                                            </div>
                                                            <div className="text-left sm:text-right space-y-0.5 tabular-nums">
                                                                <p><span className="text-gray-500">Date:</span> <span className="font-medium text-gray-800">{todayStr}</span></p>
                                                                <p><span className="text-gray-500">Terms:</span> <span className="font-medium text-gray-800">{formData.documents.defaultPaymentTerms || 'Cash'}</span></p>
                                                                <p><span className="text-gray-500">Status:</span> <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">PAID</span></p>
                                                            </div>
                                                        </div>

                                                        {/* Sample Line Items */}
                                                        <div className="border border-gray-200 rounded-lg overflow-hidden">
                                                            <table className="w-full text-xs">
                                                                <thead>
                                                                    <tr style={{ backgroundColor: formData.docColors.primary, color: formData.docColors.headerText || '#FFFFFF' }}>
                                                                        <th className="px-3 py-2 text-left font-semibold">#</th>
                                                                        <th className="px-3 py-2 text-left font-semibold">Item Description</th>
                                                                        <th className="px-3 py-2 text-right font-semibold">Qty</th>
                                                                        <th className="px-3 py-2 text-right font-semibold">Unit Price</th>
                                                                        <th className="px-3 py-2 text-right font-semibold">Amount</th>
                                                                    </tr>
                                                                </thead>
                                                                <tbody>
                                                                    {sampleItems.map((it, i) => (
                                                                        <tr
                                                                            key={i}
                                                                            className="border-t border-gray-100"
                                                                            style={{ backgroundColor: i % 2 === 1 ? (formData.docColors.softRowBg || '#F8FAFC') : '#FFFFFF' }}
                                                                        >
                                                                            <td className="px-3 py-2 text-gray-500 tabular-nums">{i + 1}</td>
                                                                            <td className="px-3 py-2 font-medium text-gray-800">{it.name}</td>
                                                                            <td className="px-3 py-2 text-right tabular-nums">{it.qty}</td>
                                                                            <td className="px-3 py-2 text-right tabular-nums">{fmtSample(it.price)}</td>
                                                                            <td className="px-3 py-2 text-right font-medium tabular-nums">{fmtSample(it.qty * it.price)}</td>
                                                                        </tr>
                                                                    ))}
                                                                </tbody>
                                                            </table>
                                                        </div>

                                                        {/* Totals */}
                                                        <div className="flex flex-col sm:flex-row justify-between gap-4 pt-1">
                                                            <div className="text-[11px] text-gray-500 max-w-xs">
                                                                <p className="font-semibold text-gray-700 mb-0.5">Terms &amp; Notes</p>
                                                                <p>{formData.documents.defaultTermsNotes || 'Goods once sold cannot be returned without the original bill.'}</p>
                                                            </div>
                                                            <div className="w-full sm:w-64 space-y-1.5 text-xs tabular-nums">
                                                                <div className="flex justify-between text-gray-600">
                                                                    <span>Subtotal</span>
                                                                    <span>{fmtSample(subtotal)}</span>
                                                                </div>
                                                                <div className="flex justify-between text-gray-600">
                                                                    <span>Discount</span>
                                                                    <span className="text-red-600">-{fmtSample(discount)}</span>
                                                                </div>
                                                                <div
                                                                    className="flex justify-between items-center font-bold text-sm px-3 py-2 rounded-lg"
                                                                    style={{ backgroundColor: formData.docColors.primary, color: formData.docColors.headerText || '#FFFFFF' }}
                                                                >
                                                                    <span>Grand Total</span>
                                                                    <span>{fmtSample(total)}</span>
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Signatures */}
                                                        <div className="grid grid-cols-3 gap-4 pt-6 text-center text-[11px] text-gray-600">
                                                            <div>
                                                                <div className="border-t border-gray-300 pt-1">{formData.signatures.preparedByLabel || 'Prepared By'}</div>
                                                            </div>
                                                            <div>
                                                                <div className="border-t border-gray-300 pt-1">{formData.signatures.approvedByLabel || 'Approved By'}</div>
                                                            </div>
                                                            <div>
                                                                {formData.signatures.signatureImageUrl && (
                                                                    <img src={formData.signatures.signatureImageUrl} alt="Signature" className="h-7 mx-auto mb-0.5 object-contain" />
                                                                )}
                                                                <div className="border-t border-gray-300 pt-1">
                                                                    <p className="font-medium text-gray-800">{formData.signatures.signatoryTitle || 'Authorized Signatory'}</p>
                                                                    {formData.signatures.signatoryName && <p className="text-[10px] text-gray-500">{formData.signatures.signatoryName}</p>}
                                                                </div>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {/* Footer */}
                                                    <div className="px-5 py-3 bg-gray-50 border-t border-gray-100 text-xs text-gray-500 text-center whitespace-pre-line">
                                                        {formData.receiptFooterMessage || 'Footer message preview'}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })()}
                                </div>
                                {saveFooter}
                            </Card>
                        </form>
                    )}

                    {/* 3. DOC COLORS */}
                    {activeTab === 'doc_colors' && (
                        <form onSubmit={handleSaveSettings}>
                            <Card className="p-6 space-y-5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <h2 className="text-lg font-bold text-gray-900">Document Colors</h2>
                                        <p className="text-sm text-gray-500">Brand palette used on PDF reports, Excel exports, and printed documents.</p>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => setFormData((p) => ({ ...p, docColors: { ...BRAND_DEFAULTS } }))}
                                    >
                                        <RotateCcw size={14} className="mr-1.5" /> Reset Defaults
                                    </Button>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    {[
                                        ['primary', 'Primary Brand Color (Banner / Headers)'],
                                        ['accent', 'Accent Color (Highlights / Bars)'],
                                        ['headerText', 'Header Text Color'],
                                        ['softRowBg', 'Alternate Table Row Tint'],
                                    ].map(([field, label]) => (
                                        <div key={field} className="p-3.5 border border-gray-200 rounded-xl flex items-center justify-between gap-3">
                                            <div>
                                                <p className="text-sm font-semibold text-gray-800">{label}</p>
                                                <p className="text-xs font-mono text-gray-500 mt-0.5 uppercase">{formData.docColors[field]}</p>
                                            </div>
                                            <input
                                                type="color"
                                                value={formData.docColors[field]}
                                                onChange={(e) => updateNested('docColors', field, e.target.value)}
                                                className="w-12 h-10 rounded-lg border border-gray-300 cursor-pointer bg-white p-0.5"
                                            />
                                        </div>
                                    ))}
                                </div>

                                {/* Live Color Preview */}
                                <div className="rounded-xl border border-gray-200 overflow-hidden">
                                    <div className="px-4 py-3 font-bold text-sm" style={{ backgroundColor: formData.docColors.primary, color: formData.docColors.headerText }}>
                                        {formData.companyName.toUpperCase()} — SAMPLE REPORT TABLE
                                    </div>
                                    <div className="h-1" style={{ backgroundColor: formData.docColors.accent }} />
                                    <div className="text-xs">
                                        <div className="px-4 py-2 flex justify-between bg-white"><span>Hammer 16oz</span><span className="font-semibold">LKR 1,800.00</span></div>
                                        <div className="px-4 py-2 flex justify-between" style={{ backgroundColor: formData.docColors.softRowBg }}><span>Floor Paint 1L</span><span className="font-semibold">LKR 2,850.00</span></div>
                                    </div>
                                </div>
                                {saveFooter}
                            </Card>
                        </form>
                    )}

                    {/* 4. SMS & EMAIL */}
                    {activeTab === 'sms' && canManage && (
                        <div className="space-y-5">
                            <form onSubmit={handleSmsSubmit}>
                                <Card className="p-6 space-y-5">
                                    <div className="flex items-center justify-between gap-3">
                                        <div>
                                            <h2 className="text-lg font-bold text-gray-900">SMS Gateway (SMSlenz)</h2>
                                            <p className="text-sm text-gray-500">Send instant SMS receipts &amp; digital bill links from POS checkout.</p>
                                        </div>
                                        <label className="inline-flex items-center gap-2 text-sm font-medium text-gray-700 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={smsForm.smsEnabled}
                                                onChange={(e) => setSmsForm((p) => ({ ...p, smsEnabled: e.target.checked }))}
                                                className="w-4 h-4 rounded text-indigo-600"
                                            />
                                            Enable SMS
                                        </label>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">User ID *</label>
                                            <input type="text" required value={smsForm.smsUserId} onChange={(e) => setSmsForm((p) => ({ ...p, smsUserId: e.target.value }))} className={inputClass} />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">Sender ID *</label>
                                            <input type="text" required value={smsForm.smsSenderId} onChange={(e) => setSmsForm((p) => ({ ...p, smsSenderId: e.target.value }))} className={inputClass} />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">API Key *</label>
                                            <input type="password" required value={smsForm.smsApiKey} onChange={(e) => setSmsForm((p) => ({ ...p, smsApiKey: e.target.value }))} className={inputClass} />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">Base URL *</label>
                                            <input type="url" required value={smsForm.smsBaseUrl} onChange={(e) => setSmsForm((p) => ({ ...p, smsBaseUrl: e.target.value }))} className={inputClass} />
                                        </div>
                                    </div>

                                    {/* Editable SMS Message Templates */}
                                    <div className="pt-4 border-t border-gray-100 space-y-5">
                                        <div>
                                            <div className="flex items-center justify-between gap-2 mb-1.5">
                                                <label className="text-sm font-semibold text-gray-800">Invoice / POS Bill SMS Message</label>
                                                <button
                                                    type="button"
                                                    onClick={() => setSmsForm((p) => ({ ...p, smsInvoiceTemplate: DEFAULT_SMS_INVOICE_TPL }))}
                                                    className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                                                >
                                                    Reset Default
                                                </button>
                                            </div>
                                            <textarea
                                                rows={5}
                                                value={smsForm.smsInvoiceTemplate}
                                                onChange={(e) => setSmsForm((p) => ({ ...p, smsInvoiceTemplate: e.target.value }))}
                                                className={`${inputClass} text-sm leading-relaxed`}
                                            />
                                            <div className="flex flex-wrap gap-1.5 mt-2">
                                                {['{companyName}', '{customerName}', '{invoiceNumber}', '{date}', '{items}', '{discount}', '{total}', '{billUrl}'].map((tag) => (
                                                    <button
                                                        key={tag}
                                                        type="button"
                                                        onClick={() => setSmsForm((p) => ({ ...p, smsInvoiceTemplate: `${p.smsInvoiceTemplate} ${tag}` }))}
                                                        className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-medium hover:bg-indigo-100 cursor-pointer"
                                                    >
                                                        {tag}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>

                                        <div>
                                            <div className="flex items-center justify-between gap-2 mb-1.5">
                                                <label className="text-sm font-semibold text-gray-800">Payment Receipt SMS Message</label>
                                                <button
                                                    type="button"
                                                    onClick={() => setSmsForm((p) => ({ ...p, smsPaymentTemplate: DEFAULT_SMS_PAYMENT_TPL }))}
                                                    className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                                                >
                                                    Reset Default
                                                </button>
                                            </div>
                                            <textarea
                                                rows={5}
                                                value={smsForm.smsPaymentTemplate}
                                                onChange={(e) => setSmsForm((p) => ({ ...p, smsPaymentTemplate: e.target.value }))}
                                                className={`${inputClass} text-sm leading-relaxed`}
                                            />
                                            <div className="flex flex-wrap gap-1.5 mt-2">
                                                {['{companyName}', '{customerName}', '{paymentNumber}', '{invoiceNumber}', '{amount}', '{balanceDue}', '{billUrl}'].map((tag) => (
                                                    <button
                                                        key={tag}
                                                        type="button"
                                                        onClick={() => setSmsForm((p) => ({ ...p, smsPaymentTemplate: `${p.smsPaymentTemplate} ${tag}` }))}
                                                        className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 text-xs font-medium hover:bg-indigo-100 cursor-pointer"
                                                    >
                                                        {tag}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="pt-3 border-t flex justify-end">
                                        <Button type="submit" variant="primary" loading={updateSmsSettings.isPending}>
                                            <Save size={16} className="mr-2" /> Save SMS Settings
                                        </Button>
                                    </div>
                                </Card>
                            </form>

                            <form onSubmit={handleEmailSubmit}>
                                <Card className="p-6 space-y-5">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex items-center gap-2">
                                            <KeyRound className="text-[#EA6A12]" size={20} />
                                            <div>
                                                <h2 className="text-lg font-bold text-gray-900">Forgot Password &amp; Email (SMTP)</h2>
                                                <p className="text-xs text-gray-500">Choose which email receives the 6-digit password reset code.</p>
                                            </div>
                                        </div>
                                        <label className="inline-flex items-center gap-2 text-sm font-medium text-gray-700 cursor-pointer">
                                            <input
                                                type="checkbox"
                                                checked={emailForm.smtpEnabled}
                                                onChange={(e) => setEmailForm((p) => ({ ...p, smtpEnabled: e.target.checked }))}
                                                className="w-4 h-4 rounded text-indigo-600"
                                            />
                                            Enable SMTP
                                        </label>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1 flex items-center gap-1.5">
                                            <Mail size={15} className="text-gray-400" /> Recovery Email Address
                                        </label>
                                        <input
                                            type="email"
                                            value={emailForm.passwordResetEmail}
                                            onChange={(e) => setEmailForm((p) => ({ ...p, passwordResetEmail: e.target.value }))}
                                            placeholder="owner@gmail.com (blank = each user's own email)"
                                            className={inputClass}
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">SMTP Host</label>
                                            <input type="text" value={emailForm.smtpHost} onChange={(e) => setEmailForm((p) => ({ ...p, smtpHost: e.target.value }))} className={inputClass} />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">SMTP Port</label>
                                            <input type="number" value={emailForm.smtpPort} onChange={(e) => setEmailForm((p) => ({ ...p, smtpPort: e.target.value }))} className={inputClass} />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">Sender Email (SMTP User)</label>
                                            <input type="email" value={emailForm.smtpUser} onChange={(e) => setEmailForm((p) => ({ ...p, smtpUser: e.target.value }))} className={inputClass} />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                                App Password {emailForm.hasSmtpPass && <span className="text-xs text-emerald-600">(Saved)</span>}
                                            </label>
                                            <input
                                                type="password"
                                                value={emailForm.smtpPass}
                                                onChange={(e) => setEmailForm((p) => ({ ...p, smtpPass: e.target.value }))}
                                                placeholder={emailForm.hasSmtpPass ? '••••••••••••' : '16-char Gmail App Password'}
                                                className={inputClass}
                                            />
                                        </div>
                                    </div>

                                    {/* Editable Forgot Password Email Template */}
                                    <div className="pt-4 border-t border-gray-100 space-y-4">
                                        <div className="flex items-center justify-between gap-2">
                                            <h3 className="text-sm font-bold text-gray-800">Forgot Password Email Message</h3>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setEmailForm((p) => ({
                                                        ...p,
                                                        emailResetSubject: DEFAULT_EMAIL_SUBJECT,
                                                        emailResetBody: DEFAULT_EMAIL_BODY,
                                                    }))
                                                }
                                                className="text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                                            >
                                                Reset Default
                                            </button>
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">Email Subject</label>
                                            <input
                                                type="text"
                                                value={emailForm.emailResetSubject}
                                                onChange={(e) => setEmailForm((p) => ({ ...p, emailResetSubject: e.target.value }))}
                                                className={inputClass}
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">Email Message Body</label>
                                            <textarea
                                                rows={6}
                                                value={emailForm.emailResetBody}
                                                onChange={(e) => setEmailForm((p) => ({ ...p, emailResetBody: e.target.value }))}
                                                className={`${inputClass} text-sm leading-relaxed`}
                                            />
                                            <div className="flex flex-wrap gap-1.5 mt-2">
                                                {['{companyName}', '{userName}', '{userEmail}', '{code}'].map((tag) => (
                                                    <button
                                                        key={tag}
                                                        type="button"
                                                        onClick={() => setEmailForm((p) => ({ ...p, emailResetBody: `${p.emailResetBody} ${tag}` }))}
                                                        className="px-2 py-0.5 rounded-md bg-orange-50 text-[#EA6A12] text-xs font-medium hover:bg-orange-100 cursor-pointer"
                                                    >
                                                        {tag}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="pt-3 border-t flex justify-end">
                                        <Button type="submit" variant="primary" loading={updateEmailSettings.isPending}>
                                            <Save size={16} className="mr-2" /> Save Email Settings
                                        </Button>
                                    </div>
                                </Card>
                            </form>
                        </div>
                    )}

                    {/* 5. DOCUMENTS */}
                    {activeTab === 'documents' && (
                        <form onSubmit={handleSaveSettings}>
                            <Card className="p-6 space-y-5">
                                <div>
                                    <h2 className="text-lg font-bold text-gray-900">Documents &amp; Numbering</h2>
                                    <p className="text-sm text-gray-500">Configure document prefixes and default terms shown on bills &amp; orders.</p>
                                </div>

                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                                    {[
                                        ['invoicePrefix', 'Invoice Prefix'],
                                        ['salesOrderPrefix', 'Sales Order Prefix'],
                                        ['purchaseOrderPrefix', 'Purchase Order Prefix'],
                                        ['grnPrefix', 'GRN Prefix'],
                                        ['billPrefix', 'Supplier Bill Prefix'],
                                        ['paymentPrefix', 'Payment Prefix'],
                                    ].map(([field, label]) => (
                                        <div key={field}>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
                                            <input
                                                type="text"
                                                value={formData.documents[field]}
                                                onChange={(e) => updateNested('documents', field, e.target.value.toUpperCase())}
                                                className={inputClass}
                                            />
                                        </div>
                                    ))}
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Default Payment Terms</label>
                                    <input
                                        type="text"
                                        value={formData.documents.defaultPaymentTerms}
                                        onChange={(e) => updateNested('documents', 'defaultPaymentTerms', e.target.value)}
                                        className={inputClass}
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">Default Terms &amp; Conditions</label>
                                    <textarea
                                        rows={3}
                                        value={formData.documents.defaultTermsNotes}
                                        onChange={(e) => updateNested('documents', 'defaultTermsNotes', e.target.value)}
                                        className={inputClass}
                                    />
                                </div>
                                {saveFooter}
                            </Card>
                        </form>
                    )}

                    {/* 6. FORMATTING */}
                    {activeTab === 'formatting' && (
                        <form onSubmit={handleSaveSettings}>
                            <Card className="p-6 space-y-5">
                                <div>
                                    <h2 className="text-lg font-bold text-gray-900">Formatting &amp; Localization</h2>
                                    <p className="text-sm text-gray-500">Default currency, date format, decimals, timezone, and print paper size.</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Currency Code</label>
                                        <Select
                                            placeholder={null}
                                            value={formData.formatting.currencyCode}
                                            onChange={(e) => updateNested('formatting', 'currencyCode', e.target.value)}
                                            options={[
                                                { value: 'LKR', label: 'LKR — Sri Lankan Rupee' },
                                                { value: 'USD', label: 'USD — US Dollar' },
                                                { value: 'EUR', label: 'EUR — Euro' },
                                            ]}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Currency Symbol</label>
                                        <input
                                            type="text"
                                            value={formData.formatting.currencySymbol}
                                            onChange={(e) => updateNested('formatting', 'currencySymbol', e.target.value)}
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Decimal Places</label>
                                        <Select
                                            placeholder={null}
                                            value={String(formData.formatting.decimalPlaces)}
                                            onChange={(e) => updateNested('formatting', 'decimalPlaces', Number(e.target.value))}
                                            options={[
                                                { value: '2', label: '2 decimals (1,250.00)' },
                                                { value: '0', label: '0 decimals (1,250)' },
                                            ]}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Date Format</label>
                                        <Select
                                            placeholder={null}
                                            value={formData.formatting.dateFormat}
                                            onChange={(e) => updateNested('formatting', 'dateFormat', e.target.value)}
                                            options={[
                                                { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY (28/12/2026)' },
                                                { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD (2026-12-28)' },
                                                { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY (12/28/2026)' },
                                            ]}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Timezone</label>
                                        <input
                                            type="text"
                                            value={formData.formatting.timezone}
                                            onChange={(e) => updateNested('formatting', 'timezone', e.target.value)}
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Default Print Paper Size</label>
                                        <Select
                                            placeholder={null}
                                            value={formData.formatting.paperSize}
                                            onChange={(e) => updateNested('formatting', 'paperSize', e.target.value)}
                                            options={[
                                                { value: 'A4', label: 'A4 (Standard)' },
                                                { value: 'A3', label: 'A3' },
                                                { value: 'A5', label: 'A5' },
                                                { value: 'Letter', label: 'Letter' },
                                                { value: 'Legal', label: 'Legal' },
                                                { value: '80mm', label: '80mm Thermal Receipt' },
                                                { value: '58mm', label: '58mm Thermal Receipt' },
                                            ]}
                                        />
                                    </div>
                                </div>
                                {saveFooter}
                            </Card>
                        </form>
                    )}

                    {/* 7. SIGNATURES */}
                    {activeTab === 'signatures' && (
                        <form onSubmit={handleSaveSettings}>
                            <Card className="p-6 space-y-5">
                                <div>
                                    <h2 className="text-lg font-bold text-gray-900">Signatures</h2>
                                    <p className="text-sm text-gray-500">Configure signatory details and optional signature image for invoices &amp; payslips.</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Signatory Name</label>
                                        <input
                                            type="text"
                                            value={formData.signatures.signatoryName}
                                            onChange={(e) => updateNested('signatures', 'signatoryName', e.target.value)}
                                            placeholder="e.g. K. Gunasinghe"
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Designation / Title</label>
                                        <input
                                            type="text"
                                            value={formData.signatures.signatoryTitle}
                                            onChange={(e) => updateNested('signatures', 'signatoryTitle', e.target.value)}
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Prepared By Label</label>
                                        <input
                                            type="text"
                                            value={formData.signatures.preparedByLabel}
                                            onChange={(e) => updateNested('signatures', 'preparedByLabel', e.target.value)}
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Approved By Label</label>
                                        <input
                                            type="text"
                                            value={formData.signatures.approvedByLabel}
                                            onChange={(e) => updateNested('signatures', 'approvedByLabel', e.target.value)}
                                            className={inputClass}
                                        />
                                    </div>
                                </div>

                                <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 flex flex-wrap items-center justify-between gap-4">
                                    <div>
                                        <p className="text-sm font-semibold text-gray-800">Signature Image (Optional)</p>
                                        <p className="text-xs text-gray-500">Transparent PNG recommended (max 3MB)</p>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <input
                                            ref={signatureInputRef}
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={(e) =>
                                                handleImageUpload(e.target.files?.[0], (url) =>
                                                    updateNested('signatures', 'signatureImageUrl', url)
                                                )
                                            }
                                        />
                                        <Button type="button" variant="outline" size="sm" onClick={() => signatureInputRef.current?.click()}>
                                            <Upload size={14} className="mr-1.5" /> Upload Signature
                                        </Button>
                                        {formData.signatures.signatureImageUrl && (
                                            <Button
                                                type="button"
                                                variant="danger"
                                                size="sm"
                                                onClick={() => updateNested('signatures', 'signatureImageUrl', '')}
                                            >
                                                <Trash2 size={14} />
                                            </Button>
                                        )}
                                    </div>
                                </div>

                                {/* Signature Preview */}
                                <div className="grid grid-cols-2 gap-6 p-5 rounded-xl border border-gray-200 bg-white">
                                    <div className="text-center pt-6 border-t border-dashed border-gray-400">
                                        <p className="text-xs font-semibold text-gray-700">{formData.signatures.preparedByLabel || 'Prepared By'}</p>
                                    </div>
                                    <div className="text-center">
                                        {formData.signatures.signatureImageUrl && (
                                            <img src={formData.signatures.signatureImageUrl} alt="Signature" className="h-12 mx-auto mb-1 object-contain" />
                                        )}
                                        <div className="pt-2 border-t border-dashed border-gray-400">
                                            <p className="text-xs font-bold text-gray-800">{formData.signatures.signatoryName || formData.signatures.approvedByLabel}</p>
                                            <p className="text-[11px] text-gray-500">{formData.signatures.signatoryTitle}</p>
                                        </div>
                                    </div>
                                </div>
                                {saveFooter}
                            </Card>
                        </form>
                    )}

                    {/* 8. MAP */}
                    {activeTab === 'map' && (
                        <form onSubmit={handleSaveSettings}>
                            <Card className="p-6 space-y-5">
                                <div>
                                    <h2 className="text-lg font-bold text-gray-900">Store Map &amp; Location</h2>
                                    <p className="text-sm text-gray-500">Save your Google Maps link, coordinates, and directions note.</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Google Maps Link</label>
                                        <div className="flex gap-2">
                                            <input
                                                type="url"
                                                value={formData.map.googleMapsUrl}
                                                onChange={(e) => updateNested('map', 'googleMapsUrl', e.target.value)}
                                                placeholder="https://maps.google.com/?q=..."
                                                className={inputClass}
                                            />
                                            {formData.map.googleMapsUrl && (
                                                <a
                                                    href={formData.map.googleMapsUrl}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-sm font-semibold hover:bg-indigo-100 whitespace-nowrap"
                                                >
                                                    <ExternalLink size={15} /> Open
                                                </a>
                                            )}
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Latitude</label>
                                        <input
                                            type="text"
                                            value={formData.map.latitude}
                                            onChange={(e) => updateNested('map', 'latitude', e.target.value)}
                                            placeholder="e.g. 7.2906"
                                            className={inputClass}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Longitude</label>
                                        <input
                                            type="text"
                                            value={formData.map.longitude}
                                            onChange={(e) => updateNested('map', 'longitude', e.target.value)}
                                            placeholder="e.g. 80.6337"
                                            className={inputClass}
                                        />
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Google Maps Embed URL (Optional iframe src)</label>
                                        <input
                                            type="url"
                                            value={formData.map.embedUrl}
                                            onChange={(e) => updateNested('map', 'embedUrl', e.target.value)}
                                            placeholder="https://www.google.com/maps/embed?pb=..."
                                            className={inputClass}
                                        />
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Directions / Landmark Note</label>
                                        <textarea
                                            rows={2}
                                            value={formData.map.directionsNote}
                                            onChange={(e) => updateNested('map', 'directionsNote', e.target.value)}
                                            placeholder="e.g. Opposite main bus stand, Kandy Road"
                                            className={inputClass}
                                        />
                                    </div>
                                </div>

                                {formData.map.embedUrl && (
                                    <div className="rounded-xl overflow-hidden border border-gray-200 h-64">
                                        <iframe
                                            title="Store Location Map"
                                            src={formData.map.embedUrl}
                                            className="w-full h-full border-0"
                                            loading="lazy"
                                        />
                                    </div>
                                )}
                                {saveFooter}
                            </Card>
                        </form>
                    )}

                    {/* 9. BACKUP */}
                    {activeTab === 'backup' && (
                        <Card className="p-6 space-y-5">
                            <div>
                                <h2 className="text-lg font-bold text-gray-900">Backup &amp; Data Exports</h2>
                                <p className="text-sm text-gray-500">Download system configuration backups and jump to full module exports.</p>
                            </div>

                            <div className="p-4 rounded-xl bg-indigo-50 border border-indigo-200 flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <p className="text-sm font-bold text-indigo-950">Company Settings Backup (JSON)</p>
                                    <p className="text-xs text-indigo-800 mt-0.5">
                                        Includes profile, letterhead, colors, document prefixes, formatting, signatures &amp; map settings.
                                    </p>
                                </div>
                                <Button variant="primary" size="sm" onClick={handleDownloadBackup}>
                                    <Download size={15} className="mr-1.5" /> Download JSON
                                </Button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {[
                                    { label: 'Products Export', desc: 'Excel / PDF catalog backup', path: '/products' },
                                    { label: 'Stock Levels Export', desc: 'Inventory valuation backup', path: '/stock' },
                                    { label: 'Customers Export', desc: 'Contacts & balances', path: '/customers' },
                                    { label: 'Suppliers Export', desc: 'Contacts & payables', path: '/suppliers' },
                                    { label: 'Financial Reports', desc: 'P&L, bills, expenses & payments', path: '/reports/financial' },
                                    { label: 'All Reports Hub', desc: 'Quick PDF report downloads', path: '/reports' },
                                ].map((item) => (
                                    <button
                                        key={item.label}
                                        type="button"
                                        onClick={() => navigate(item.path)}
                                        className="text-left p-4 rounded-xl border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50/30 transition cursor-pointer"
                                    >
                                        <p className="text-sm font-bold text-gray-900">{item.label}</p>
                                        <p className="text-xs text-gray-500 mt-0.5">{item.desc}</p>
                                    </button>
                                ))}
                            </div>

                            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                                <strong>Database Backup Tip:</strong> Your live business data is hosted on MongoDB Atlas. Enable automated cloud snapshots in Atlas for daily full database backups.
                            </div>
                        </Card>
                    )}

                    {/* 10. SECURITY */}
                    {activeTab === 'security' && (
                        <Card className="p-6 space-y-5">
                            <div>
                                <h2 className="text-lg font-bold text-gray-900">Security &amp; Access Control</h2>
                                <p className="text-sm text-gray-500">Manage password recovery email, user roles, and session security.</p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50">
                                    <p className="text-xs font-bold uppercase text-gray-500">Current Signed-In User</p>
                                    <p className="text-base font-bold text-gray-900 mt-1">{user?.fullName || user?.email}</p>
                                    <p className="text-xs text-gray-600 mt-0.5">Role: <strong className="uppercase">{user?.role}</strong></p>
                                </div>
                                <div className="p-4 rounded-xl border border-gray-200 bg-gray-50">
                                    <p className="text-xs font-bold uppercase text-gray-500">Forgot Password Recovery</p>
                                    <p className="text-sm font-semibold text-gray-900 mt-1">
                                        {emailForm.passwordResetEmail || 'Each user’s own account email'}
                                    </p>
                                    <p className="text-xs text-gray-600 mt-0.5">
                                        SMTP: {emailForm.smtpEnabled ? 'Enabled' : 'Not enabled (console fallback)'}
                                    </p>
                                </div>
                            </div>

                            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 space-y-1">
                                <p className="font-bold">Password Reset Security Active</p>
                                <p className="text-xs">• 6-digit verification codes are SHA-256 hashed in MongoDB</p>
                                <p className="text-xs">• Reset codes expire in 10 minutes with max 5 attempts</p>
                                <p className="text-xs">• Passwords require minimum 8 characters</p>
                            </div>

                            <div className="flex flex-wrap gap-2.5 pt-2 border-t border-gray-100">
                                {canManage && (
                                    <Button variant="primary" size="sm" onClick={() => setActiveTab('sms')}>
                                        <KeyRound size={15} className="mr-1.5" /> Configure Reset Email &amp; SMTP
                                    </Button>
                                )}
                                <Button variant="outline" size="sm" onClick={() => navigate('/users')}>
                                    <Users size={15} className="mr-1.5" /> Staff / Users
                                </Button>
                                <Button variant="outline" size="sm" onClick={() => navigate('/users?tab=roles')}>
                                    <ShieldCheck size={15} className="mr-1.5" /> User Roles &amp; Access
                                </Button>
                            </div>
                        </Card>
                    )}
                </div>
            </div>
        </div>
    );
}
