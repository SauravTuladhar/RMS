import { Navigate, useLocation } from 'react-router-dom'
import { DashboardShell, type NavItem } from '@/components/layout/DashboardShell'
import { useAuth } from '@/features/auth/useAuth'
import type { AppRole } from '@/integrations/supabase/types'
import { LoadingScreen } from './guards'
import { roleHome } from './roleHome'

export function RoleLayout({ roles, navItems }: { roles: AppRole[]; navItems: NavItem[] }) {
  const { user, profile, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) return <LoadingScreen />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (!profile) return <Navigate to="/complete-setup" replace />
  if (!roles.includes(profile.role)) return <Navigate to={roleHome(profile.role)} replace />

  return <DashboardShell navItems={navItems} />
}
