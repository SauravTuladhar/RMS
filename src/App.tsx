import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { LoadingScreen, RequireGuest, RequireNoProfileYet, RootRedirect } from '@/routes/guards'
import { ADMIN_NAV, CHEF_NAV, HOTELDESK_NAV, RESTRODESK_NAV, SERVICE_NAV } from '@/routes/navItems'
import { RoleLayout } from '@/routes/RoleLayout'
import { NotificationsList } from '@/components/common/NotificationsList'
import { PageHeader } from '@/components/common/PageHeader'

function NotificationsPage() {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Notifications" />
      <NotificationsList />
    </div>
  )
}

const CompleteSetupPage = lazy(() => import('@/features/auth/CompleteSetupPage').then((m) => ({ default: m.CompleteSetupPage })))
const ForgotPasswordPage = lazy(() => import('@/features/auth/ForgotPasswordPage').then((m) => ({ default: m.ForgotPasswordPage })))
const LoginPage = lazy(() => import('@/features/auth/LoginPage').then((m) => ({ default: m.LoginPage })))
const ResetPasswordPage = lazy(() => import('@/features/auth/ResetPasswordPage').then((m) => ({ default: m.ResetPasswordPage })))
const SignupPage = lazy(() => import('@/features/auth/SignupPage').then((m) => ({ default: m.SignupPage })))

const AdminBillingPage = lazy(() => import('@/features/admin/BillingPage').then((m) => ({ default: m.AdminBillingPage })))
const AdminCategoriesPage = lazy(() => import('@/features/admin/CategoriesPage').then((m) => ({ default: m.AdminCategoriesPage })))
const AdminCustomersPage = lazy(() => import('@/features/admin/CustomersPage').then((m) => ({ default: m.AdminCustomersPage })))
const AdminDashboardPage = lazy(() => import('@/features/admin/DashboardPage').then((m) => ({ default: m.AdminDashboardPage })))
const AdminErrorLogPage = lazy(() => import('@/features/admin/ErrorLogPage').then((m) => ({ default: m.AdminErrorLogPage })))
const AdminExpensesPage = lazy(() => import('@/features/admin/ExpensesPage').then((m) => ({ default: m.AdminExpensesPage })))
const AdminInventoryPage = lazy(() => import('@/features/admin/InventoryPage').then((m) => ({ default: m.AdminInventoryPage })))
const AdminMenuPage = lazy(() => import('@/features/admin/MenuPage').then((m) => ({ default: m.AdminMenuPage })))
const AdminOrdersPage = lazy(() => import('@/features/admin/OrdersPage').then((m) => ({ default: m.AdminOrdersPage })))
const AdminReportsPage = lazy(() => import('@/features/admin/ReportsPage').then((m) => ({ default: m.AdminReportsPage })))
const AdminSettingsPage = lazy(() => import('@/features/admin/SettingsPage').then((m) => ({ default: m.AdminSettingsPage })))
const AdminStaffPage = lazy(() => import('@/features/admin/StaffPage').then((m) => ({ default: m.AdminStaffPage })))
const AdminTablesPage = lazy(() => import('@/features/admin/TablesPage').then((m) => ({ default: m.AdminTablesPage })))

const ServiceDashboardPage = lazy(() => import('@/features/service/ServiceDashboardPage').then((m) => ({ default: m.ServiceDashboardPage })))
const ServiceMenuPage = lazy(() => import('@/features/service/ServiceMenuPage').then((m) => ({ default: m.ServiceMenuPage })))
const ServiceOrdersPage = lazy(() => import('@/features/service/ServiceOrdersPage').then((m) => ({ default: m.ServiceOrdersPage })))
const ServiceTablesPage = lazy(() => import('@/features/service/ServiceTablesPage').then((m) => ({ default: m.ServiceTablesPage })))

const ChefDashboardPage = lazy(() => import('@/features/chef/ChefDashboardPage').then((m) => ({ default: m.ChefDashboardPage })))
const ChefOrdersPage = lazy(() => import('@/features/chef/ChefOrdersPage').then((m) => ({ default: m.ChefOrdersPage })))
const ChefCompletedPage = lazy(() => import('@/features/chef/ChefCompletedPage').then((m) => ({ default: m.ChefCompletedPage })))

