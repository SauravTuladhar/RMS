import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { listCompletedKitchenOrders } from '@/services/orders'

export function ChefCompletedPage() {
  const restaurantId = useRestaurantId()

  const ordersQuery = useQuery({
    queryKey: ['completedKitchenOrders', restaurantId],
    queryFn: () => listCompletedKitchenOrders(restaurantId),
  })

  if (ordersQuery.isLoading) {
    return (
      <div className="flex flex-col gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
    )
  }

  if (ordersQuery.isError) {
    return <EmptyState title="Couldn't load completed orders" description={(ordersQuery.error as Error).message} />
  }

  const orders = ordersQuery.data ?? []

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Completed today" />

      {orders.length === 0 ? (
        <EmptyState title="Nothing completed yet" description="Served and completed orders from today will show up here." />
      ) : (
        <div className="flex flex-col gap-3">
          {orders.map((order) => (
            <Card key={order.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">Order {order.order_number}</CardTitle>
                  <span className="text-muted-foreground text-sm">{format(new Date(order.created_at), 'h:mm a')}</span>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-1.5">
                {order.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between text-sm">
                    <span>
                      {item.quantity}× {item.item_name}
                      {item.variant_name ? ` (${item.variant_name})` : ''}
                    </span>
                    <StatusBadge status={item.status} />
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
