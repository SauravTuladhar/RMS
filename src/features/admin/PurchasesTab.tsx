import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { RecordPurchaseDialog } from '@/features/admin/RecordPurchaseDialog'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import { listIngredients, listPurchases, listSuppliers } from '@/services/inventory'

export function PurchasesTab() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const purchasesQuery = useQuery({ queryKey: ['purchases', restaurantId], queryFn: () => listPurchases(restaurantId) })
  const ingredientsQuery = useQuery({ queryKey: ['ingredients', restaurantId], queryFn: () => listIngredients(restaurantId) })
  const suppliersQuery = useQuery({ queryKey: ['suppliers', restaurantId], queryFn: () => listSuppliers(restaurantId) })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['purchases', restaurantId] })
    void queryClient.invalidateQueries({ queryKey: ['ingredients', restaurantId] })
  }

  if (purchasesQuery.isLoading || ingredientsQuery.isLoading || suppliersQuery.isLoading) return <Skeleton className="h-40" />

  const purchases = purchasesQuery.data ?? []
  const ingredients = ingredientsQuery.data ?? []
  const suppliers = suppliersQuery.data ?? []
  const ingredientById = new Map(ingredients.map((i) => [i.id, i]))
  const supplierById = new Map(suppliers.map((s) => [s.id, s]))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <RecordPurchaseDialog ingredients={ingredients} suppliers={suppliers} onSaved={refresh} />
      </div>
      {purchases.length === 0 ? (
        <EmptyState title="No purchases recorded yet" />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {purchases.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="flex flex-col">
                  <span className="font-medium">{ingredientById.get(p.ingredient_id)?.name ?? 'Unknown ingredient'}</span>
                  <span className="text-muted-foreground text-xs">
                    {p.quantity} {ingredientById.get(p.ingredient_id)?.unit ?? ''} · {supplierById.get(p.supplier_id ?? '')?.name ?? 'No supplier'} ·{' '}
                    {format(new Date(p.purchase_date), 'MMM d, yyyy')}
                  </span>
                </div>
                <span className="font-medium">{formatNPR(p.total_cost)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
