import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { StatusBadge } from '@/components/common/StatusBadge'
import { useAuth } from '@/features/auth/useAuth'
import { useRealtimeTable } from '@/hooks/useRealtimeTable'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import { listActiveOrdersForWaiter } from '@/services/orders'
import { listTables } from '@/services/tables'

export function WaiterDashboardPage() {
  const restaurantId = useRestaurantId()
  const { profile } = useAuth()
  const waiterId = profile!.id

  const tablesQueryKey = ['tables', restaurantId]
  const tablesQuery = useQuery({
    queryKey: tablesQueryKey,
    queryFn: () => listTables(restaurantId),
    refetchInterval: 15000,
  })
  const ordersQueryKey = ['waiterOrders', restaurantId, waiterId]
  const ordersQuery = useQuery({
    queryKey: ordersQueryKey,
    queryFn: () => listActiveOrdersForWaiter(restaurantId, waiterId),
    refetchInterval: 15000,
  })

  useRealtimeTable(['restaurant_tables'], restaurantId, [tablesQueryKey])
  useRealtimeTable(['orders', 'order_items'], restaurantId, [ordersQueryKey])

  if (tablesQuery.isLoading || ordersQuery.isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    )
  }

  const tables = tablesQuery.data ?? []
  const orders = (ordersQuery.data ?? []).filter((o) => !['COMPLETED', 'CANCELLED'].includes(o.order_status))

  const availableCount = tables.filter((t) => t.status === 'AVAILABLE').length
  const occupiedCount = tables.filter((t) => t.status === 'OCCUPIED' || t.status === 'BILL_REQUESTED').length
  const preparingOrders = orders.filter((o) => o.items.some((i) => i.status === 'PREPARING' || i.status === 'ACCEPTED'))
  const readyOrders = orders.filter((o) => o.items.some((i) => i.status === 'READY'))
  const recentOrders = [...orders].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5)

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Welcome back, {profile?.full_name?.split(' ')[0] ?? 'there'}</h1>
        <p className="text-muted-foreground text-sm">Here's what's happening on the floor right now.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-normal text-muted-foreground">Available tables</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{availableCount}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-normal text-muted-foreground">Occupied tables</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{occupiedCount}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-normal text-muted-foreground">Being prepared</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{preparingOrders.length}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-normal text-muted-foreground">Ready to serve</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{readyOrders.length}</CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="font-medium">Recent orders</h2>
        {recentOrders.length === 0 ? (
          <EmptyState title="No recent orders" description="Orders you place will show up here." />
        ) : (
          <Card>
            <CardContent className="divide-y p-0">
              {recentOrders.map((order) => (
                <div key={order.id} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="flex flex-col">
                    <span className="font-medium">Order {order.order_number}</span>
                    <span className="text-muted-foreground text-xs">{format(new Date(order.created_at), 'MMM d, h:mm a')}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium">{formatNPR(order.total_amount)}</span>
                    <StatusBadge status={order.order_status} />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
