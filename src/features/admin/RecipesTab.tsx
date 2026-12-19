import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { deleteRecipe, listIngredients, listRecipesForItem, upsertRecipe } from '@/services/inventory'
import { listMenuItemsWithOptions } from '@/services/menu'

function RecipeRow({ ingredientName, quantity, onDelete }: { ingredientName: string; quantity: number; onDelete: () => Promise<void> }) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span>
        {ingredientName} — {quantity}
      </span>
      <ConfirmDialog
        trigger={
          <Button variant="ghost" size="sm" type="button">
            Remove
          </Button>
        }
        title="Remove this ingredient from the recipe?"
        confirmLabel="Remove"
        variant="destructive"
        onConfirm={onDelete}
      />
    </div>
  )
}

export function RecipesTab() {
  const restaurantId = useRestaurantId()
  const [menuItemId, setMenuItemId] = useState('')
  const [newIngredientId, setNewIngredientId] = useState('')
  const [newQuantity, setNewQuantity] = useState('')

  const itemsQuery = useQuery({ queryKey: ['menuItems', restaurantId], queryFn: () => listMenuItemsWithOptions(restaurantId) })
  const ingredientsQuery = useQuery({ queryKey: ['ingredients', restaurantId], queryFn: () => listIngredients(restaurantId) })
  const recipeQuery = useQuery({
    queryKey: ['recipes', menuItemId],
    queryFn: () => listRecipesForItem(menuItemId),
    enabled: !!menuItemId,
  })

  function refresh() {
    void recipeQuery.refetch()
  }

  async function handleAdd() {
    if (!menuItemId || !newIngredientId || !newQuantity) return
    try {
      await upsertRecipe({ menu_item_id: menuItemId, ingredient_id: newIngredientId, quantity_required: Number(newQuantity) })
      setNewQuantity('')
      refresh()
    } catch (error) {
      logClientError('RecipesTab.handleAdd', error)
      toast.error(getErrorMessage(error, 'Could not save recipe item'))
    }
  }

  if (itemsQuery.isLoading || ingredientsQuery.isLoading) return <Skeleton className="h-40" />

  const items = itemsQuery.data ?? []
  const ingredients = ingredientsQuery.data ?? []
  const ingredientById = new Map(ingredients.map((i) => [i.id, i]))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label>Menu item</Label>
        <Select value={menuItemId} onValueChange={setMenuItemId}>
          <SelectTrigger className="w-64">
            <SelectValue placeholder="Select a menu item" />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.id} value={item.id}>
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {menuItemId && (
        <div className="flex flex-col gap-2">
          {(recipeQuery.data ?? []).map((r) => (
            <RecipeRow
              key={r.id}
              ingredientName={ingredientById.get(r.ingredient_id)?.name ?? 'Unknown'}
              quantity={r.quantity_required}
              onDelete={async () => {
                await deleteRecipe(r.id)
                refresh()
              }}
            />
          ))}
          <div className="flex items-center gap-2">
            <Select value={newIngredientId} onValueChange={setNewIngredientId}>
              <SelectTrigger className="flex-1">
                <SelectValue placeholder="Ingredient" />
              </SelectTrigger>
              <SelectContent>
                {ingredients.map((i) => (
                  <SelectItem key={i.id} value={i.id}>
                    {i.name} ({i.unit})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input placeholder="Qty required" type="number" step="0.01" value={newQuantity} onChange={(e) => setNewQuantity(e.target.value)} className="w-32" />
            <Button variant="outline" onClick={handleAdd}>
              Add
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
