import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import { Skeleton } from '@/components/ui/skeleton'
import { RequireGuest, RequireNoProfileYet, RootRedirect } from '@/routes/guards'
import { ADMIN_NAV, CHEF_NAV, FRONTDESK_NAV, HOTELDESK_NAV, WAITER_NAV } from '@/routes/navItems'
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
const AdminDashboardPage = lazy(() => import('@/features/admin/DashboardPage').then((m) => ({ default: m.AdminDashboardPage })))
const AdminExpensesPage = lazy(() => import('@/features/admin/ExpensesPage').then((m) => ({ default: m.AdminExpensesPage })))
const AdminInventoryPage = lazy(() => import('@/features/admin/InventoryPage').then((m) => ({ default: m.AdminInventoryPage })))
const AdminMenuPage = lazy(() => import('@/features/admin/MenuPage').then((m) => ({ default: m.AdminMenuPage })))
const AdminOrdersPage = lazy(() => import('@/features/admin/OrdersPage').then((m) => ({ default: m.AdminOrdersPage })))
const AdminReportsPage = lazy(() => import('@/features/admin/ReportsPage').then((m) => ({ default: m.AdminReportsPage })))
const AdminSettingsPage = lazy(() => import('@/features/admin/SettingsPage').then((m) => ({ default: m.AdminSettingsPage })))
const AdminStaffPage = lazy(() => import('@/features/admin/StaffPage').then((m) => ({ default: m.AdminStaffPage })))
const AdminTablesPage = lazy(() => import('@/features/admin/TablesPage').then((m) => ({ default: m.AdminTablesPage })))

const WaiterDashboardPage = lazy(() => import('@/features/waiter/WaiterDashboardPage').then((m) => ({ default: m.WaiterDashboardPage })))
const WaiterMenuPage = lazy(() => import('@/features/waiter/WaiterMenuPage').then((m) => ({ default: m.WaiterMenuPage })))
const WaiterOrdersPage = lazy(() => import('@/features/waiter/WaiterOrdersPage').then((m) => ({ default: m.WaiterOrdersPage })))
const WaiterTablesPage = lazy(() => import('@/features/waiter/WaiterTablesPage').then((m) => ({ default: m.WaiterTablesPage })))

const ChefDashboardPage = lazy(() => import('@/features/chef/ChefDashboardPage').then((m) => ({ default: m.ChefDashboardPage })))
const ChefOrdersPage = lazy(() => import('@/features/chef/ChefOrdersPage').then((m) => ({ default: m.ChefOrdersPage })))
const ChefCompletedPage = lazy(() => import('@/features/chef/ChefCompletedPage').then((m) => ({ default: m.ChefCompletedPage })))

const CustomerOrderPage = lazy(() => import('@/features/customer/CustomerOrderPage').then((m) => ({ default: m.CustomerOrderPage })))

const HotelDashboardPage = lazy(() => import('@/features/hotel/HotelDashboardPage').then((m) => ({ default: m.HotelDashboardPage })))
const HotelRoomsPage = lazy(() => import('@/features/hotel/HotelRoomsPage').then((m) => ({ default: m.HotelRoomsPage })))
const HotelBookingsPage = lazy(() => import('@/features/hotel/HotelBookingsPage').then((m) => ({ default: m.HotelBookingsPage })))

const PublicRoomsPage = lazy(() => import('@/features/public/PublicRoomsPage').then((m) => ({ default: m.PublicRoomsPage })))
const PublicBookingPage = lazy(() => import('@/features/public/PublicBookingPage').then((m) => ({ default: m.PublicBookingPage })))
const PublicRestaurantPage = lazy(() => import('@/features/public/PublicRestaurantPage').then((m) => ({ default: m.PublicRestaurantPage })))

const NotFoundPage = lazy(() => import('@/pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })))

function RouteFallback() {
  return (
    <div className="flex flex-1 flex-col gap-3 p-6">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-64" />
    </div>
  )
}

function App() {
  return (
    <Suspense fallback={<RouteFallback />}>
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

        <Route path="/rooms" element={<PublicRoomsPage />} />
        <Route path="/book" element={<PublicBookingPage />} />
        <Route path="/restaurant" element={<PublicRestaurantPage />} />

        <Route element={<RoleLayout roles={['OWNER', 'ADMIN']} navItems={ADMIN_NAV} />}>
          <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
          <Route path="/admin/orders" element={<AdminOrdersPage />} />
          <Route path="/admin/billing" element={<AdminBillingPage />} />
          <Route path="/admin/tables" element={<AdminTablesPage />} />
          <Route path="/admin/menu" element={<AdminMenuPage />} />
          <Route path="/admin/categories" element={<AdminCategoriesPage />} />
          <Route path="/admin/staff" element={<AdminStaffPage />} />
          <Route path="/admin/reports" element={<AdminReportsPage />} />
          <Route path="/admin/inventory" element={<AdminInventoryPage />} />
          <Route path="/admin/expenses" element={<AdminExpensesPage />} />
          <Route path="/admin/settings" element={<AdminSettingsPage />} />
          <Route path="/admin/notifications" element={<NotificationsPage />} />
          <Route path="/admin/hotel/rooms" element={<HotelRoomsPage />} />
          <Route path="/admin/hotel/bookings" element={<HotelBookingsPage />} />
        </Route>

        <Route element={<RoleLayout roles={['WAITER']} navItems={WAITER_NAV} />}>
          <Route path="/waiter/dashboard" element={<WaiterDashboardPage />} />
          <Route path="/waiter/tables" element={<WaiterTablesPage />} />
          <Route path="/waiter/orders" element={<WaiterOrdersPage />} />
          <Route path="/waiter/menu" element={<WaiterMenuPage />} />
          <Route
            path="/waiter/notifications"
            element={<NotificationsPage />}
          />
        </Route>

        <Route element={<RoleLayout roles={['FRONTDESK']} navItems={FRONTDESK_NAV} />}>
          <Route path="/frontdesk/dashboard" element={<WaiterDashboardPage />} />
          <Route path="/frontdesk/tables" element={<WaiterTablesPage />} />
          <Route path="/frontdesk/orders" element={<AdminOrdersPage />} />
          <Route path="/frontdesk/billing" element={<AdminBillingPage />} />
          <Route path="/frontdesk/menu" element={<WaiterMenuPage />} />
          <Route path="/frontdesk/inventory" element={<AdminInventoryPage />} />
          <Route path="/frontdesk/expenses" element={<AdminExpensesPage />} />
          <Route
            path="/frontdesk/notifications"
            element={<NotificationsPage />}
          />
        </Route>

        <Route element={<RoleLayout roles={['CHEF']} navItems={CHEF_NAV} />}>
          <Route path="/chef/dashboard" element={<ChefDashboardPage />} />
          <Route path="/chef/orders" element={<ChefOrdersPage />} />
          <Route path="/chef/completed" element={<ChefCompletedPage />} />
          <Route
            path="/chef/notifications"
            element={<NotificationsPage />}
          />
        </Route>

        <Route element={<RoleLayout roles={['HOTELDESK']} navItems={HOTELDESK_NAV} />}>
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
