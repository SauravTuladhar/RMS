import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { IngredientFormDialog } from '@/features/admin/IngredientFormDialog'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { listIngredients } from '@/services/inventory'

export function IngredientsTab() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const ingredientsQuery = useQuery({ queryKey: ['ingredients', restaurantId], queryFn: () => listIngredients(restaurantId) })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['ingredients', restaurantId] })
  }

  if (ingredientsQuery.isLoading) return <Skeleton className="h-40" />
  const ingredients = ingredientsQuery.data ?? []

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <IngredientFormDialog onSaved={refresh} trigger={<Button size="sm">New ingredient</Button>} />
      </div>
      {ingredients.length === 0 ? (
        <EmptyState title="No ingredients yet" />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {ingredients.map((ing) => {
              const low = ing.low_stock_threshold != null && ing.current_stock <= ing.low_stock_threshold
              return (
                <div key={ing.id} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="flex flex-col">
                    <span className="font-medium">{ing.name}</span>
                    <span className="text-muted-foreground text-xs">
                      {ing.current_stock} {ing.unit} in stock
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {low && <Badge variant="destructive">Low stock</Badge>}
                    {!ing.is_active && <Badge variant="outline">Inactive</Badge>}
                    <IngredientFormDialog ingredient={ing} onSaved={refresh} trigger={<Button variant="outline" size="sm">Edit</Button>} />
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
