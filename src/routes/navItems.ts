import type { NavItem } from '@/components/layout/DashboardShell'

export const ADMIN_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/admin/dashboard' },
  { label: 'Orders', to: '/admin/orders' },
  { label: 'Billing', to: '/admin/billing' },
  { label: 'Tables', to: '/admin/tables' },
  { label: 'Menu', to: '/admin/menu' },
  { label: 'Categories', to: '/admin/categories' },
  { label: 'Staff', to: '/admin/staff' },
  { label: 'Reports', to: '/admin/reports' },
  { label: 'Inventory', to: '/admin/inventory' },
  { label: 'Expenses', to: '/admin/expenses' },
  { label: 'Settings', to: '/admin/settings' },
]

export const WAITER_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/waiter/dashboard' },
  { label: 'Tables', to: '/waiter/tables' },
  { label: 'Orders', to: '/waiter/orders' },
  { label: 'Menu', to: '/waiter/menu' },
  { label: 'Notifications', to: '/waiter/notifications' },
]

export const FRONTDESK_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/frontdesk/dashboard' },
  { label: 'Tables', to: '/frontdesk/tables' },
  { label: 'Orders', to: '/frontdesk/orders' },
  { label: 'Billing', to: '/frontdesk/billing' },
  { label: 'Menu', to: '/frontdesk/menu' },
  { label: 'Inventory', to: '/frontdesk/inventory' },
  { label: 'Expenses', to: '/frontdesk/expenses' },
  { label: 'Notifications', to: '/frontdesk/notifications' },
]

export const CHEF_NAV: NavItem[] = [
  { label: 'Dashboard', to: '/chef/dashboard' },
  { label: 'Orders', to: '/chef/orders' },
  { label: 'Completed', to: '/chef/completed' },
  { label: 'Notifications', to: '/chef/notifications' },
]
