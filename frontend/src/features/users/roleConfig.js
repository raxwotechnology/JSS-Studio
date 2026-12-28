export const ACCESS_MODULES = [
    {
        key: 'dashboard',
        label: 'Dashboard',
        description: 'Overview & KPI summary',
        prefixes: ['/dashboard'],
    },
    {
        key: 'customers',
        label: 'Customers',
        description: 'Manage customers & view balances',
        prefixes: ['/customers'],
    },
    {
        key: 'suppliers',
        label: 'Suppliers',
        description: 'Manage suppliers & pay outstanding',
        prefixes: ['/suppliers'],
    },
    {
        key: 'sales',
        label: 'Sales & POS',
        description: 'POS, Orders, Invoices, Payments, Returns, Repairs',
        prefixes: ['/pos', '/pos-sessions', '/sales-orders', '/wholesale-prices', '/invoices', '/credit-invoices', '/payments', '/returns', '/repairs'],
    },
    {
        key: 'inventory',
        label: 'Inventory',
        description: 'Products, Categories, Brands, Stock, Warehouses, Damages',
        prefixes: ['/products', '/categories', '/brands', '/stock', '/warehouses', '/damages', '/price-checker'],
    },
    {
        key: 'procurement',
        label: 'Procurement',
        description: 'Purchase Orders, GRN, Supplier Returns, Bills',
        prefixes: ['/purchase-orders', '/grns', '/supplier-returns', '/bills'],
    },
    {
        key: 'finance',
        label: 'Finance',
        description: 'Finance Overview, Bank Accounts, Expenses, Transfers, Cheques, Credit Notes, Financial Reports',
        prefixes: ['/finance-overview', '/bank-accounts', '/expenses', '/fund-transfers', '/cheques', '/credit-notes', '/reports/financial'],
    },
    {
        key: 'production',
        label: 'Manufacturing',
        description: 'BOM Recipes & Production Orders',
        prefixes: ['/boms', '/production-orders'],
    },
    {
        key: 'hr',
        label: 'HR & Payroll',
        description: 'Employees, Attendance, Leave, Shifts, Payroll',
        prefixes: ['/my-portal', '/team', '/hr-operations', '/employees', '/departments', '/designations', '/shifts', '/attendance', '/attendance-policies', '/leaves', '/leave-policies', '/holidays', '/salary-structures', '/loans', '/advances', '/epf-etf', '/payroll', '/payroll-payments'],
    },
    {
        key: 'analytics',
        label: 'Analytics & Reports',
        description: 'Reports, Exports & AI Forecasting',
        prefixes: ['/reports', '/ai-analytics'],
    },
    {
        key: 'settings',
        label: 'Settings',
        description: 'Company & system settings',
        prefixes: ['/settings'],
    },
];

export const ACTION_PERMISSIONS = [
    {
        key: 'adjust_stock',
        label: 'Adjust Stock',
        description: 'Manually adjust inventory quantities',
    },
    {
        key: 'manage_prices',
        label: 'Manage Prices',
        description: 'Edit selling and wholesale prices',
    },
    {
        key: 'approve_po',
        label: 'Approve PO',
        description: 'Approve purchase orders',
    },
    {
        key: 'manage_users',
        label: 'Manage Users',
        description: 'Create and update user accounts',
    },
];

const ALL_MODULE_KEYS = ACCESS_MODULES.map((m) => m.key);

export const DEFAULT_ROLE_MODULES = {
    admin: ALL_MODULE_KEYS,
    manager: ['dashboard', 'customers', 'suppliers', 'sales', 'inventory', 'procurement', 'finance', 'production', 'hr', 'analytics'],
    accountant: ['dashboard', 'customers', 'suppliers', 'sales', 'procurement', 'finance', 'analytics'],
    sales_manager: ['dashboard', 'customers', 'sales', 'inventory', 'analytics'],
    sales_rep: ['dashboard', 'customers', 'sales'],
    warehouse_staff: ['dashboard', 'inventory', 'procurement'],
    production_staff: ['dashboard', 'inventory', 'production'],
    inventory_admin: ['dashboard', 'inventory', 'procurement', 'suppliers'],
    staff: ['dashboard', 'customers', 'suppliers', 'inventory'],
};

export const ROLES = [
    {
        value: 'admin',
        label: 'Administrator',
        description: 'Full system access, can manage users and all operations',
        color: '#dc2626',
        permissions: ['all'],
    },
    {
        value: 'manager',
        label: 'Manager',
        description: 'Operational oversight, approvals, most actions allowed',
        color: '#ea580c',
        permissions: ['approve_orders', 'approve_credits', 'manage_products', 'view_reports'],
    },
    {
        value: 'accountant',
        label: 'Accountant',
        description: 'Handles invoicing, payments, credit control',
        color: '#059669',
        permissions: ['invoicing', 'payments', 'credit_holds', 'view_financial_reports'],
    },
    {
        value: 'sales_manager',
        label: 'Sales Manager',
        description: 'Manages sales team, orders, customer relationships',
        color: '#2563eb',
        permissions: ['approve_orders', 'manage_customers', 'view_sales_reports'],
    },
    {
        value: 'sales_rep',
        label: 'Sales Rep',
        description: 'Creates orders, manages assigned customers only',
        color: '#7c3aed',
        permissions: ['create_orders', 'view_own_customers'],
    },
    {
        value: 'warehouse_staff',
        label: 'Warehouse Staff',
        description: 'Handles stock, dispatch, and goods receipt',
        color: '#0891b2',
        permissions: ['manage_stock', 'dispatch_orders', 'receive_grn'],
    },
    {
        value: 'production_staff',
        label: 'Production Staff',
        description: 'Manages BOMs and production orders',
        color: '#c026d3',
        permissions: ['manage_bom', 'run_production'],
    },
    {
        value: 'inventory_admin',
        label: 'Inventory Admin',
        description: 'Exclusive access to adjust stock levels and manage catalog',
        color: '#b91c1c',
        permissions: ['adjust_stock', 'manage_stock', 'manage_products'],
    },
    {
        value: 'staff',
        label: 'Staff',
        description: 'View-only access to most modules',
        color: '#64748b',
        permissions: ['view_only'],
    },
];

export const getRoleConfig = (roleValue) =>
    ROLES.find((r) => r.value === roleValue) || ROLES[ROLES.length - 1];

export const canAccessModule = (user, moduleKey) => {
    if (!user) return false;
    if (user.role === 'admin') return true;
    if (!user.useCustomAccess) return true; // default role behavior handles non-custom users
    return Array.isArray(user.allowedModules) && user.allowedModules.includes(moduleKey);
};

export const getModuleForPath = (pathname) => {
    if (!pathname || pathname === '/') return 'dashboard';
    if (pathname === '/profile') return null;
    if (pathname === '/users' || pathname === '/roles') return null; // handled by allowedRoles

    for (const mod of ACCESS_MODULES) {
        if (mod.prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
            return mod.key;
        }
    }
    return null;
};
