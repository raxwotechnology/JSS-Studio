import nodemailer from 'nodemailer';
import CompanySettings from '../models/CompanySettings.js';

export const getEnvEmailConfig = () => ({
    host: process.env.SMTP_HOST?.trim() || '',
    port: process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : 0,
    user: process.env.SMTP_USER?.trim() || '',
    pass: process.env.SMTP_PASS?.trim() || '',
    from: process.env.SMTP_FROM?.trim() || '',
    resetEmail: process.env.PASSWORD_RESET_EMAIL?.trim() || '',
});

export const maskEmail = (email) => {
    if (!email || !email.includes('@')) return '';
    const [local, domain] = email.split('@');
    if (local.length <= 2) return `${local[0]}***@${domain}`;
    return `${local.slice(0, 2)}${'*'.repeat(Math.min(5, local.length - 2))}@${domain}`;
};

export const getEmailConfig = async () => {
    const env = getEnvEmailConfig();
    const settings = await CompanySettings.findOne().select('+smtpUser +smtpPass');

    const host = env.host || settings?.smtpHost || 'smtp.gmail.com';
    const port = env.port || settings?.smtpPort || 587;
    const user = env.user || settings?.smtpUser || '';
    const pass = env.pass || settings?.smtpPass || '';
    const from = env.from || settings?.smtpFrom || user || '';
    const passwordResetEmail = env.resetEmail || settings?.passwordResetEmail || '';
    const enabled = Boolean(env.user && env.pass) || Boolean(settings?.smtpEnabled && user && pass);

    return {
        enabled,
        host,
        port,
        user,
        pass,
        from,
        passwordResetEmail,
        companyName: settings?.companyName || 'New Gunasinghe Hardware',
        emailResetSubject: settings?.emailResetSubject || '',
        emailResetBody: settings?.emailResetBody || '',
    };
};

const fillVars = (tpl, vars = {}) =>
    String(tpl || '').replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ''));

const escapeHtml = (str) =>
    String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

export const sendPasswordResetEmail = async ({ to, userEmail, userName, code }) => {
    const cfg = await getEmailConfig();

    if (!cfg.enabled || !cfg.user || !cfg.pass) {
        console.log(
            `[PASSWORD RESET] SMTP not configured — To: ${to} | Account: ${userEmail} | Code: ${code} (expires in 10 min)`
        );
        return { sent: false, reason: 'smtp_not_configured' };
    }

    const transporter = nodemailer.createTransport({
        host: cfg.host,
        port: cfg.port,
        secure: Number(cfg.port) === 465,
        auth: {
            user: cfg.user,
            pass: cfg.pass,
        },
    });

    const vars = {
        companyName: cfg.companyName,
        userName: userName || 'User',
        userEmail,
        code,
    };

    const subject = cfg.emailResetSubject?.trim()
        ? fillVars(cfg.emailResetSubject, vars)
        : `${cfg.companyName} — Password Reset Code (${code})`;

    const customText = cfg.emailResetBody?.trim()
        ? fillVars(cfg.emailResetBody, vars)
        : `Hello ${vars.userName},\n\nPassword reset requested for ${userEmail}. Your 6-digit verification code is: ${code}\n\nThis code expires in 10 minutes. If you did not request this reset, please ignore this email.`;

    const bodyHtml = cfg.emailResetBody?.trim()
        ? escapeHtml(customText)
              .replace(
                  escapeHtml(code),
                  `<strong style="font-size: 20px; letter-spacing: 4px; color: #0F2744; font-family: monospace;">${escapeHtml(code)}</strong>`
              )
              .replace(/\n/g, '<br/>')
        : `
            <p style="margin: 0 0 12px; font-size: 14px;">Hello${userName ? ` ${escapeHtml(userName)}` : ''},</p>
            <p style="margin: 0 0 16px; font-size: 13px; color: #475569;">
                A password reset was requested for the account <strong>${escapeHtml(userEmail)}</strong>.
                Use the 6-digit verification code below to reset the password:
            </p>
            <div style="background: #f4f7fb; border: 1px dashed #0F2744; border-radius: 10px; padding: 16px; text-align: center; margin: 20px 0;">
                <span style="font-size: 28px; font-weight: bold; letter-spacing: 8px; color: #0F2744; font-family: monospace;">${escapeHtml(code)}</span>
            </div>
            <p style="margin: 0; font-size: 12px; color: #64748b;">
                This code expires in <strong>10 minutes</strong>. If you did not request this reset, please ignore this email.
            </p>
        `;

    const html = `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
            <div style="background: #0F2744; color: #ffffff; padding: 20px 24px; border-bottom: 4px solid #EA6A12;">
                <h2 style="margin: 0; font-size: 18px;">${escapeHtml(cfg.companyName)}</h2>
                <p style="margin: 4px 0 0; font-size: 12px; color: #cbd5e1;">Password Reset Verification Code</p>
            </div>
            <div style="padding: 24px; background: #ffffff; color: #0f172a; font-size: 14px; line-height: 1.6;">
                ${bodyHtml}
            </div>
        </div>
    `;

    await transporter.sendMail({
        from: `"${cfg.companyName}" <${cfg.from || cfg.user}>`,
        to,
        subject,
        text: customText,
        html,
    });

    return { sent: true };
};
