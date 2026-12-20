import { Building2, Mail, Menu, MapPin, Phone } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { usePublicHotelInfo } from '@/features/public/usePublicHotelInfo'

const CURRENT_YEAR = new Date().getFullYear()

const NAV_LINKS = [
  { to: '/', label: 'Home', module: undefined },
  { to: '/rooms', label: 'Rooms', module: 'hotel' as const },
  { to: '/book', label: 'Book', module: 'hotel' as const },
  { to: '/restaurant', label: 'Restaurant', module: 'restaurant' as const },
  { to: '/menu', label: 'Menu', module: 'restaurant' as const },
]

export function PublicLayout({ children }: { children: ReactNode }) {
  const hotelQuery = usePublicHotelInfo()
  const hotel = hotelQuery.data

  // Fails open (shows the link) while the flag is unknown, same as useModuleGuard --
  // this hiding is UX only, the RPCs are the real enforcement boundary.
  const navLinks = NAV_LINKS.filter((link) => {
    if (link.module === 'hotel') return hotel?.hotel_module_enabled ?? true
    if (link.module === 'restaurant') return hotel?.restaurant_module_enabled ?? true
    return true
  })

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            {hotel?.logo_url ? (
              <img
                src={hotel.logo_url}
                alt={hotel.name}
                className="size-9 rounded-lg object-cover ring-1 ring-foreground/10"
              />
            ) : (
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Building2 className="size-5" />
              </div>
            )}
            <span className="font-heading text-lg font-semibold tracking-tight">
              {hotel?.name ?? 'Our Hotel & Restaurant'}
            </span>
          </Link>

          <nav className="hidden items-center gap-6 sm:flex">
            {navLinks.map((link) => (
              <Link
                key={link.to}
                to={link.to}
                className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="hidden shrink-0 rounded-lg border border-input px-3 py-1.5 text-sm font-medium transition-colors hover:bg-muted sm:inline-block"
            >
              Staff Login
            </Link>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" className="sm:hidden" aria-label="Open menu">
                  <Menu />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {navLinks.map((link) => (
                  <DropdownMenuItem key={link.to} asChild>
                    <Link to={link.to}>{link.label}</Link>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link to="/login">Staff Login</Link>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t bg-muted/30">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:px-6 md:flex-row md:items-start md:justify-between">
          <div className="flex flex-col gap-1.5">
            <span className="font-heading text-base font-semibold">{hotel?.name ?? 'Our Hotel & Restaurant'}</span>
            <p className="max-w-sm text-sm text-muted-foreground">
              A comfortable stay and a relaxed place to eat, all under one roof.
            </p>
          </div>

          <div className="flex flex-col gap-2 text-sm text-muted-foreground">
            {hotel?.address && (
              <div className="flex items-center gap-2">
                <MapPin className="size-4 shrink-0" />
                <span>{hotel.address}</span>
              </div>
            )}
            {hotel?.phone && (
              <div className="flex items-center gap-2">
                <Phone className="size-4 shrink-0" />
                <span>{hotel.phone}</span>
              </div>
            )}
            {hotel?.email && (
              <div className="flex items-center gap-2">
                <Mail className="size-4 shrink-0" />
                <span>{hotel.email}</span>
              </div>
            )}
          </div>
        </div>
        <div className="border-t px-4 py-4 text-center text-xs text-muted-foreground sm:px-6">
          &copy; {CURRENT_YEAR} {hotel?.name ?? 'Our Hotel & Restaurant'}. All rights reserved.
        </div>
      </footer>
    </div>
  )
}
