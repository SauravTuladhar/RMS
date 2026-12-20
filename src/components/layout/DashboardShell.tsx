import { useQuery } from '@tanstack/react-query'
import { Bell, KeyRound, MoreHorizontal, UtensilsCrossed, Volume2, VolumeX } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import type { ComponentType } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ThemeToggle } from '@/components/common/ThemeToggle'
import { useAuth } from '@/features/auth/useAuth'
import { useNotificationSound } from '@/hooks/useNotificationSound'
import { usePendingInvoiceCount } from '@/hooks/usePendingInvoiceCount'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { roleLabel } from '@/lib/roleLabel'
import { cn } from '@/lib/utils'
import { getRestaurant } from '@/services/settings'

export interface NavItem {
  label: string
  to: string
  icon?: ComponentType<{ className?: string }>
  /** Which module this item belongs to, if any -- used to hide it when that module is disabled for the restaurant. */
  module?: 'hotel' | 'restaurant'
}

// Lazy: pulls in react-hook-form + the zod resolver, which otherwise would ship in
// every dashboard's main bundle even though the dialog is rarely opened.
const ChangePasswordDialog = lazy(() =>
  import('@/components/common/ChangePasswordDialog').then((m) => ({ default: m.ChangePasswordDialog })),
)

function initialsFor(fullName: string | undefined) {
  if (!fullName) return '?'
  return fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('')
}

function NavBadge({ count }: { count: number }) {
  if (count <= 0) return null
  return (
    <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
      {count > 99 ? '99+' : count}
    </span>
  )
}

function NavLinkItem({ item, onClick, badge = 0 }: { item: NavItem; onClick?: () => void; badge?: number }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          'relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-sidebar-foreground/70 transition-colors duration-150 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
          isActive &&
            'bg-sidebar-accent text-sidebar-accent-foreground before:absolute before:inset-y-1 before:left-0 before:w-0.5 before:rounded-full before:bg-sidebar-primary',
        )
      }
    >
      {Icon && <Icon className="size-4 shrink-0" />}
      {item.label}
      <NavBadge count={badge} />
    </NavLink>
  )
}

export function DashboardShell({ navItems }: { navItems: NavItem[] }) {
  const { profile, signOut } = useAuth()
  const restaurantId = useRestaurantId()
  const restaurantQuery = useQuery({ queryKey: ['restaurant', restaurantId], queryFn: () => getRestaurant(restaurantId) })
  const [moreOpen, setMoreOpen] = useState(false)
  const [changePasswordOpen, setChangePasswordOpen] = useState(false)
  // Deferred past the first open so the lazy chunk is only fetched once needed, then
  // kept mounted (even while closed) so the dialog's close animation still plays.
  const [changePasswordTouched, setChangePasswordTouched] = useState(false)

  const notificationsItem = navItems.find((item) => item.label === 'Notifications')
  const { unreadCount, muted, toggleMuted } = useNotificationSound(!!notificationsItem)

  const billingItem = navItems.find((item) => item.label === 'Billing')
  const pendingInvoiceCountQuery = usePendingInvoiceCount(restaurantId, !!billingItem)
  const pendingInvoiceCount = pendingInvoiceCountQuery.data ?? 0

  const primaryItems = navItems.slice(0, navItems.length > 4 ? 3 : 4)
  const moreItems = navItems.length > 4 ? navItems.slice(3) : []

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-60 flex-col border-r border-sidebar-border bg-sidebar p-4 sm:flex">
        <div className="mb-6 flex items-center gap-2 px-2">
          {restaurantQuery.data?.logo_url ? (
            <img src={restaurantQuery.data.logo_url} alt="" className="size-8 shrink-0 rounded-lg object-cover" />
          ) : (
            <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <UtensilsCrossed className="size-4.5" />
            </div>
          )}
          <span className="font-heading truncate text-base font-semibold text-sidebar-foreground">
            {restaurantQuery.data?.name ?? 'RMS'}
          </span>
        </div>
        <nav className="flex flex-col gap-1">
          {navItems.map((item) => (
            <NavLinkItem key={item.to} item={item} badge={item.label === 'Billing' ? pendingInvoiceCount : 0} />
          ))}
        </nav>
      </aside>

      <div className="flex min-h-screen flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border/60 bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80">
          <span className="text-muted-foreground text-sm font-medium">{roleLabel(profile?.role)}</span>
          <div className="flex items-center gap-1">
            <ThemeToggle className="size-9" />
            {notificationsItem && (
              <>
                <Button variant="ghost" size="icon" className="size-9" onClick={toggleMuted}>
                  {muted ? <VolumeX className="size-4.5" /> : <Volume2 className="size-4.5" />}
                  <span className="sr-only">{muted ? 'Unmute notifications' : 'Mute notifications'}</span>
                </Button>
                <Link
                  to={notificationsItem.to}
                  className="hover:bg-muted relative flex size-9 items-center justify-center rounded-lg transition-colors"
                >
                  <Bell className="size-4.5" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary" />
                  )}
                  <span className="sr-only">Notifications</span>
                </Link>
              </>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="hover:bg-muted flex items-center gap-2 rounded-lg px-2 py-1" type="button">
                  <Avatar size="sm">
                    <AvatarFallback>{initialsFor(profile?.full_name)}</AvatarFallback>
                  </Avatar>
                  <span className="text-sm font-medium">{profile?.full_name}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault()
                    setChangePasswordTouched(true)
                    setChangePasswordOpen(true)
                  }}
                >
                  <KeyRound className="size-4" />
                  Change password
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void signOut()}>Sign out</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="flex-1 p-6 pb-24 sm:pb-6">
          <Outlet />
        </main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-sidebar-border bg-sidebar pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_8px_-2px_rgb(0_0_0/0.08)] sm:hidden">
        {primaryItems.map((item) => {
          const Icon = item.icon
          const badge = item.label === 'Billing' ? pendingInvoiceCount : 0
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium text-sidebar-foreground/70 transition-colors duration-150',
                  isActive && 'text-primary',
                )
              }
            >
              <span className="relative">
                {Icon && <Icon className="size-5" />}
                {badge > 0 && <span className="absolute -top-1 -right-1.5 size-2 rounded-full bg-primary" />}
              </span>
              {item.label}
            </NavLink>
          )
        })}
        {moreItems.length > 0 && (
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            className="flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium text-sidebar-foreground/70"
          >
            <MoreHorizontal className="size-5" />
            More
          </button>
        )}
      </nav>

      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Menu</DialogTitle>
          </DialogHeader>
          <nav className="flex flex-col gap-1">
            {moreItems.map((item) => (
              <NavLinkItem
                key={item.to}
                item={item}
                onClick={() => setMoreOpen(false)}
                badge={item.label === 'Billing' ? pendingInvoiceCount : 0}
              />
            ))}
          </nav>
        </DialogContent>
      </Dialog>

      {changePasswordTouched && (
        <Suspense fallback={null}>
          <ChangePasswordDialog open={changePasswordOpen} onOpenChange={setChangePasswordOpen} />
        </Suspense>
      )}
    </div>
  )
}
