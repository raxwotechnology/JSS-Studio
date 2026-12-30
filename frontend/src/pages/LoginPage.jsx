import React, { useState, useEffect } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
    Eye,
    EyeOff,
    Mail,
    Lock,
    ArrowRight,
    ArrowLeft,
    KeyRound,
    Receipt,
    Boxes,
    ShieldCheck
} from 'lucide-react';

import { authApi } from '../features/auth/authApi';
import { useAuthStore } from '../store/authStore';
import { useCompanySettings } from '../features/settings/useSettings';
import defaultLogo from '../images/logo.jpg';
import asipbookLogo from '../images/asipbook-logo-light.png';

const FEATURES = [
    { icon: Receipt, text: 'Fast billing & POS for every order.' },
    { icon: Boxes, text: 'Orders, stock & customers in one place.' },
    { icon: ShieldCheck, text: 'Secure account & easy payment tracking.' },
];

const Copyright = ({ className }) => (
    <p className={className}>
        © 2027 Asipbook. A Product of{' '}
        <a href="https://raxwo.lk/" target="_blank" rel="noopener noreferrer" className="font-bold hover:underline">
            Raxwo (Pvt) Ltd
        </a>. All rights reserved.
    </p>
);

// A printed bill with no words on it, so it suits any business
const BillArtwork = () => (
    <svg
        viewBox="0 0 300 560"
        aria-hidden="true"
        className="hidden xl:block absolute top-1/2 -translate-y-1/2 -right-24 min-[1360px]:-right-16 2xl:right-2 min-[1800px]:right-20 w-[280px] min-[1800px]:w-[330px] rotate-6"
    >
        <path
            d={`M0 0H300V545${Array.from({ length: 15 }, (_, i) => `L${290 - i * 20} 558L${280 - i * 20} 545`).join('')}Z`}
            fill="#F8FAFC"
        />
        <circle cx="150" cy="54" r="22" fill="#0F2744" />
        <rect x="95" y="90" width="110" height="9" rx="2" fill="#0F2744" />
        <rect x="115" y="107" width="70" height="6" rx="2" fill="#B6C2D1" />
        <path d="M28 138H272M28 356H272" stroke="#94A3B8" strokeWidth="2" strokeDasharray="6 5" />
        {[[120, 48], [92, 40], [138, 54], [76, 44], [108, 36]].map(([name, price], i) => (
            <g key={name}>
                <rect x="28" y={164 + i * 38} width={name} height="8" rx="2" fill="#475569" />
                <rect x={272 - price} y={164 + i * 38} width={price} height="8" rx="2" fill="#475569" />
            </g>
        ))}
        <rect x="28" y="380" width="244" height="46" rx="4" fill="#EA6A12" />
        <rect x="42" y="398" width="58" height="10" rx="2" fill="#fff" />
        <rect x="172" y="396" width="86" height="14" rx="2" fill="#fff" />
        <path
            d="M70 456v52M78 456v52M91 456v52M99 456v52M112 456v52M125 456v52M133 456v52M146 456v52M159 456v52M167 456v52M180 456v52M193 456v52M201 456v52M214 456v52M227 456v52"
            stroke="#0F2744"
            strokeWidth="4"
        />
    </svg>
);

