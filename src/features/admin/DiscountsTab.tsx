import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { DiscountFormDialog } from '@/features/admin/DiscountFormDialog'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import { listDiscounts } from '@/services/billing'

export function DiscountsTab() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const discountsQuery = useQuery({
    queryKey: ['discounts', restaurantId],
    queryFn: () => listDiscounts(restaurantId),
  })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['discounts', restaurantId] })
  }

  if (discountsQuery.isLoading) return <Skeleton className="h-40" />
  const discounts = discountsQuery.data ?? []

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <DiscountFormDialog onSaved={refresh} trigger={<Button size="sm">New discount</Button>} />
      </div>
      {discounts.length === 0 ? (
        <EmptyState title="No discounts yet" />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {discounts.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="flex flex-col">
                  <span className="font-medium">{d.name}</span>
                  <span className="text-muted-foreground text-xs">
                    {d.type === 'PERCENTAGE' ? `${d.value}%` : formatNPR(d.value)}
                    {d.requires_authorization ? ' · requires authorization' : ''}
                    {!d.is_active ? ' · inactive' : ''}
                  </span>
                </div>
                <DiscountFormDialog discount={d} onSaved={refresh} trigger={<Button variant="outline" size="sm">Edit</Button>} />
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
