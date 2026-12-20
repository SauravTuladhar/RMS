import { Navigate, useLocation } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { DashboardShell, type NavItem } from '@/components/layout/DashboardShell'
import { ModuleDisabledNotice } from '@/components/common/ModuleDisabledNotice'
import { useAuth } from '@/features/auth/useAuth'
import { useSettings } from '@/hooks/useSettings'
import type { AppRole } from '@/integrations/supabase/types'
import { LoadingScreen } from './guards'
import { roleHome } from './roleHome'

export function RoleLayout({
  roles,
  navItems,
  requiredModule,
}: {
  roles: AppRole[]
  navItems: NavItem[]
  /** When set, this whole role group is blocked (with a notice instead of its dashboard) if the module is off. */
  requiredModule?: 'hotel' | 'restaurant'
}) {
  const { user, profile, isLoading, signOut } = useAuth()
  const location = useLocation()
  const settingsQuery = useSettings(profile?.restaurant_id ?? '', !!profile?.restaurant_id)

  if (isLoading) return <LoadingScreen />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (!profile) return <Navigate to="/complete-setup" replace />
  if (!roles.includes(profile.role)) return <Navigate to={roleHome(profile.role)} replace />

  if (requiredModule) {
    if (settingsQuery.isLoading) return <LoadingScreen />
    const moduleEnabled =
      requiredModule === 'hotel' ? settingsQuery.data?.hotel_module_enabled : settingsQuery.data?.restaurant_module_enabled
    if (!moduleEnabled) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6">
          <ModuleDisabledNotice module={requiredModule} />
          <Button variant="outline" onClick={signOut}>
            Sign out
          </Button>
        </div>
      )
    }
  }

  const visibleNavItems = navItems.filter((item) => {
    if (item.module === 'hotel') return settingsQuery.data?.hotel_module_enabled ?? false
    if (item.module === 'restaurant') return settingsQuery.data?.restaurant_module_enabled ?? false
    return true
  })

  return <DashboardShell navItems={visibleNavItems} />
}