export default function LoginPage() {
    const navigate = useNavigate();
    const { login, isAuthenticated } = useAuthStore();
    const { data: settingsRes } = useCompanySettings();

    const companySettings = settingsRes?.data || {};
    const companyName = companySettings.companyName || 'JSS Studio';
    const logoUrl = companySettings.logoUrl || defaultLogo;

    const [showPassword, setShowPassword] = useState(false);
    const [view, setView] = useState('login'); // 'login' | 'forgot' | 'reset'
    const [formData, setFormData] = useState({
        email: '',
        password: '',
    });
    const [resetEmail, setResetEmail] = useState('');
    const [resetCode, setResetCode] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmNewPassword, setConfirmNewPassword] = useState('');
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [sentToHint, setSentToHint] = useState('');
    const [emailSentStatus, setEmailSentStatus] = useState(true);

    // Fetch the dashboard code while the user is typing, so it opens immediately after sign-in
    useEffect(() => {
        import('./DashboardPage').catch(() => {});
        import('../components/reports/RevenueExpensesChart').catch(() => {});
    }, []);

    // Update browser title
    useEffect(() => {
        if (companyName) {
            document.title = `${companyName} ERP System - Sign In`;
        }
    }, [companyName]);

    // Login Mutation
    const loginMutation = useMutation({
        mutationFn: authApi.login,
        onSuccess: (response) => {
            const { token, ...user } = response.data;
            login(user, token);
            toast.success(`Welcome back, ${user.firstName || user.fullName || 'User'}!`);
            if (user.role === 'customer') {
                navigate('/price-checker');
            } else {
                navigate('/dashboard');
            }
        },
        onError: (error) => {
            const message = error.response?.data?.message || 'Login failed. Please check your credentials.';
            toast.error(message);
        },
    });

    const forgotMutation = useMutation({
        mutationFn: (email) => authApi.forgotPassword(email),
        onSuccess: (res) => {
            setSentToHint(res.sentTo || '');
            setEmailSentStatus(res.emailSent !== false);
            toast.success(res.message || 'Reset code sent!');
            setView('reset');
        },
        onError: (err) => {
            toast.error(err.response?.data?.message || 'Failed to send reset code');
        },
    });

    const resetMutation = useMutation({
        mutationFn: (payload) => authApi.resetPassword(payload),
        onSuccess: (res) => {
            toast.success(res.message || 'Password reset successfully!');
            setFormData((prev) => ({ ...prev, email: resetEmail, password: '' }));
            setResetCode('');
            setNewPassword('');
            setConfirmNewPassword('');
            setView('login');
        },
        onError: (err) => {
            toast.error(err.response?.data?.message || 'Failed to reset password');
        },
    });

    // If already logged in, redirect
    if (isAuthenticated) {
        const user = useAuthStore.getState().user;
        return <Navigate to={user?.role === 'customer' ? '/price-checker' : '/dashboard'} replace />;
    }

    const handleChange = (e) => {
        setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const handleLoginSubmit = (e) => {
        e.preventDefault();
        if (!formData.email || !formData.password) {
            toast.error('Please enter both email and password');
            return;
        }
        loginMutation.mutate({
            email: formData.email.trim(),
            password: formData.password,
        });
    };

    const handleForgotSubmit = (e) => {
        e.preventDefault();
        const target = (resetEmail || '').trim();
        if (!target) {
            toast.error('Please enter your account email address');
            return;
        }
        forgotMutation.mutate(target);
    };

    const handleResetSubmit = (e) => {
        e.preventDefault();
        if (!resetCode.trim() || resetCode.trim().length !== 6) {
            toast.error('Please enter the 6-digit verification code');
            return;
        }
        if (newPassword.length < 8) {
            toast.error('New password must be at least 8 characters');
            return;
        }
        if (newPassword !== confirmNewPassword) {
            toast.error('Passwords do not match');
            return;
        }
        resetMutation.mutate({
            email: resetEmail.trim(),
            code: resetCode.trim(),
            newPassword,
        });
    };

    const companyDomain = companyName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'company';

    return (
        <div className="min-h-screen w-full bg-[#F4F7FB] text-gray-800 flex flex-col lg:flex-row selection:bg-primary-600 selection:text-white">
            {/* ── LEFT BRAND PANEL (a short banner on phones) ── */}
            <div className="relative overflow-hidden lg:w-[55%] flex flex-col p-6 sm:p-8 lg:p-12 min-[1800px]:pl-20 bg-[#0F2744] text-white">
                <BillArtwork />

                <div className="relative my-auto max-w-[460px]">
                    <img src={asipbookLogo} alt="Asipbook Business Management System" className="w-36 sm:w-44 lg:w-52" />
                    <h1 className="mt-5 lg:mt-8 text-xl sm:text-2xl lg:text-[28px] text-balance font-bold tracking-tight leading-tight break-words">
                        {companySettings.loginTitle || `${companyName} – Photography Studio`}
                    </h1>
                    <ul className="hidden sm:block mt-6 lg:mt-8 space-y-4">
                        {FEATURES.map((f) => (
                            <li key={f.text} className="flex items-center gap-3.5 text-sm lg:text-base text-slate-200">
                                <f.icon size={20} strokeWidth={1.8} className="flex-shrink-0 text-[#F59A56]" />
                                {f.text}
                            </li>
                        ))}
                    </ul>
                </div>

                <Copyright className="relative hidden lg:block text-xs text-slate-300" />
            </div>

            <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-8">
                {/* ── RIGHT AUTH CARD COLUMN (Sign In Only) ── */}
                <div className="w-full max-w-md my-auto">
                    <div className="bg-white rounded-2xl border border-[#DCE4EE] shadow-sm p-6 md:p-9">
                        
                        {/* Title and Subtitle */}
                        <div className="mb-6">
                            <img src={logoUrl} alt={companyName} className="h-16 max-w-[180px] object-contain rounded-xl mb-4" />
                            <h2 className="text-xl md:text-2xl font-bold text-gray-900 tracking-tight">
                                {view === 'login' ? 'Sign In' : view === 'forgot' ? 'Forgot Password' : 'Reset Password'}
                            </h2>
                            <p className="text-xs md:text-sm text-gray-500 mt-1 font-normal">
                                {view === 'login'
                                    ? `Enter your credentials to access your ${companyName} account.`
                                    : view === 'forgot'
                                    ? 'Enter your account email to receive a 6-digit verification code.'
                                    : `Enter the 6-digit code sent to ${sentToHint || 'the recovery email'} and set a new password.`}
                            </p>
                        </div>

                        {/* ── SIGN IN FORM ── */}
                        {view === 'login' && (
                        <form onSubmit={handleLoginSubmit} className="space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1.5">
                                    Email Address
                                </label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                                        <Mail size={17} strokeWidth={1.8} />
                                    </div>
                                    <input
                                        type="email"
                                        name="email"
                                        required
                                        value={formData.email}
                                        onChange={handleChange}
                                        placeholder={`admin@${companyDomain}.com`}
                                        className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-300 rounded-xl text-sm font-normal focus:outline-none focus:ring-2 focus:ring-primary-500/25 focus:border-primary-600 transition text-gray-900 placeholder-gray-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="block text-xs font-medium text-gray-700">
                                        Password
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setResetEmail(formData.email || '');
                                            setView('forgot');
                                        }}
                                        className="text-xs font-medium text-primary-700 hover:text-primary-900 hover:underline transition"
                                    >
                                        Forgot password?
                                    </button>
                                </div>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                                        <Lock size={17} strokeWidth={1.8} />
                                    </div>
                                    <input
                                        type={showPassword ? 'text' : 'password'}
                                        name="password"
                                        required
                                        value={formData.password}
                                        onChange={handleChange}
                                        placeholder="Enter your password"
                                        className="w-full pl-10 pr-10 py-2.5 bg-white border border-gray-300 rounded-xl text-sm font-normal focus:outline-none focus:ring-2 focus:ring-primary-500/25 focus:border-primary-600 transition text-gray-900 placeholder-gray-500"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 transition"
                                    >
                                        {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                                    </button>
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={loginMutation.isPending}
                                className="w-full mt-2 py-3 px-6 rounded-xl bg-[#0F2744] text-white font-semibold text-sm hover:bg-[#1B3D66] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary-600 active:scale-[0.99] transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                                {loginMutation.isPending ? (
                                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                ) : (
                                    <>
                                        <span>Sign In</span>
                                        <ArrowRight size={17} />
                                    </>
                                )}
                            </button>

                            <div className="pt-2 text-center">
                                <p className="text-xs text-gray-500 font-normal">
                                    Protected system • Contact administrator for account access
                                </p>
                            </div>
                        </form>
                        )}

                        {/* ── FORGOT PASSWORD STEP 1: REQUEST CODE ── */}
                        {view === 'forgot' && (
                        <form onSubmit={handleForgotSubmit} className="space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1.5">
                                    Account Email Address
                                </label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                                        <Mail size={17} strokeWidth={1.8} />
                                    </div>
                                    <input
                                        type="email"
                                        required
                                        value={resetEmail}
                                        onChange={(e) => setResetEmail(e.target.value)}
                                        placeholder={`admin@${companyDomain}.com`}
                                        className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-300 rounded-xl text-sm font-normal focus:outline-none focus:ring-2 focus:ring-primary-500/25 focus:border-primary-600 transition text-gray-900 placeholder-gray-500"
                                    />
                                </div>
                                <p className="text-[11px] text-gray-500 mt-1.5">
                                    The 6-digit code will be sent to the recovery email configured in Settings.
                                </p>
                            </div>

                            <button
                                type="submit"
                                disabled={forgotMutation.isPending}
                                className="w-full py-3 px-6 rounded-xl bg-[#0F2744] text-white font-semibold text-sm hover:bg-[#1B3D66] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary-600 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                                {forgotMutation.isPending ? (
                                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                ) : (
                                    <>
                                        <span>Send Reset Code</span>
                                        <ArrowRight size={17} />
                                    </>
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={() => setView('login')}
                                className="w-full py-2 text-xs font-medium text-gray-600 hover:text-gray-900 flex items-center justify-center gap-1.5 transition"
                            >
                                <ArrowLeft size={14} /> Back to Sign In
                            </button>
                        </form>
                        )}

                        {/* ── FORGOT PASSWORD STEP 2: ENTER CODE & NEW PASSWORD ── */}
                        {view === 'reset' && (
                        <form onSubmit={handleResetSubmit} className="space-y-4">
                            {!emailSentStatus && (
                                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                                    Email (SMTP) is not configured yet in Settings. The 6-digit code was printed to the backend server console for now.
                                </div>
                            )}

                            <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1.5">
                                    6-Digit Verification Code
                                </label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                                        <KeyRound size={17} strokeWidth={1.8} />
                                    </div>
                                    <input
                                        type="text"
                                        inputMode="numeric"
                                        maxLength={6}
                                        required
                                        value={resetCode}
                                        onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                        placeholder="123456"
                                        className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-300 rounded-xl text-sm font-mono tracking-[0.35em] focus:outline-none focus:ring-2 focus:ring-primary-500/25 focus:border-primary-600 transition text-gray-900 placeholder-gray-300"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1.5">
                                    New Password
                                </label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                                        <Lock size={17} strokeWidth={1.8} />
                                    </div>
                                    <input
                                        type={showNewPassword ? 'text' : 'password'}
                                        required
                                        minLength={8}
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        placeholder="Min. 8 characters"
                                        className="w-full pl-10 pr-10 py-2.5 bg-white border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/25 focus:border-primary-600 transition text-gray-900 placeholder-gray-500"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowNewPassword((v) => !v)}
                                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600"
                                    >
                                        {showNewPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-gray-700 mb-1.5">
                                    Confirm New Password
                                </label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                                        <Lock size={17} strokeWidth={1.8} />
                                    </div>
                                    <input
                                        type={showNewPassword ? 'text' : 'password'}
                                        required
                                        minLength={8}
                                        value={confirmNewPassword}
                                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                                        placeholder="Re-enter new password"
                                        className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/25 focus:border-primary-600 transition text-gray-900 placeholder-gray-500"
                                    />
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={resetMutation.isPending}
                                className="w-full py-3 px-6 rounded-xl bg-[#0F2744] text-white font-semibold text-sm hover:bg-[#1B3D66] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-primary-600 transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                                {resetMutation.isPending ? (
                                    <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                ) : (
                                    <>
                                        <span>Reset Password</span>
                                        <ArrowRight size={17} />
                                    </>
                                )}
                            </button>

                            <div className="flex items-center justify-between pt-1 text-xs">
                                <button
                                    type="button"
                                    onClick={() => setView('login')}
                                    className="font-medium text-gray-600 hover:text-gray-900 flex items-center gap-1"
                                >
                                    <ArrowLeft size={13} /> Back to Sign In
                                </button>
                                <button
                                    type="button"
                                    disabled={forgotMutation.isPending}
                                    onClick={() => forgotMutation.mutate(resetEmail.trim())}
                                    className="font-medium text-primary-700 hover:text-primary-900 hover:underline disabled:opacity-50"
                                >
                                    Resend Code
                                </button>
                            </div>
                        </form>
                        )}

                    </div>
                </div>

                <Copyright className="lg:hidden pt-6 text-xs text-gray-500 text-center" />
            </div>
        </div>
    );
}
