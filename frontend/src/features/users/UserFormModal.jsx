import { useState, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { ShieldCheck, Lock } from 'lucide-react';

import Modal from '../../components/ui/Modal';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import { useCreateUser, useUpdateUser } from './useUsers';
import {
    ROLES,
    ACCESS_MODULES,
    ACTION_PERMISSIONS,
    DEFAULT_ROLE_MODULES,
    getRoleConfig,
} from './roleConfig';

const createSchema = z.object({
    firstName: z.string().min(1, 'First name required').max(50),
    lastName: z.string().min(1, 'Last name required').max(50),
    email: z.string().email('Invalid email'),
    password: z.string()
        .min(8, 'Password must be at least 8 characters')
        .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
        .regex(/[a-z]/, 'Must contain at least one lowercase letter')
        .regex(/[0-9]/, 'Must contain at least one number'),
    phone: z.string().optional().or(z.literal('')),
    role: z.string().min(1, 'Select a role'),
    isActive: z.boolean().optional(),
    nic: z.string().optional().or(z.literal('')),
    address: z.string().optional().or(z.literal('')),
});

const updateSchema = z.object({
    firstName: z.string().min(1).max(50),
    lastName: z.string().min(1).max(50),
    phone: z.string().optional().or(z.literal('')),
    role: z.string().min(1),
    isActive: z.boolean().optional(),
    nic: z.string().optional().or(z.literal('')),
    address: z.string().optional().or(z.literal('')),
});

export default function UserFormModal({
    isOpen,
    onClose,
    user = null,
    focusAccess = false,
}) {
    const isEdit = !!user;
    const accessSectionRef = useRef(null);

    const [selectedRole, setSelectedRole] = useState('staff');
    const [useCustomAccess, setUseCustomAccess] = useState(false);
    const [allowedModules, setAllowedModules] = useState([]);
    const [permissions, setPermissions] = useState([]);

    const createMutation = useCreateUser();
    const updateMutation = useUpdateUser();

    const { register, handleSubmit, reset, watch, formState: { errors } } = useForm({
        resolver: zodResolver(isEdit ? updateSchema : createSchema),
        defaultValues: {
            firstName: '',
            lastName: '',
            email: '',
            password: '',
            phone: '',
            role: 'staff',
            isActive: true,
            nic: '',
            address: '',
        },
    });

    const roleValue = watch('role');

    useEffect(() => {
        if (isOpen && user) {
            const r = user.role || 'staff';
            reset({
                firstName: user.firstName || '',
                lastName: user.lastName || '',
                phone: user.phone || '',
                role: r,
                isActive: user.isActive !== false,
                nic: user.nic || '',
                address: user.address || '',
            });
            setSelectedRole(r);
            const hasCustom = Boolean(user.useCustomAccess) || (focusAccess && r !== 'admin');
            setUseCustomAccess(r === 'admin' ? false : hasCustom);
            setAllowedModules(
                user.useCustomAccess && Array.isArray(user.allowedModules)
                    ? user.allowedModules
                    : [...(DEFAULT_ROLE_MODULES[r] || ['dashboard'])]
            );
            setPermissions(Array.isArray(user.permissions) ? user.permissions : []);
        } else if (isOpen) {
            reset({
                firstName: '',
                lastName: '',
                email: '',
                password: '',
                phone: '',
                role: 'staff',
                isActive: true,
                nic: '',
                address: '',
            });
            setSelectedRole('staff');
            setUseCustomAccess(false);
            setAllowedModules([...(DEFAULT_ROLE_MODULES.staff || ['dashboard'])]);
            setPermissions([]);
        }
    }, [isOpen, user, focusAccess, reset]);

    useEffect(() => {
        if (isOpen && focusAccess && accessSectionRef.current) {
            setTimeout(() => {
                accessSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 150);
        }
    }, [isOpen, focusAccess]);

    useEffect(() => {
        setSelectedRole(roleValue);
        if (roleValue === 'admin') {
            setUseCustomAccess(false);
        }
    }, [roleValue]);

    const toggleCustomAccess = (checked) => {
        setUseCustomAccess(checked);
        if (checked && allowedModules.length === 0) {
            setAllowedModules([...(DEFAULT_ROLE_MODULES[selectedRole] || ['dashboard'])]);
        }
    };

    const toggleModule = (key) => {
        setAllowedModules((prev) =>
            prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
        );
    };

    const togglePermission = (key) => {
        setPermissions((prev) =>
            prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
        );
    };

    const selectAllModules = () => setAllowedModules(ACCESS_MODULES.map((m) => m.key));
    const clearAllModules = () => setAllowedModules([]);
    const resetToRoleDefault = () =>
        setAllowedModules([...(DEFAULT_ROLE_MODULES[selectedRole] || ['dashboard'])]);

    const onSubmit = async (data) => {
        const isAdmin = data.role === 'admin';
        const accessPayload = {
            useCustomAccess: isAdmin ? false : useCustomAccess,
            allowedModules: isAdmin ? [] : (useCustomAccess ? allowedModules : []),
            permissions: isAdmin ? ['adjust_stock', 'manage_prices', 'approve_po', 'manage_users'] : permissions,
        };

        try {
            if (isEdit) {
                await updateMutation.mutateAsync({
                    id: user._id,
                    data: {
                        firstName: data.firstName,
                        lastName: data.lastName,
                        phone: data.phone || undefined,
                        role: data.role,
                        isActive: data.isActive,
                        nic: data.nic,
                        address: data.address,
                        ...accessPayload,
                    },
                });
            } else {
                await createMutation.mutateAsync({
                    firstName: data.firstName,
                    lastName: data.lastName,
                    email: data.email,
                    password: data.password,
                    phone: data.phone || undefined,
                    role: data.role,
                    nic: data.nic,
                    address: data.address,
                    ...accessPayload,
                });
            }
            onClose();
        } catch { }
    };

    const roleConfig = getRoleConfig(selectedRole);
    const roleOptions = ROLES.map((r) => ({ value: r.value, label: r.label }));
    const isLoading = createMutation.isPending || updateMutation.isPending;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={isEdit ? `Edit User — ${user?.firstName} ${user?.lastName}` : 'Add New User'}
            size="xl"
        >
            <form onSubmit={handleSubmit(onSubmit)}>
                <div className="px-7 py-6 space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                        <Input label="First Name" required error={errors.firstName?.message} {...register('firstName')} />
                        <Input label="Last Name" required error={errors.lastName?.message} {...register('lastName')} />
                    </div>

                    {!isEdit && (
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                                <Input label="Email" type="email" required error={errors.email?.message} {...register('email')} />
                                <Input
                                    label="Password"
                                    type="password"
                                    required
                                    error={errors.password?.message}
                                    placeholder="Min 8 chars, 1 Uppercase, 1 Number"
                                    {...register('password')}
                                />
                            </div>
                            <p className="text-xs text-amber-700 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                                Requirements: 8+ characters, uppercase, lowercase, and a number.
                            </p>
                        </div>
                    )}

                    {isEdit && (
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">Email (read-only)</label>
                            <p className="px-3 py-2 bg-gray-50 rounded-lg text-sm text-gray-700 border border-gray-200">{user?.email}</p>
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                        <Input label="Phone" type="tel" {...register('phone')} />
                        <Input label="NIC Number" placeholder="e.g. 199012345678" {...register('nic')} />
                    </div>

                    <Input label="Address" placeholder="Home or Office address" {...register('address')} />

                    <div className="pt-4 border-t border-gray-100 space-y-3">
                        <Select
                            label="Role"
                            required
                            options={roleOptions}
                            error={errors.role?.message}
                            {...register('role')}
                        />
                        <div
                            className="p-3 rounded-lg border text-sm"
                            style={{ borderColor: roleConfig.color, backgroundColor: `${roleConfig.color}10` }}
                        >
                            <p className="font-medium" style={{ color: roleConfig.color }}>{roleConfig.label}</p>
                            <p className="text-gray-700 mt-0.5 text-xs">{roleConfig.description}</p>
                        </div>
                    </div>

                    {/* ── Custom Access Section ── */}
                    <div ref={accessSectionRef} className="pt-4 border-t border-gray-100 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <ShieldCheck size={18} className="text-indigo-600" />
                                <div>
                                    <h4 className="text-sm font-semibold text-gray-900">Custom Access &amp; Permissions</h4>
                                    <p className="text-xs text-gray-500">
                                        Control exactly which pages and actions this user can access
                                    </p>
                                </div>
                            </div>
                        </div>

                        {selectedRole === 'admin' ? (
                            <div className="flex items-center gap-2 text-xs text-gray-600 bg-gray-50 border border-gray-200 rounded-lg p-3">
                                <Lock size={14} className="text-gray-400 flex-shrink-0" />
                                <span>Administrators always have full access to every module and action.</span>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                <label className="flex items-center gap-2.5 p-3 rounded-lg border border-indigo-200 bg-indigo-50/60 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={useCustomAccess}
                                        onChange={(e) => toggleCustomAccess(e.target.checked)}
                                        className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                                    />
                                    <div>
                                        <span className="text-sm font-medium text-indigo-900">
                                            Enable Custom Access
                                        </span>
                                        <span className="block text-xs text-indigo-700">
                                            Override default role menu access and select specific modules below
                                        </span>
                                    </div>
                                </label>

                                {useCustomAccess && (
                                    <div className="space-y-5 p-4 rounded-xl border border-gray-200 bg-gray-50/50">
                                        <div>
                                            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                                                <p className="text-xs font-semibold uppercase tracking-wider text-gray-600">
                                                    Allowed Modules ({allowedModules.length}/{ACCESS_MODULES.length})
                                                </p>
                                                <div className="flex flex-wrap gap-2 text-xs">
                                                    <button
                                                        type="button"
                                                        onClick={selectAllModules}
                                                        className="text-indigo-600 hover:underline font-medium"
                                                    >
                                                        Select All
                                                    </button>
                                                    <span className="text-gray-300">|</span>
                                                    <button
                                                        type="button"
                                                        onClick={resetToRoleDefault}
                                                        className="text-gray-600 hover:underline"
                                                    >
                                                        Role Default
                                                    </button>
                                                    <span className="text-gray-300">|</span>
                                                    <button
                                                        type="button"
                                                        onClick={clearAllModules}
                                                        className="text-red-600 hover:underline"
                                                    >
                                                        Clear All
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                                {ACCESS_MODULES.map((mod) => {
                                                    const checked = allowedModules.includes(mod.key);
                                                    return (
                                                        <label
                                                            key={mod.key}
                                                            className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition ${
                                                                checked
                                                                    ? 'bg-white border-indigo-400 shadow-sm'
                                                                    : 'bg-white/60 border-gray-200 hover:border-gray-300'
                                                            }`}
                                                        >
                                                            <input
                                                                type="checkbox"
                                                                checked={checked}
                                                                onChange={() => toggleModule(mod.key)}
                                                                className="mt-0.5 w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                                                            />
                                                            <div className="min-w-0">
                                                                <p className="text-xs font-semibold text-gray-900">{mod.label}</p>
                                                                <p className="text-[11px] text-gray-500 leading-snug">{mod.description}</p>
                                                            </div>
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        <div className="pt-4 border-t border-gray-200">
                                            <p className="text-xs font-semibold uppercase tracking-wider text-gray-600 mb-3">
                                                Special Action Permissions
                                            </p>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                                {ACTION_PERMISSIONS.map((perm) => {
                                                    const checked = permissions.includes(perm.key);
                                                    return (
                                                        <label
                                                            key={perm.key}
                                                            className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition ${
                                                                checked
                                                                    ? 'bg-white border-emerald-400 shadow-sm'
                                                                    : 'bg-white/60 border-gray-200 hover:border-gray-300'
                                                            }`}
                                                        >
                                                            <input
                                                                type="checkbox"
                                                                checked={checked}
                                                                onChange={() => togglePermission(perm.key)}
                                                                className="mt-0.5 w-4 h-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                                                            />
                                                            <div className="min-w-0">
                                                                <p className="text-xs font-semibold text-gray-900">{perm.label}</p>
                                                                <p className="text-[11px] text-gray-500 leading-snug">{perm.description}</p>
                                                            </div>
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {isEdit && (
                        <label className="flex items-center gap-2 text-sm pt-2">
                            <input type="checkbox" {...register('isActive')} />
                            Active (uncheck to deactivate this user from logging in)
                        </label>
                    )}
                </div>

                <div className="sticky bottom-0 flex justify-end gap-3 px-7 py-4 border-t bg-gray-50">
                    <Button variant="outline" type="button" onClick={onClose} disabled={isLoading}>
                        Cancel
                    </Button>
                    <Button type="submit" variant="primary" loading={isLoading}>
                        {isEdit ? 'Update User' : 'Create User'}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
