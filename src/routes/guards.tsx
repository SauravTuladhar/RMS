import type { ReactNode } from 'react'
import { lazy } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '@/features/auth/useAuth'
import { roleHome } from './roleHome'

const PublicHomePage = lazy(() => import('@/features/public/PublicHomePage').then((m) => ({ default: m.PublicHomePage })))

export function LoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <p className="text-muted-foreground text-sm">Loading…</p>
    </div>
  )
}

// /login, /signup, /forgot-password -- only a signed-out visitor should see these.
export function RequireGuest({ children }: { children: ReactNode }) {
  const { user, profile, isLoading } = useAuth()
  if (isLoading) return <LoadingScreen />
  if (user && profile) return <Navigate to={roleHome(profile.role)} replace />
  if (user && !profile) return <Navigate to="/complete-setup" replace />
  return <>{children}</>
}

// /complete-setup -- needs an authenticated user who has no profile row yet.
export function RequireNoProfileYet({ children }: { children: ReactNode }) {
  const { user, profile, isLoading } = useAuth()
  const location = useLocation()
  if (isLoading) return <LoadingScreen />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  if (profile) return <Navigate to={roleHome(profile.role)} replace />
  return <>{children}</>
}

// "/" -- send a visitor wherever their current auth/profile state says they belong.
export function RootRedirect() {
  const { user, profile, isLoading } = useAuth()
  if (isLoading) return <LoadingScreen />
  if (!user) return <PublicHomePage />
  if (!profile) return <Navigate to="/complete-setup" replace />
  return <Navigate to={roleHome(profile.role)} replace />
}
