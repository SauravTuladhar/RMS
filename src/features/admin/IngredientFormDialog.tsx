import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { createIngredient, updateIngredient, type Ingredient } from '@/services/inventory'

export function IngredientFormDialog({ ingredient, trigger, onSaved }: { ingredient?: Ingredient; trigger: React.ReactNode; onSaved: () => void }) {
  const restaurantId = useRestaurantId()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(ingredient?.name ?? '')
  const [unit, setUnit] = useState(ingredient?.unit ?? '')
  const [currentStock, setCurrentStock] = useState(String(ingredient?.current_stock ?? 0))
  const [lowStockThreshold, setLowStockThreshold] = useState(ingredient?.low_stock_threshold != null ? String(ingredient.low_stock_threshold) : '')
  const [isActive, setIsActive] = useState(ingredient?.is_active ?? true)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (!name.trim() || !unit.trim()) {
      toast.error('Name and unit are required')
      return
    }
    setSubmitting(true)
    try {
      const patch = {
        name: name.trim(),
        unit: unit.trim(),
        current_stock: Number(currentStock) || 0,
        low_stock_threshold: lowStockThreshold ? Number(lowStockThreshold) : null,
        is_active: isActive,
      }
      if (ingredient) {
        await updateIngredient(ingredient.id, patch)
      } else {
        await createIngredient({ ...patch, restaurant_id: restaurantId })
      }
      toast.success(ingredient ? 'Ingredient updated' : 'Ingredient created')
      setOpen(false)
      onSaved()
    } catch (error) {
      logClientError('IngredientFormDialog.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Something went wrong'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{ingredient ? 'Edit ingredient' : 'New ingredient'}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5">
              <Label>Unit</Label>
              <Input placeholder="kg, pcs, L…" value={unit} onChange={(e) => setUnit(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Current stock</Label>
              <Input type="number" step="0.01" value={currentStock} onChange={(e) => setCurrentStock(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Low stock threshold (optional)</Label>
            <Input type="number" step="0.01" value={lowStockThreshold} onChange={(e) => setLowStockThreshold(e.target.value)} />
          </div>
          <div className="flex items-center justify-between">
            <Label>Active</Label>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Saving…' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
