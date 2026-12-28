import { Link } from 'react-router-dom';
import { ShieldCheck, Users, UserCog } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { ROLES, DEFAULT_ROLE_MODULES, ACCESS_MODULES } from '../features/users/roleConfig';
import { useUsers } from '../features/users/useUsers';

const getModuleLabel = (key) => ACCESS_MODULES.find((m) => m.key === key)?.label || key;

export default function RolesPage({ embedded = false, onConfigureUsers }) {
    const { data } = useUsers({ limit: 500 });
    const users = data?.data || [];

    const countForRole = (role) => users.filter((u) => u.role === role && u.isActive).length;
    const customCount = users.filter((u) => u.useCustomAccess && u.isActive).length;

    return (
        <div>
            {!embedded && (
                <PageHeader
                    title="Roles & Permissions"
                    description="View system roles and configure custom access per user"
                    actions={
                        <Link to="/users">
                            <Button variant="primary">
                                <UserCog size={16} className="mr-1.5" /> Configure Custom Access
                            </Button>
                        </Link>
                    }
                />
            )}

            <Card className="p-4 mb-5 bg-indigo-50 border-indigo-200 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-indigo-900">
                    <strong>Custom Access is enabled:</strong> Each user starts with their role&apos;s default modules. To grant or restrict specific modules and permissions for any individual user, go to <strong>Staff / Users</strong> and click the <strong>Shield</strong> icon.
                    {customCount > 0 && (
                        <span className="ml-2 inline-block px-2 py-0.5 bg-indigo-100 text-indigo-800 rounded-full text-xs font-medium">
                            {customCount} user{customCount === 1 ? '' : 's'} with custom access
                        </span>
                    )}
                </p>
                {embedded && onConfigureUsers && (
                    <Button variant="primary" size="sm" onClick={onConfigureUsers} className="whitespace-nowrap shrink-0">
                        <UserCog size={15} className="mr-1.5" /> Configure Custom Access
                    </Button>
                )}
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {ROLES.map((role) => {
                    const defaultModules = DEFAULT_ROLE_MODULES[role.value] || [];
                    return (
                        <Card key={role.value} className="p-5">
                            <div className="flex items-start justify-between mb-3">
                                <div className="flex items-center gap-3">
                                    <div
                                        className="w-10 h-10 rounded-lg flex items-center justify-center text-white shrink-0"
                                        style={{ backgroundColor: role.color }}
                                    >
                                        <ShieldCheck size={20} />
                                    </div>
                                    <div>
                                        <h3 className="font-semibold text-gray-900">{role.label}</h3>
                                        <p className="text-xs text-gray-500 font-mono">{role.value}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-1 text-sm font-medium text-gray-600">
                                    <Users size={15} /> {countForRole(role.value)}
                                </div>
                            </div>
                            <p className="text-sm text-gray-700 mb-3">{role.description}</p>
                            <div className="space-y-2.5">
                                <div>
                                    <p className="text-xs font-semibold text-gray-500 uppercase mb-1.5">Default Modules</p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {defaultModules.map((m) => (
                                            <span key={m} className="text-xs font-medium px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded">
                                                {getModuleLabel(m)}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                                <div>
                                    <p className="text-xs font-semibold text-gray-500 uppercase mb-1.5">Capabilities</p>
                                    <div className="flex flex-wrap gap-1.5">
                                        {role.permissions.map((p) => (
                                            <span key={p} className="text-xs px-2 py-0.5 bg-gray-100 text-gray-700 rounded">
                                                {p.replace(/_/g, ' ')}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </Card>
                    );
                })}
            </div>
        </div>
    );
}
