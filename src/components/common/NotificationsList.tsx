import { useQuery, useQueryClient } from '@tanstack/react-query'
import { formatDistanceToNow } from 'date-fns'
import { Bell, BellOff } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { useAuth } from '@/features/auth/useAuth'
import { useRealtimeTable } from '@/hooks/useRealtimeTable'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { listNotifications, markNotificationRead } from '@/services/notifications'

export function NotificationsList() {
  const restaurantId = useRestaurantId()
  const { profile } = useAuth()
  const queryClient = useQueryClient()
  const userId = profile!.id
  const role = profile!.role

  const queryKey = ['notifications', restaurantId, userId]
  const notificationsQuery = useQuery({
    queryKey,
    queryFn: () => listNotifications(restaurantId, userId, role),
    refetchInterval: 20000,
  })

  useRealtimeTable(['notifications'], restaurantId, [queryKey])

  async function handleMarkRead(id: string) {
    await markNotificationRead(id)
    void queryClient.invalidateQueries({ queryKey })
  }

  if (notificationsQuery.isLoading) {
    return (
      <div className="flex flex-col gap-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-16" />
        ))}
      </div>
    )
  }

  if (notificationsQuery.isError) {
    return <EmptyState title="Couldn't load notifications" description={(notificationsQuery.error as Error).message} />
  }

  const notifications = notificationsQuery.data ?? []

  if (notifications.length === 0) {
    return <EmptyState icon={BellOff} title="No notifications yet" description="You're all caught up." />
  }

  return (
    <div className="flex flex-col gap-2">
      {notifications.map((n) => (
        <Card key={n.id} className={n.is_read ? 'opacity-60' : ''}>
          <CardContent className="flex items-start justify-between gap-3 py-3">
            <div className="flex items-start gap-2.5">
              <Bell className="text-muted-foreground mt-0.5 size-4 shrink-0" />
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">{n.title}</span>
                  {!n.is_read && <Badge variant="secondary">New</Badge>}
                </div>
                {n.body && <p className="text-muted-foreground text-sm">{n.body}</p>}
                <span className="text-muted-foreground text-xs">{formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}</span>
              </div>
            </div>
            {!n.is_read && (
              <Button variant="ghost" size="sm" onClick={() => handleMarkRead(n.id)}>
                Mark read
              </Button>
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  )
}
