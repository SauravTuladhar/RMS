import { useQuery } from '@tanstack/react-query'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useAuth } from '@/features/auth/useAuth'
import { useRealtimeTable } from '@/hooks/useRealtimeTable'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { listCompletedKitchenOrders, listKitchenOrders } from '@/services/orders'

export function ChefDashboardPage() {
  const restaurantId = useRestaurantId()
  const { profile } = useAuth()

  const activeQueryKey = ['kitchenOrders', restaurantId]
  const activeQuery = useQuery({
    queryKey: activeQueryKey,
    queryFn: () => listKitchenOrders(restaurantId),
    refetchInterval: 15000,
  })
  const completedQuery = useQuery({
    queryKey: ['completedKitchenOrders', restaurantId],
    queryFn: () => listCompletedKitchenOrders(restaurantId),
  })

  useRealtimeTable(['orders', 'order_items', 'order_batches'], restaurantId, [activeQueryKey])

  if (activeQuery.isLoading || completedQuery.isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    )
  }

  const activeOrders = activeQuery.data ?? []
  const allActiveItems = activeOrders.flatMap((o) => o.items)
  const newCount = allActiveItems.filter((i) => i.status === 'NEW').length
  const preparingCount = allActiveItems.filter((i) => i.status === 'ACCEPTED' || i.status === 'PREPARING').length
  const readyCount = allActiveItems.filter((i) => i.status === 'READY').length
  const completedToday = completedQuery.data?.length ?? 0

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Welcome back, {profile?.full_name?.split(' ')[0] ?? 'chef'}</h1>
        <p className="text-muted-foreground text-sm">Here's what's cooking right now.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-normal text-muted-foreground">Active orders</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{activeOrders.length}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-normal text-muted-foreground">New items</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{newCount}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-normal text-muted-foreground">Preparing</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{preparingCount}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-normal text-muted-foreground">Ready</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{readyCount}</CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-normal text-muted-foreground">Completed today</CardTitle>
        </CardHeader>
        <CardContent className="text-2xl font-semibold">{completedToday}</CardContent>
      </Card>
    </div>
  )
}