const CustomerOrderPage = lazy(() => import('@/features/customer/CustomerOrderPage').then((m) => ({ default: m.CustomerOrderPage })))
const OrderPaymentCallbackPage = lazy(() =>
  import('@/features/customer/OrderPaymentCallbackPage').then((m) => ({ default: m.OrderPaymentCallbackPage })),
)

const HotelDashboardPage = lazy(() => import('@/features/hotel/HotelDashboardPage').then((m) => ({ default: m.HotelDashboardPage })))
const HotelRoomsPage = lazy(() => import('@/features/hotel/HotelRoomsPage').then((m) => ({ default: m.HotelRoomsPage })))
const HotelBookingsPage = lazy(() => import('@/features/hotel/HotelBookingsPage').then((m) => ({ default: m.HotelBookingsPage })))

const PublicRoomsPage = lazy(() => import('@/features/public/PublicRoomsPage').then((m) => ({ default: m.PublicRoomsPage })))
const PublicBookingPage = lazy(() => import('@/features/public/PublicBookingPage').then((m) => ({ default: m.PublicBookingPage })))
const BookingPaymentCallbackPage = lazy(() =>
  import('@/features/public/BookingPaymentCallbackPage').then((m) => ({ default: m.BookingPaymentCallbackPage })),
)
const PublicRestaurantPage = lazy(() => import('@/features/public/PublicRestaurantPage').then((m) => ({ default: m.PublicRestaurantPage })))
const PublicMenuPage = lazy(() => import('@/features/public/PublicMenuPage').then((m) => ({ default: m.PublicMenuPage })))

const NotFoundPage = lazy(() => import('@/features/shared/NotFoundPage').then((m) => ({ default: m.NotFoundPage })))

