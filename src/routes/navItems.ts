import {
  AlertTriangle,
  BarChart3,
  BedDouble,
  Bell,
  Boxes,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Contact,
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
  { label: 'Orders', to: '/admin/orders', icon: ClipboardList, module: 'restaurant' },
  { label: 'Billing', to: '/admin/billing', icon: Receipt, module: 'restaurant' },
  { label: 'Tables', to: '/admin/tables', icon: LayoutGrid, module: 'restaurant' },
  { label: 'Menu', to: '/admin/menu', icon: Utensils, module: 'restaurant' },
  { label: 'Categories', to: '/admin/categories', icon: Tags, module: 'restaurant' },
  { label: 'Staff', to: '/admin/staff', icon: Users },
  { label: 'Customers', to: '/admin/customers', icon: Contact },
  { label: 'Reports', to: '/admin/reports', icon: BarChart3 },
  { label: 'Inventory', to: '/admin/inventory', icon: Boxes, module: 'restaurant' },
  { label: 'Expenses', to: '/admin/expenses', icon: Wallet, module: 'restaurant' },
  { label: 'Hotel Rooms', to: '/admin/hotel/rooms', icon: BedDouble, module: 'hotel' },
  { label: 'Hotel Bookings', to: '/admin/hotel/bookings', icon: CalendarCheck, module: 'hotel' },
  { label: 'Settings', to: '/admin/settings', icon: Settings },
  { label: 'Notifications', to: '/admin/notifications', icon: Bell },
  { label: 'Error Log', to: '/admin/errors', icon: AlertTriangle },
]

export const SERVICE_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/service/dashboard', icon: LayoutDashboard },
  { label: 'Tables', to: '/service/tables', icon: LayoutGrid },
  { label: 'Orders', to: '/service/orders', icon: ClipboardList },
  { label: 'Menu', to: '/service/menu', icon: Utensils },
  { label: 'Notifications', to: '/service/notifications', icon: Bell },
]

export const RESTRODESK_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/restrodesk/dashboard', icon: LayoutDashboard },
  { label: 'Tables', to: '/restrodesk/tables', icon: LayoutGrid },
  { label: 'Orders', to: '/restrodesk/orders', icon: ClipboardList },
  { label: 'Billing', to: '/restrodesk/billing', icon: Receipt },
  { label: 'Menu', to: '/restrodesk/menu', icon: Utensils },
  { label: 'Inventory', to: '/restrodesk/inventory', icon: Boxes },
  { label: 'Expenses', to: '/restrodesk/expenses', icon: Wallet },
  { label: 'Notifications', to: '/restrodesk/notifications', icon: Bell },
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
