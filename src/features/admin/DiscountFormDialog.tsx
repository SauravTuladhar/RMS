import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { createDiscount, updateDiscount, type Discount } from '@/services/billing'

const DISCOUNT_TYPES = ['PERCENTAGE', 'FIXED_AMOUNT'] as const

export function DiscountFormDialog({ discount, trigger, onSaved }: { discount?: Discount; trigger: React.ReactNode; onSaved: () => void }) {
  const restaurantId = useRestaurantId()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(discount?.name ?? '')
  const [type, setType] = useState<(typeof DISCOUNT_TYPES)[number]>(discount?.type ?? 'PERCENTAGE')
  const [value, setValue] = useState(String(discount?.value ?? ''))
  const [requiresAuth, setRequiresAuth] = useState(discount?.requires_authorization ?? false)
  const [isActive, setIsActive] = useState(discount?.is_active ?? true)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (!name.trim() || !value) {
      toast.error('Name and value are required')
      return
    }
    setSubmitting(true)
    try {
      const patch = { name: name.trim(), type, value: Number(value), requires_authorization: requiresAuth, is_active: isActive }
      if (discount) {
        await updateDiscount(discount.id, patch)
      } else {
        await createDiscount({ ...patch, restaurant_id: restaurantId })
      }
      toast.success(discount ? 'Discount updated' : 'Discount created')
      setOpen(false)
      onSaved()
    } catch (error) {
      logClientError('DiscountFormDialog.handleSubmit', error)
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
          <DialogTitle>{discount ? 'Edit discount' : 'New discount'}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="discount_name">Name</Label>
            <Input id="discount_name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5">
              <Label>Type</Label>
              <Select value={type} onValueChange={(v) => setType(v as (typeof DISCOUNT_TYPES)[number])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DISCOUNT_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t === 'PERCENTAGE' ? 'Percentage' : 'Fixed amount'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="discount_value">Value</Label>
              <Input id="discount_value" type="number" step="0.01" value={value} onChange={(e) => setValue(e.target.value)} />
            </div>
          </div>
          <div className="flex items-center justify-between">
            <Label>Requires authorization</Label>
            <Switch checked={requiresAuth} onCheckedChange={setRequiresAuth} />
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
