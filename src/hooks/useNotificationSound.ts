import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { useAuth } from '@/features/auth/useAuth'
import { useMutedSound } from '@/hooks/useMutedSound'
import { useRealtimeTable } from '@/hooks/useRealtimeTable'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { playNotificationSound } from '@/lib/notificationSound'
import { listNotifications } from '@/services/notifications'

/**
 * App-wide: plays a sound and tracks unread count whenever a new notification
 * row appears for this user/role, regardless of which page is open. Mount once
 * near the root of a role's layout (DashboardShell) so it keeps running across
 * every route, not just an Orders-style page.
 */
export function useNotificationSound(enabled: boolean) {
  const restaurantId = useRestaurantId()
  const { profile } = useAuth()
  const { muted, toggleMuted } = useMutedSound('notifications-muted')

  const queryKey = ['notifications-unread', restaurantId, profile?.id]
  const notificationsQuery = useQuery({
    queryKey,
    queryFn: () => listNotifications(restaurantId, profile!.id, profile!.role),
    enabled: enabled && !!profile,
    refetchInterval: 30_000,
  })

  useRealtimeTable(['notifications'], restaurantId, enabled ? [queryKey] : [], 'global')

  const seenIds = useRef<Set<string> | null>(null)

  useEffect(() => {
    if (!notificationsQuery.data) return
    const ids = new Set(notificationsQuery.data.map((n) => n.id))
    if (seenIds.current) {
      const hasNew = [...ids].some((id) => !seenIds.current!.has(id))
      if (hasNew && !muted) playNotificationSound()
    }
    seenIds.current = ids
  }, [notificationsQuery.data, muted])

  const unreadCount = notificationsQuery.data?.filter((n) => !n.is_read).length ?? 0

  return { unreadCount, muted, toggleMuted }
}
