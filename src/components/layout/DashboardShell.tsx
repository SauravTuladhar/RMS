import { UtensilsCrossed } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Separator } from '@/components/ui/separator'
import { useAuth } from '@/features/auth/useAuth'
import { cn } from '@/lib/utils'

export interface NavItem {
  label: string
  to: string
}

function initialsFor(fullName: string | undefined) {
  if (!fullName) return '?'
  return fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('')
}

export function DashboardShell({ navItems }: { navItems: NavItem[] }) {
  const { profile, signOut } = useAuth()

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-56 flex-col border-r p-4 sm:flex">
        <div className="mb-6 flex items-center gap-2 px-2">
          <UtensilsCrossed className="size-5" />
          <span className="font-semibold">RMS</span>
        </div>
        <nav className="flex flex-col gap-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'text-muted-foreground hover:bg-muted hover:text-foreground rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors',
                  isActive && 'bg-muted text-foreground',
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="flex min-h-screen flex-1 flex-col">
        <header className="flex items-center justify-between px-4 py-3">
          <span className="text-muted-foreground text-sm font-medium">{profile?.role}</span>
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
              <DropdownMenuItem onSelect={() => void signOut()}>Sign out</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <Separator />
        <main className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
