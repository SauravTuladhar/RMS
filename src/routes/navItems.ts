import {
  BarChart3,
  BedDouble,
  Bell,
  Boxes,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  LayoutDashboard,
  LayoutGrid,
  Receipt,
  Settings,
  Tags,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react'
import type { NavItem } from '@/components/layout/DashboardShell'

export const ADMIN_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Orders', to: '/admin/orders', icon: ClipboardList },
  { label: 'Billing', to: '/admin/billing', icon: Receipt },
  { label: 'Tables', to: '/admin/tables', icon: LayoutGrid },
  { label: 'Menu', to: '/admin/menu', icon: Utensils },
  { label: 'Categories', to: '/admin/categories', icon: Tags },
  { label: 'Staff', to: '/admin/staff', icon: Users },
  { label: 'Reports', to: '/admin/reports', icon: BarChart3 },
  { label: 'Inventory', to: '/admin/inventory', icon: Boxes },
  { label: 'Expenses', to: '/admin/expenses', icon: Wallet },
  { label: 'Hotel Rooms', to: '/admin/hotel/rooms', icon: BedDouble },
  { label: 'Hotel Bookings', to: '/admin/hotel/bookings', icon: CalendarCheck },
  { label: 'Settings', to: '/admin/settings', icon: Settings },
  { label: 'Notifications', to: '/admin/notifications', icon: Bell },
]

export const WAITER_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/waiter/dashboard', icon: LayoutDashboard },
  { label: 'Tables', to: '/waiter/tables', icon: LayoutGrid },
  { label: 'Orders', to: '/waiter/orders', icon: ClipboardList },
  { label: 'Menu', to: '/waiter/menu', icon: Utensils },
  { label: 'Notifications', to: '/waiter/notifications', icon: Bell },
]

export const FRONTDESK_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/frontdesk/dashboard', icon: LayoutDashboard },
  { label: 'Tables', to: '/frontdesk/tables', icon: LayoutGrid },
  { label: 'Orders', to: '/frontdesk/orders', icon: ClipboardList },
  { label: 'Billing', to: '/frontdesk/billing', icon: Receipt },
  { label: 'Menu', to: '/frontdesk/menu', icon: Utensils },
  { label: 'Inventory', to: '/frontdesk/inventory', icon: Boxes },
  { label: 'Expenses', to: '/frontdesk/expenses', icon: Wallet },
  { label: 'Notifications', to: '/frontdesk/notifications', icon: Bell },
]

export const CHEF_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/chef/dashboard', icon: LayoutDashboard },
  { label: 'Orders', to: '/chef/orders', icon: ClipboardList },
  { label: 'Completed', to: '/chef/completed', icon: CheckCircle2 },
  { label: 'Notifications', to: '/chef/notifications', icon: Bell },
]

export const HOTELDESK_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/hoteldesk/dashboard', icon: LayoutDashboard },
  { label: 'Rooms', to: '/hoteldesk/rooms', icon: BedDouble },
  { label: 'Bookings', to: '/hoteldesk/bookings', icon: CalendarCheck },
  { label: 'Notifications', to: '/hoteldesk/notifications', icon: Bell },
]
