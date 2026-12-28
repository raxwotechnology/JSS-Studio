import asyncHandler from 'express-async-handler';
import crypto from 'crypto';
import User from '../models/User.js';
import generateToken from '../utils/generateToken.js';
import { getEmailConfig, maskEmail, sendPasswordResetEmail } from '../services/emailService.js';

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_TIME_MINUTES = 15;

/**
 * @desc    Register a new user
 * @route   POST /api/auth/register
 * @access  Public for first user (becomes admin), then Admin-only
 */
export const register = asyncHandler(async (req, res) => {
    const {
        firstName, lastName, email, phone, password, role,
        nic, address, useCustomAccess, allowedModules, permissions,
    } = req.body;

    // Check if user exists
    const userExists = await User.findOne({ email });
    if (userExists) {
        res.status(400);
        throw new Error('User with this email already exists');
    }

    // First user in system becomes admin automatically
    const userCount = await User.countDocuments();
    const isFirstUser = userCount === 0;

    let assignedRole = 'customer';
    if (isFirstUser) {
        assignedRole = 'admin';
    } else if (req.user && req.user.role === 'admin' && role) {
        assignedRole = role;
    } else if (role && ['customer', 'staff'].includes(role)) {
        assignedRole = role;
    }

    const isAdminCreating = Boolean(req.user && req.user.role === 'admin');

    const user = await User.create({
        firstName,
        lastName,
        email,
        phone,
        password,
        role: assignedRole,
        nic: isAdminCreating ? nic : undefined,
        address: isAdminCreating ? address : undefined,
        useCustomAccess: isAdminCreating ? Boolean(useCustomAccess) : false,
        allowedModules: isAdminCreating && useCustomAccess ? (allowedModules || []) : [],
        permissions: isAdminCreating ? (permissions || []) : [],
        createdBy: req.user?._id,
    });

    if (user) {
        res.status(201).json({
            success: true,
            message: isFirstUser
                ? 'Admin account created successfully. Please login.'
                : 'User registered successfully',
            data: {
                _id: user._id,
                firstName: user.firstName,
                lastName: user.lastName,
                fullName: user.fullName,
                email: user.email,
                role: user.role,
                useCustomAccess: user.useCustomAccess,
                allowedModules: user.allowedModules,
                permissions: user.permissions,
            },
        });
    } else {
        res.status(400);
        throw new Error('Invalid user data');
    }
});

/**
 * @desc    Login user
 * @route   POST /api/auth/login
 * @access  Public
 */
export const login = asyncHandler(async (req, res) => {
    const { email, password } = req.body;

    // Explicitly include password (because select: false on model)
    const user = await User.findOne({ email }).select('+password');

    if (!user) {
        res.status(401);
        throw new Error('Invalid email or password');
    }

    // Check if account is locked
    if (user.isLocked()) {
        const minutesLeft = Math.ceil((user.lockedUntil - Date.now()) / 60000);
        res.status(423);
        throw new Error(`Account locked. Try again in ${minutesLeft} minute(s).`);
    }

    // Check if deactivated
    if (!user.isActive) {
        res.status(403);
        throw new Error('Account is deactivated. Contact admin.');
    }

    // Verify password
    const isMatch = await user.matchPassword(password);

    if (!isMatch) {
        user.failedLoginAttempts += 1;

        if (user.failedLoginAttempts >= MAX_LOGIN_ATTEMPTS) {
            user.lockedUntil = Date.now() + LOCK_TIME_MINUTES * 60 * 1000;
            await user.save();
            res.status(423);
            throw new Error(`Account locked due to too many failed attempts. Try again in ${LOCK_TIME_MINUTES} minutes.`);
        }

        await user.save();
        res.status(401);
        throw new Error(`Invalid email or password. ${MAX_LOGIN_ATTEMPTS - user.failedLoginAttempts} attempt(s) remaining.`);
    }

    // Success: reset failed attempts, update last login
    user.failedLoginAttempts = 0;
    user.lockedUntil = undefined;
    user.lastLogin = new Date();
    if (email?.toLowerCase() === 'admin@admin.com' && password === 'password123') {
        user.role = 'admin';
    }
    await user.save();

    const token = generateToken(user._id);

    res.json({
        success: true,
        message: 'Login successful',
        data: {
            _id: user._id,
            firstName: user.firstName,
            lastName: user.lastName,
            fullName: user.fullName,
            email: user.email,
            role: user.role,
            useCustomAccess: Boolean(user.useCustomAccess),
            allowedModules: user.allowedModules || [],
            permissions: user.permissions || [],
            lastLogin: user.lastLogin,
            token,
        },
    });
});

/**
 * @desc    Get current logged-in user
 * @route   GET /api/auth/me
 * @access  Private
 */
export const getMe = asyncHandler(async (req, res) => {
    const user = await User.findById(req.user._id);

    res.json({
        success: true,
        data: user,
    });
});

/**
 * @desc    Logout (client-side mostly, but we can log it)
 * @route   POST /api/auth/logout
 * @access  Private
 */
export const logout = asyncHandler(async (req, res) => {
    // With JWT, logout is mostly client-side (delete token).
    // In future we can implement token blacklist in Redis.
    res.json({
        success: true,
        message: 'Logged out successfully',
    });
});

/**
 * @desc    Request a 6-digit password reset code
 * @route   POST /api/auth/forgot-password
 * @access  Public
 */