function App() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <Routes>
        <Route path="/" element={<RootRedirect />} />

        <Route
          path="/login"
          element={
            <RequireGuest>
              <LoginPage />
            </RequireGuest>
          }
        />
        <Route
          path="/signup"
          element={
            <RequireGuest>
              <SignupPage />
            </RequireGuest>
          }
        />
        <Route
          path="/forgot-password"
          element={
            <RequireGuest>
              <ForgotPasswordPage />
            </RequireGuest>
          }
        />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route
          path="/complete-setup"
          element={
            <RequireNoProfileYet>
              <CompleteSetupPage />
            </RequireNoProfileYet>
          }
        />
        <Route path="/order/:tableId/:qrToken" element={<CustomerOrderPage />} />
        <Route path="/order-payment/callback" element={<OrderPaymentCallbackPage />} />

        <Route path="/rooms" element={<PublicRoomsPage />} />
        <Route path="/book" element={<PublicBookingPage />} />
        <Route path="/book/payment/callback" element={<BookingPaymentCallbackPage />} />
        <Route path="/restaurant" element={<PublicRestaurantPage />} />
        <Route path="/menu" element={<PublicMenuPage />} />

        <Route element={<RoleLayout roles={['ADMIN']} navItems={ADMIN_NAV} />}>
          <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
          <Route path="/admin/orders" element={<AdminOrdersPage />} />
          <Route path="/admin/billing" element={<AdminBillingPage />} />
          <Route path="/admin/tables" element={<AdminTablesPage />} />
          <Route path="/admin/menu" element={<AdminMenuPage />} />
          <Route path="/admin/categories" element={<AdminCategoriesPage />} />
          <Route path="/admin/staff" element={<AdminStaffPage />} />
          <Route path="/admin/customers" element={<AdminCustomersPage />} />
          <Route path="/admin/reports" element={<AdminReportsPage />} />
          <Route path="/admin/inventory" element={<AdminInventoryPage />} />
          <Route path="/admin/expenses" element={<AdminExpensesPage />} />
          <Route path="/admin/settings" element={<AdminSettingsPage />} />
          <Route path="/admin/notifications" element={<NotificationsPage />} />
          <Route path="/admin/hotel/rooms" element={<HotelRoomsPage />} />
          <Route path="/admin/hotel/bookings" element={<HotelBookingsPage />} />
          <Route path="/admin/errors" element={<AdminErrorLogPage />} />
        </Route>

        <Route element={<RoleLayout roles={['SERVICE']} navItems={SERVICE_NAV} requiredModule="restaurant" />}>
          <Route path="/service/dashboard" element={<ServiceDashboardPage />} />
          <Route path="/service/tables" element={<ServiceTablesPage />} />
          <Route path="/service/orders" element={<ServiceOrdersPage />} />
          <Route path="/service/menu" element={<ServiceMenuPage />} />
          <Route
            path="/service/notifications"
            element={<NotificationsPage />}
          />
        </Route>

        <Route element={<RoleLayout roles={['RESTRODESK']} navItems={RESTRODESK_NAV} requiredModule="restaurant" />}>
          <Route path="/restrodesk/dashboard" element={<ServiceDashboardPage />} />
          <Route path="/restrodesk/tables" element={<ServiceTablesPage />} />
          <Route path="/restrodesk/orders" element={<AdminOrdersPage />} />
          <Route path="/restrodesk/billing" element={<AdminBillingPage />} />
          <Route path="/restrodesk/menu" element={<ServiceMenuPage />} />
          <Route path="/restrodesk/inventory" element={<AdminInventoryPage />} />
          <Route path="/restrodesk/expenses" element={<AdminExpensesPage />} />
          <Route
            path="/restrodesk/notifications"
            element={<NotificationsPage />}
          />
        </Route>

        {/* Backward-compat redirects for the old /waiter/* and /frontdesk/* URLs */}
        <Route path="/waiter/dashboard" element={<Navigate to="/service/dashboard" replace />} />
        <Route path="/waiter/tables" element={<Navigate to="/service/tables" replace />} />
        <Route path="/waiter/orders" element={<Navigate to="/service/orders" replace />} />
        <Route path="/waiter/menu" element={<Navigate to="/service/menu" replace />} />
        <Route path="/waiter/notifications" element={<Navigate to="/service/notifications" replace />} />
        <Route path="/frontdesk/dashboard" element={<Navigate to="/restrodesk/dashboard" replace />} />
        <Route path="/frontdesk/tables" element={<Navigate to="/restrodesk/tables" replace />} />
        <Route path="/frontdesk/orders" element={<Navigate to="/restrodesk/orders" replace />} />
        <Route path="/frontdesk/billing" element={<Navigate to="/restrodesk/billing" replace />} />
        <Route path="/frontdesk/menu" element={<Navigate to="/restrodesk/menu" replace />} />
        <Route path="/frontdesk/inventory" element={<Navigate to="/restrodesk/inventory" replace />} />
        <Route path="/frontdesk/expenses" element={<Navigate to="/restrodesk/expenses" replace />} />
        <Route path="/frontdesk/notifications" element={<Navigate to="/restrodesk/notifications" replace />} />

        <Route element={<RoleLayout roles={['CHEF']} navItems={CHEF_NAV} requiredModule="restaurant" />}>
          <Route path="/chef/dashboard" element={<ChefDashboardPage />} />
          <Route path="/chef/orders" element={<ChefOrdersPage />} />
          <Route path="/chef/completed" element={<ChefCompletedPage />} />
          <Route
            path="/chef/notifications"
            element={<NotificationsPage />}
          />
        </Route>

        <Route element={<RoleLayout roles={['HOTELDESK']} navItems={HOTELDESK_NAV} requiredModule="hotel" />}>
          <Route path="/hoteldesk/dashboard" element={<HotelDashboardPage />} />
          <Route path="/hoteldesk/rooms" element={<HotelRoomsPage />} />
          <Route path="/hoteldesk/bookings" element={<HotelBookingsPage />} />
          <Route path="/hoteldesk/notifications" element={<NotificationsPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  )
}

export default App
