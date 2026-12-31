import asyncHandler from 'express-async-handler';
import CompanySettings from '../models/CompanySettings.js';
import { getEnvSmsConfig } from '../services/smsService.js';
import { getEnvEmailConfig } from '../services/emailService.js';

/**
 * GET /api/settings/company
 * Get the company settings (creates a default one if it doesn't exist)
 */
export const getCompanySettings = asyncHandler(async (req, res) => {
    let settings = await CompanySettings.findOne();

    if (!settings) {
        settings = await CompanySettings.create({
            companyName: 'JSS Studio',
            email: 'jssstudio@gmail.com',
            tagline: 'HARDWARE & WHOLESALE MANAGEMENT',
        });
    }

    res.status(200).json({ success: true, data: settings });
});

/**
 * PUT /api/settings/company
 * Update the company settings
 */
export const updateCompanySettings = asyncHandler(async (req, res) => {
    let settings = await CompanySettings.findOne();

    if (!settings) {
        settings = new CompanySettings();
    }

    const {
        companyName, address, phone, secondaryPhone, email, website, taxRegistrationNumber, receiptFooterMessage,
        logoUrl, tagline, systemSubtitle, loginTitle,
        letterhead, docColors, documents, formatting, signatures, map,
    } = req.body;

    if (companyName !== undefined) settings.companyName = companyName;
    if (address !== undefined) settings.address = address;
    if (phone !== undefined) settings.phone = phone;
    if (secondaryPhone !== undefined) settings.secondaryPhone = secondaryPhone;
    if (email !== undefined) settings.email = email;
    if (website !== undefined) settings.website = website;
    if (taxRegistrationNumber !== undefined) settings.taxRegistrationNumber = taxRegistrationNumber;
    if (receiptFooterMessage !== undefined) settings.receiptFooterMessage = receiptFooterMessage;
    if (logoUrl !== undefined) settings.logoUrl = logoUrl;
    if (tagline !== undefined) settings.tagline = tagline;
    if (systemSubtitle !== undefined) settings.systemSubtitle = systemSubtitle;
    if (loginTitle !== undefined) settings.loginTitle = loginTitle;

    if (letterhead && typeof letterhead === 'object') {
        settings.letterhead = { ...(settings.letterhead?.toObject?.() || settings.letterhead || {}), ...letterhead };
    }
    if (docColors && typeof docColors === 'object') {
        settings.docColors = { ...(settings.docColors?.toObject?.() || settings.docColors || {}), ...docColors };
    }
    if (documents && typeof documents === 'object') {
        settings.documents = { ...(settings.documents?.toObject?.() || settings.documents || {}), ...documents };
    }
    if (formatting && typeof formatting === 'object') {
        settings.formatting = { ...(settings.formatting?.toObject?.() || settings.formatting || {}), ...formatting };
    }
    if (signatures && typeof signatures === 'object') {
        settings.signatures = { ...(settings.signatures?.toObject?.() || settings.signatures || {}), ...signatures };
    }
    if (map && typeof map === 'object') {
        settings.map = { ...(settings.map?.toObject?.() || settings.map || {}), ...map };
    }

    const updatedSettings = await settings.save();
    res.status(200).json({ success: true, data: updatedSettings });
});

/**
 * GET /api/settings/sms
 * Protected: Get SMSlenz gateway configuration for admin/manager
 */
export const getSmsSettings = asyncHandler(async (req, res) => {
    let settings = await CompanySettings.findOne().select('+smsUserId +smsApiKey');
    if (!settings) {
        settings = await CompanySettings.create({
            companyName: 'JSS Studio',
            email: 'jssstudio@gmail.com',
            tagline: 'HARDWARE & WHOLESALE MANAGEMENT',
        });
        settings = await CompanySettings.findById(settings._id).select('+smsUserId +smsApiKey');
    }

    // Show the values actually used for sending: backend/.env overrides the database
    const env = getEnvSmsConfig();
    res.status(200).json({
        success: true,
        data: {
            smsEnabled: settings.smsEnabled !== false,
            smsBaseUrl: env.baseUrl || settings.smsBaseUrl || 'https://smslenz.lk/api',
            smsUserId: env.userId || settings.smsUserId || '',
            smsApiKey: env.apiKey || settings.smsApiKey || '',
            smsSenderId: env.senderId || settings.smsSenderId || '',
            smsInvoiceTemplate: settings.smsInvoiceTemplate || '',
            smsPaymentTemplate: settings.smsPaymentTemplate || '',
            managedByEnv: {
                smsBaseUrl: Boolean(env.baseUrl),
                smsUserId: Boolean(env.userId),
                smsApiKey: Boolean(env.apiKey),
                smsSenderId: Boolean(env.senderId),
            },
        },
    });
});

/**
 * PUT /api/settings/sms
 * Protected: Update SMSlenz gateway configuration
 */