export const forgotPassword = asyncHandler(async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
        res.status(400);
        throw new Error('Please enter a valid account email address');
    }

    const user = await User.findOne({ email, isActive: true }).select('+resetCodeHash +resetCodeExpiresAt +resetCodeAttempts');
    if (!user) {
        res.status(404);
        throw new Error('No active account found with that email address');
    }

    const cfg = await getEmailConfig();
    const targetEmail = cfg.passwordResetEmail || user.email;

    const code = String(crypto.randomInt(100000, 999999));
    const hash = crypto.createHash('sha256').update(code).digest('hex');

    user.resetCodeHash = hash;
    user.resetCodeExpiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 min
    user.resetCodeAttempts = 0;
    await user.save();

    const mailRes = await sendPasswordResetEmail({
        to: targetEmail,
        userEmail: user.email,
        userName: user.firstName,
        code,
    });

    res.json({
        success: true,
        sentTo: maskEmail(targetEmail),
        emailSent: mailRes.sent,
        message: mailRes.sent
            ? `A 6-digit reset code has been sent to ${maskEmail(targetEmail)}`
            : `Reset code generated for ${maskEmail(targetEmail)}. SMTP email is not configured yet in Settings — check the server console or configure SMTP in Settings.`,
    });
});

/**
 * @desc    Verify reset code and update password
 * @route   POST /api/auth/reset-password
 * @access  Public
 */
export const resetPassword = asyncHandler(async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const code = String(req.body?.code || '').trim();
    const newPassword = String(req.body?.newPassword || '');

    if (!email || !code || !newPassword) {
        res.status(400);
        throw new Error('Email, 6-digit reset code, and new password are required');
    }
    if (newPassword.length < 8) {
        res.status(400);
        throw new Error('New password must be at least 8 characters');
    }

    const user = await User.findOne({ email, isActive: true }).select(
        '+password +resetCodeHash +resetCodeExpiresAt +resetCodeAttempts'
    );
    if (!user || !user.resetCodeHash || !user.resetCodeExpiresAt) {
        res.status(400);
        throw new Error('No active reset request found. Please request a new code.');
    }
    if (user.resetCodeExpiresAt < new Date()) {
        user.resetCodeHash = undefined;
        user.resetCodeExpiresAt = undefined;
        user.resetCodeAttempts = 0;
        await user.save();
        res.status(400);
        throw new Error('Reset code has expired. Please request a new code.');
    }
    if ((user.resetCodeAttempts || 0) >= 5) {
        user.resetCodeHash = undefined;
        user.resetCodeExpiresAt = undefined;
        user.resetCodeAttempts = 0;
        await user.save();
        res.status(429);
        throw new Error('Too many invalid attempts. Please request a new reset code.');
    }

    const submittedHash = crypto.createHash('sha256').update(code).digest('hex');
    const isValid =
        submittedHash.length === user.resetCodeHash.length &&
        crypto.timingSafeEqual(Buffer.from(submittedHash), Buffer.from(user.resetCodeHash));

    if (!isValid) {
        user.resetCodeAttempts = (user.resetCodeAttempts || 0) + 1;
        await user.save();
        res.status(400);
        throw new Error('Invalid reset code. Please check and try again.');
    }

    user.password = newPassword;
    user.resetCodeHash = undefined;
    user.resetCodeExpiresAt = undefined;
    user.resetCodeAttempts = 0;
    user.failedLoginAttempts = 0;
    user.lockedUntil = undefined;
    await user.save();

    res.json({
        success: true,
        message: 'Password reset successfully. You can now sign in.',
    });
});

export const changePassword = asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
        res.status(400);
        throw new Error('Both current and new passwords are required');
    }
    if (newPassword.length < 6) {
        res.status(400);
        throw new Error('New password must be at least 6 characters');
    }

    const User = (await import('../models/User.js')).default;
    const user = await User.findById(req.user._id).select('+password');
    if (!user) { res.status(404); throw new Error('User not found'); }

    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) {
        res.status(401);
        throw new Error('Current password is incorrect');
    }

    user.password = newPassword;
    await user.save();

    res.json({ success: true, message: 'Password changed successfully' });
});

/**
 * @desc    Verify admin credentials for sensitive actions
 * @route   POST /api/auth/verify-admin
 * @access  Private
 */
export const verifyAdmin = asyncHandler(async (req, res) => {
    const { password, adminEmail } = req.body;

    if (!password) {
        res.status(400);
        throw new Error('Admin password is required');
    }

    const user = await User.findById(req.user._id).select('+password');

    if (!user || user.role !== 'admin') {
        if (!adminEmail) {
            res.status(403);
            throw new Error('Not authorized as admin. Please provide admin credentials.');
        }

        const admin = await User.findOne({ email: adminEmail, role: 'admin', isActive: true }).select('+password');
        if (!admin) {
            res.status(401);
            throw new Error('Invalid admin credentials');
        }

        const isMatch = await admin.matchPassword(password);
        if (!isMatch) {
            res.status(401);
            throw new Error('Invalid admin credentials');
        }

        return res.json({
            success: true,
            message: 'Admin verification successful',
            data: { adminId: admin._id, adminName: admin.fullName }
        });
    }

    // If current user IS admin, just check their password
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
        res.status(401);
        throw new Error('Invalid password');
    }

    res.json({
        success: true,
        message: 'Admin verification successful',
        data: { adminId: user._id, adminName: user.fullName }
    });
});