import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { recordPurchase, type Ingredient, type Supplier } from '@/services/inventory'

export function RecordPurchaseDialog({ ingredients, suppliers, onSaved }: { ingredients: Ingredient[]; suppliers: Supplier[]; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [ingredientId, setIngredientId] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [unitCost, setUnitCost] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [invoiceReference, setInvoiceReference] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    const ingredient = ingredients.find((i) => i.id === ingredientId)
    if (!ingredient || !quantity || !unitCost) {
      toast.error('Ingredient, quantity, and unit cost are required')
      return
    }
    setSubmitting(true)
    try {
      await recordPurchase({
        ingredientId,
        supplierId: supplierId || null,
        quantity: Number(quantity),
        unitCost: Number(unitCost),
        purchaseDate,
        invoiceReference: invoiceReference.trim() || null,
      })
      toast.success('Purchase recorded')
      setOpen(false)
      setQuantity('')
      setUnitCost('')
      setInvoiceReference('')
      onSaved()
    } catch (error) {
      logClientError('RecordPurchaseDialog.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not record purchase'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">Record purchase</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record purchase</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label>Ingredient</Label>
            <Select value={ingredientId} onValueChange={setIngredientId}>
              <SelectTrigger>
                <SelectValue placeholder="Select ingredient" />
              </SelectTrigger>
              <SelectContent>
                {ingredients.map((i) => (
                  <SelectItem key={i.id} value={i.id}>
                    {i.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Supplier (optional)</Label>
            <Select value={supplierId} onValueChange={setSupplierId}>
              <SelectTrigger>
                <SelectValue placeholder="No supplier" />
              </SelectTrigger>
              <SelectContent>
                {suppliers.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5">
              <Label>Quantity</Label>
              <Input type="number" step="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Unit cost</Label>
              <Input type="number" step="0.01" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Purchase date</Label>
            <Input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Invoice reference (optional)</Label>
            <Input value={invoiceReference} onChange={(e) => setInvoiceReference(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Recording…' : 'Record purchase'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