export const updateSmsSettings = asyncHandler(async (req, res) => {
    let settings = await CompanySettings.findOne().select('+smsUserId +smsApiKey');
    if (!settings) {
        settings = new CompanySettings();
    }

    const {
        smsEnabled, smsBaseUrl, smsUserId, smsApiKey, smsSenderId,
        smsInvoiceTemplate, smsPaymentTemplate,
    } = req.body;

    if (smsEnabled !== undefined) settings.smsEnabled = Boolean(smsEnabled);
    if (smsBaseUrl !== undefined) settings.smsBaseUrl = smsBaseUrl;
    if (smsUserId !== undefined) settings.smsUserId = smsUserId;
    if (smsApiKey !== undefined) settings.smsApiKey = smsApiKey;
    if (smsSenderId !== undefined) settings.smsSenderId = String(smsSenderId).trim();
    if (smsInvoiceTemplate !== undefined) settings.smsInvoiceTemplate = String(smsInvoiceTemplate);
    if (smsPaymentTemplate !== undefined) settings.smsPaymentTemplate = String(smsPaymentTemplate);

    await settings.save();

    res.status(200).json({
        success: true,
        message: 'SMSlenz settings updated successfully',
        data: {
            smsEnabled: settings.smsEnabled,
            smsBaseUrl: settings.smsBaseUrl,
            smsUserId: settings.smsUserId,
            smsApiKey: settings.smsApiKey,
            smsSenderId: settings.smsSenderId,
            smsInvoiceTemplate: settings.smsInvoiceTemplate || '',
            smsPaymentTemplate: settings.smsPaymentTemplate || '',
        },
    });
});

/**
 * GET /api/settings/email
 * Protected: Get password reset recovery email & SMTP configuration
 */
export const getEmailSettings = asyncHandler(async (req, res) => {
    let settings = await CompanySettings.findOne().select('+smtpUser +smtpPass');
    if (!settings) {
        settings = await CompanySettings.create({
            companyName: 'JSS Studio',
            email: 'jssstudio@gmail.com',
            tagline: 'HARDWARE & WHOLESALE MANAGEMENT',
        });
        settings = await CompanySettings.findById(settings._id).select('+smtpUser +smtpPass');
    }

    const env = getEnvEmailConfig();
    res.status(200).json({
        success: true,
        data: {
            passwordResetEmail: env.resetEmail || settings.passwordResetEmail || '',
            smtpEnabled: Boolean(settings.smtpEnabled),
            smtpHost: env.host || settings.smtpHost || 'smtp.gmail.com',
            smtpPort: env.port || settings.smtpPort || 587,
            smtpUser: env.user || settings.smtpUser || '',
            hasSmtpPass: Boolean(env.pass || settings.smtpPass),
            smtpFrom: env.from || settings.smtpFrom || '',
            emailResetSubject: settings.emailResetSubject || '',
            emailResetBody: settings.emailResetBody || '',
        },
    });
});

/**
 * PUT /api/settings/email
 * Protected: Update password reset recovery email & SMTP configuration
 */
export const updateEmailSettings = asyncHandler(async (req, res) => {
    let settings = await CompanySettings.findOne().select('+smtpUser +smtpPass');
    if (!settings) settings = new CompanySettings();

    const {
        passwordResetEmail, smtpEnabled, smtpHost, smtpPort, smtpUser, smtpPass, smtpFrom,
        emailResetSubject, emailResetBody,
    } = req.body;

    if (passwordResetEmail !== undefined) {
        settings.passwordResetEmail = String(passwordResetEmail || '').trim().toLowerCase();
    }
    if (smtpEnabled !== undefined) settings.smtpEnabled = Boolean(smtpEnabled);
    if (smtpHost !== undefined) settings.smtpHost = String(smtpHost || 'smtp.gmail.com').trim();
    if (smtpPort !== undefined) settings.smtpPort = Number(smtpPort) || 587;
    if (smtpUser !== undefined) settings.smtpUser = String(smtpUser || '').trim();
    // Only overwrite stored password if user entered a non-empty new password
    if (smtpPass !== undefined && String(smtpPass).trim() !== '') {
        settings.smtpPass = String(smtpPass).trim();
    }
    if (smtpFrom !== undefined) settings.smtpFrom = String(smtpFrom || '').trim();
    if (emailResetSubject !== undefined) settings.emailResetSubject = String(emailResetSubject);
    if (emailResetBody !== undefined) settings.emailResetBody = String(emailResetBody);

    await settings.save();

    res.status(200).json({
        success: true,
        message: 'Password reset & email settings saved successfully',
        data: {
            passwordResetEmail: settings.passwordResetEmail,
            smtpEnabled: settings.smtpEnabled,
            smtpHost: settings.smtpHost,
            smtpPort: settings.smtpPort,
            smtpUser: settings.smtpUser,
            hasSmtpPass: Boolean(settings.smtpPass),
            smtpFrom: settings.smtpFrom,
            emailResetSubject: settings.emailResetSubject || '',
            emailResetBody: settings.emailResetBody || '',
        },
    });
});
