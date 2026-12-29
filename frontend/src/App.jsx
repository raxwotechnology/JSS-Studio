import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import ProtectedRoute from './components/ProtectedRoute';
import AppLayout from './components/layout/AppLayout';
import PageLoader from './components/ui/PageLoader';

// Each page is its own chunk, so opening one page does not download the whole app
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ProductsPage = lazy(() => import('./pages/ProductsPage'));
const CategoriesPage = lazy(() => import('./pages/CategoriesPage'));
const BrandsPage = lazy(() => import('./pages/BrandsPage'));
const CustomersPage = lazy(() => import('./pages/CustomersPage'));
const SalesOrdersPage = lazy(() => import('./pages/SalesOrdersPage'));
const SalesOrderFormPage = lazy(() => import('./pages/SalesOrderFormPage'));
const SalesOrderDetailPage = lazy(() => import('./pages/SalesOrderDetailPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));
const UnauthorizedPage = lazy(() => import('./pages/UnauthorizedPage'));
const ComingSoonPage = lazy(() => import('./pages/ComingSoonPage'));
const PriceCheckerPage = lazy(() => import('./pages/PriceCheckerPage'));
const WholesalePricesPage = lazy(() => import('./pages/WholesalePricesPage'));
const ChequesPage = lazy(() => import('./pages/ChequesPage'));
const BankAccountsPage = lazy(() => import('./pages/BankAccountsPage'));
const ExpensesPage = lazy(() => import('./pages/ExpensesPage'));
const WarehousesPage = lazy(() => import('./pages/WarehousesPage'));
const StockPage = lazy(() => import('./pages/StockPage'));
const OpeningStockPage = lazy(() => import('./pages/OpeningStockPage'));
const StockTransferPage = lazy(() => import('./pages/StockTransferPage'));
const StockAdjustmentPage = lazy(() => import('./pages/StockAdjustmentPage'));
const StockMovementsPage = lazy(() => import('./pages/StockMovementsPage'));
const SuppliersPage = lazy(() => import('./pages/SuppliersPage'));
const PurchaseOrdersPage = lazy(() => import('./pages/PurchaseOrdersPage'));
const PurchaseOrderFormPage = lazy(() => import('./pages/PurchaseOrderFormPage'));
const PurchaseOrderDetailPage = lazy(() => import('./pages/PurchaseOrderDetailPage'));
const GrnsPage = lazy(() => import('./pages/GrnsPage'));
const InvoicesPage = lazy(() => import('./pages/InvoicesPage'));
const InvoiceFromSalesOrderPage = lazy(() => import('./pages/InvoiceFromSalesOrderPage'));
const InvoiceFormPage = lazy(() => import('./pages/InvoiceFormPage'));
const InvoiceDetailPage = lazy(() => import('./pages/InvoiceDetailPage'));
const BillsPage = lazy(() => import('./pages/BillsPage'));
const BillDetailPage = lazy(() => import('./pages/BillDetailPage'));
const BillFromGrnPage = lazy(() => import('./pages/BillFromGrnPage'));
const DamagesPage = lazy(() => import('./pages/DamagesPage'));
const SupplierReturnsPage = lazy(() => import('./pages/SupplierReturnsPage'));
const PaymentsPage = lazy(() => import('./pages/PaymentsPage'));
const PaymentFormPage = lazy(() => import('./pages/PaymentFormPage'));
const PaymentDetailPage = lazy(() => import('./pages/PaymentDetailPage'));
const BomsPage = lazy(() => import('./pages/BomsPage'));
const BomFormPage = lazy(() => import('./pages/BomFormPage'));
const BomDetailPage = lazy(() => import('./pages/BomDetailPage'));
const ProductionOrdersPage = lazy(() => import('./pages/ProductionOrdersPage'));
const ProductionOrderFormPage = lazy(() => import('./pages/ProductionOrderFormPage'));
const ProductionOrderDetailPage = lazy(() => import('./pages/ProductionOrderDetailPage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));
const RolesPage = lazy(() => import('./pages/RolesPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const ReturnsPage = lazy(() => import('./pages/ReturnsPage'));
const ReturnFormPage = lazy(() => import('./pages/ReturnFormPage'));
const ReturnDetailPage = lazy(() => import('./pages/ReturnDetailPage'));
const CreditNotesPage = lazy(() => import('./pages/CreditNotesPage'));
const CreditNoteDetailPage = lazy(() => import('./pages/CreditNoteDetailPage'));
const SupplierReturnDetailPage = lazy(() => import('./pages/SupplierReturnDetailPage'));
const RepairsPage = lazy(() => import('./pages/RepairsPage'));
const RepairDetailPage = lazy(() => import('./pages/RepairDetailPage'));
const PosPage = lazy(() => import('./pages/PosPage'));
const PosSessionsPage = lazy(() => import('./pages/PosSessionsPage'));
const EmployeesPage = lazy(() => import('./pages/EmployeesPage'));
const EmployeeFormPage = lazy(() => import('./pages/EmployeeFormPage'));
const EmployeeDetailPage = lazy(() => import('./pages/EmployeeDetailPage'));
const DepartmentsPage = lazy(() => import('./pages/DepartmentsPage'));
const DesignationsPage = lazy(() => import('./pages/DesignationsPage'));
const ShiftsPage = lazy(() => import('./pages/ShiftsPage'));
const AttendancePage = lazy(() => import('./pages/AttendancePage'));
const AttendancePoliciesPage = lazy(() => import('./pages/AttendancePoliciesPage'));
const LeaveRequestsPage = lazy(() => import('./pages/LeaveRequestsPage'));
const LeavePoliciesPage = lazy(() => import('./pages/LeavePoliciesPage'));
const HolidaysPage = lazy(() => import('./pages/HolidaysPage'));
const SalaryStructuresPage = lazy(() => import('./pages/SalaryStructuresPage'));
const PayrollsPage = lazy(() => import('./pages/PayrollsPage'));
const PayrollDetailPage = lazy(() => import('./pages/PayrollDetailPage'));
const PayslipDetailPage = lazy(() => import('./pages/PayslipDetailPage'));
const LoansPage = lazy(() => import('./pages/LoansPage'));
const AdvancesPage = lazy(() => import('./pages/AdvancesPage'));
const EpfEtfPage = lazy(() => import('./pages/EpfEtfPage'));
const ReportsPage = lazy(() => import('./pages/ReportsPage'));
const FinancialReportPage = lazy(() => import('./pages/FinancialReportPage'));
const FinanceOverviewPage = lazy(() => import('./pages/FinanceOverviewPage'));
const SalesSummaryReportPage = lazy(() => import('./pages/reports/SalesSummaryReportPage'));
const SalesByProductReportPage = lazy(() => import('./pages/reports/SalesByProductReportPage'));
const SalesByCustomerReportPage = lazy(() => import('./pages/reports/SalesByCustomerReportPage'));
const StockValuationReportPage = lazy(() => import('./pages/reports/StockValuationReportPage'));
const SlowFastMoversReportPage = lazy(() => import('./pages/reports/SlowFastMoversReportPage'));
const LowStockReportPage = lazy(() => import('./pages/reports/LowStockReportPage'));
const StockMovementReportPage = lazy(() => import('./pages/reports/StockMovementReportPage'));
const ProductionReportPage = lazy(() => import('./pages/reports/ProductionReportPage'));
const ReturnsReportPage = lazy(() => import('./pages/reports/ReturnsReportPage'));
const FinancialSnapshotPage = lazy(() => import('./pages/reports/FinancialSnapshotPage'));
const HrReportsPage = lazy(() => import('./pages/reports/HrReportsPage'));
const ReceiptPrintPage = lazy(() => import('./pages/ReceiptPrintPage'));
const PublicBillPage = lazy(() => import('./pages/PublicBillPage'));
const CreditInvoicesPage = lazy(() => import('./pages/CreditInvoicesPage'));
const PaymentReceiptPage = lazy(() => import('./pages/PaymentReceiptPage'));
const AiAnalyticsPage = lazy(() => import('./pages/AiAnalyticsPage'));
const EmployeePortalPage = lazy(() => import('./pages/EmployeePortalPage'));
const HrOperationsPage = lazy(() => import('./pages/HrOperationsPage'));
const ManagerTeamPage = lazy(() => import('./pages/ManagerTeamPage'));

function App() {
  return (
    <Suspense fallback={<PageLoader />}>
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/unauthorized" element={<UnauthorizedPage />} />
      <Route path="/bill/:id" element={<PublicBillPage />} />

      <Route path="/receipt/:id" element={
          <ProtectedRoute allowedRoles={['admin', 'manager', 'accountant', 'sales_manager', 'sales_rep', 'warehouse_staff', 'production_staff', 'inventory_admin', 'staff']}>
            <ReceiptPrintPage />
          </ProtectedRoute>
        }
      />

      <Route
        path="/price-checker"
        element={
          <ProtectedRoute allowedRoles={['customer', 'admin', 'manager', 'inventory_admin', 'staff']}>
            <PriceCheckerPage />
          </ProtectedRoute>
        }
      />

      <Route
        element={
          <ProtectedRoute allowedRoles={['admin', 'manager', 'accountant', 'sales_manager', 'sales_rep', 'warehouse_staff', 'production_staff', 'inventory_admin', 'staff']}>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/" element={<DashboardPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/wholesale-prices" element={<WholesalePricesPage />} />
        <Route path="/categories" element={<CategoriesPage />} />
        <Route path="/brands" element={<BrandsPage />} />
        <Route path="/customers" element={<CustomersPage />} />
        <Route path="/sales-orders" element={<SalesOrdersPage />} />
        <Route path="/sales-orders/new" element={<SalesOrderFormPage />} />
        <Route path="/sales-orders/:id/edit" element={<SalesOrderFormPage />} />
        <Route path="/sales-orders/:id" element={<SalesOrderDetailPage />} />
        <Route path="/warehouses" element={<WarehousesPage />} />
        <Route path="/stock" element={<StockPage />} />
        <Route path="/stock/opening" element={<OpeningStockPage />} />
        <Route path="/stock/transfer" element={<StockTransferPage />} />
        <Route path="/stock/adjustment" element={<StockAdjustmentPage />} />
        <Route path="/stock/movements" element={<StockMovementsPage />} />
        <Route path="/damages" element={<DamagesPage />} />
        <Route path="/suppliers" element={<SuppliersPage />} />
        <Route path="/supplier-returns" element={<SupplierReturnsPage />} />
        <Route path="/purchase-orders" element={<PurchaseOrdersPage />} />
        <Route path="/purchase-orders/new" element={<PurchaseOrderFormPage />} />
        <Route path="/purchase-orders/:id/edit" element={<PurchaseOrderFormPage />} />
        <Route path="/purchase-orders/:id" element={<PurchaseOrderDetailPage />} />
        <Route path="/invoices" element={<InvoicesPage />} />
        <Route path="/credit-invoices" element={<CreditInvoicesPage />} />
        <Route path="/invoices/new" element={<InvoiceFormPage />} />
        <Route path="/invoices/from-sales-order" element={<InvoiceFromSalesOrderPage />} />
        <Route path="/invoices/:id" element={<InvoiceDetailPage />} />
        <Route path="/grns" element={<GrnsPage />} />
        <Route path="/bills" element={<BillsPage />} />
        <Route path="/bills/from-grn" element={<BillFromGrnPage />} />
        <Route path="/bills/:id" element={<BillDetailPage />} />
        <Route path="/payments" element={<PaymentsPage />} />
        <Route path="/cheques" element={<ChequesPage />} />
        <Route path="/finance-overview" element={<FinanceOverviewPage />} />
        <Route path="/bank-accounts" element={<BankAccountsPage />} />
        <Route path="/fund-transfers" element={<Navigate to="/bank-accounts?tab=transfers" replace />} />
        <Route path="/expenses" element={<ExpensesPage />} />
        <Route path="/payments/new" element={<PaymentFormPage />} />
        <Route path="/payments/:id" element={<PaymentDetailPage />} />
        <Route path="/payments/:id/receipt" element={<PaymentReceiptPage />} />
        <Route path="/boms" element={<BomsPage />} />
        <Route path="/boms/new" element={<BomFormPage />} />
        <Route path="/boms/:id" element={<BomDetailPage />} />
        <Route path="/boms/:id/edit" element={<BomFormPage />} />
        <Route path="/production-orders" element={<ProductionOrdersPage />} />
        <Route path="/production-orders/new" element={<ProductionOrderFormPage />} />
        <Route path="/production-orders/:id" element={<ProductionOrderDetailPage />} />
        <Route path="/returns" element={<ReturnsPage />} />
        <Route path="/returns/new" element={<ReturnFormPage />} />
        <Route path="/returns/:id" element={<ReturnDetailPage />} />
        <Route path="/credit-notes" element={<CreditNotesPage />} />
        <Route path="/credit-notes/:id" element={<CreditNoteDetailPage />} />
        <Route path="/pos" element={<PosPage />} />
        <Route path="/pos-sessions" element={<PosSessionsPage />} />

        <Route path="/supplier-returns/:id" element={<SupplierReturnDetailPage />} />
        <Route path="/repairs" element={<RepairsPage />} />
        <Route path="/repairs/:id" element={<RepairDetailPage />} />
        <Route path="/employees" element={<EmployeesPage />} />
        <Route path="/employees/new" element={<EmployeeFormPage />} />
        <Route path="/employees/:id" element={<EmployeeDetailPage />} />
        <Route path="/employees/:id/edit" element={<EmployeeFormPage />} />
        <Route path="/departments" element={<DepartmentsPage />} />
        <Route path="/designations" element={<DesignationsPage />} />
        <Route path="/shifts" element={<ShiftsPage />} />
        <Route path="/attendance" element={<AttendancePage />} />
        <Route path="/attendance-policies" element={<AttendancePoliciesPage />} />
        <Route path="/leaves" element={<LeaveRequestsPage />} />
        <Route path="/leave-policies" element={<LeavePoliciesPage />} />
        <Route path="/holidays" element={<HolidaysPage />} />
        <Route path="/salary-structures" element={<SalaryStructuresPage />} />
        <Route path="/loans" element={<LoansPage />} />
        <Route path="/advances" element={<AdvancesPage />} />
        <Route path="/epf-etf" element={<EpfEtfPage />} />
        <Route path="/payroll-payments" element={<Navigate to="/payroll?tab=payments" replace />} />
        <Route path="/payroll" element={<PayrollsPage />} />
        <Route path="/payroll/:id" element={<PayrollDetailPage />} />
        <Route path="/payroll/:payrollId/payslip/:employeeId" element={<PayslipDetailPage />} />
        <Route path="/my-portal" element={<EmployeePortalPage />} />
        <Route path="/hr-operations" element={<HrOperationsPage />} />
        <Route path="/team" element={<ManagerTeamPage />} />

        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/ai-analytics" element={<AiAnalyticsPage />} />
        <Route path="/reports/financial" element={<FinancialReportPage />} />
        <Route path="/reports/sales" element={<SalesSummaryReportPage />} />
        <Route path="/reports/sales-by-product" element={<SalesByProductReportPage />} />
        <Route path="/reports/sales-by-customer" element={<SalesByCustomerReportPage />} />
        <Route path="/reports/stock-valuation" element={<StockValuationReportPage />} />
        <Route path="/reports/slow-fast-movers" element={<SlowFastMoversReportPage />} />
        <Route path="/reports/inventory/low-stock" element={<LowStockReportPage />} />
        <Route path="/reports/stock-movement" element={<StockMovementReportPage />} />
        <Route path="/reports/production" element={<ProductionReportPage />} />
        <Route path="/reports/returns-damages" element={<ReturnsReportPage />} />
        <Route path="/reports/financial" element={<FinancialSnapshotPage />} />
        <Route path="/reports/hr" element={<HrReportsPage />} />

        <Route path="/users"
          element={<ProtectedRoute allowedRoles={['admin']}><UsersPage /></ProtectedRoute>} />
        <Route path="/roles"
          element={<ProtectedRoute allowedRoles={['admin']}><RolesPage /></ProtectedRoute>} />

        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </Suspense>
  );
}

export default App;