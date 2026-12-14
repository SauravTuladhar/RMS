import { Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { EmptyState } from '@/components/common/EmptyState'
import { formatNPR } from '@/lib/currency'
import type { useOrderCart } from '@/features/service/useOrderCart'

export function CartDrawer({
  cart,
  open,
  onOpenChange,
  beforeLines,
  submitLabel,
  onSubmit,
  submitting,
}: {
  cart: ReturnType<typeof useOrderCart>
  open: boolean
  onOpenChange: (open: boolean) => void
  beforeLines?: React.ReactNode
  submitLabel: string
  onSubmit: () => void | Promise<void>
  submitting: boolean
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button className="relative">
          <ShoppingCart />
          Cart
          {cart.itemCount > 0 && (
            <span className="bg-primary-foreground text-primary absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full text-xs font-semibold">
              {cart.itemCount}
            </span>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Order summary</DialogTitle>
        </DialogHeader>

        {beforeLines}

        {cart.lines.length === 0 ? (
          <EmptyState title="Cart is empty" description="Add items from the menu to build this order." />
        ) : (
          <div className="flex flex-col gap-3">
            {cart.lines.map((line) => (
              <div key={line.key} className="flex items-start justify-between gap-3 border-b pb-3 last:border-b-0">
                <div className="flex flex-col gap-0.5 text-sm">
                  <span className="font-medium">
                    {line.name}
                    {line.variantName ? ` — ${line.variantName}` : ''}
                  </span>
                  {line.addonNames.length > 0 && (
                    <span className="text-muted-foreground">+ {line.addonNames.join(', ')}</span>
                  )}
                  {line.specialInstructions && <span className="text-muted-foreground italic">“{line.specialInstructions}”</span>}
                  <span className="text-muted-foreground">{formatNPR(line.unitPrice + line.addonsTotal)} each</span>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      onClick={() => cart.setQuantity(line.key, line.quantity - 1)}
                      aria-label={`Decrease quantity of ${line.name}`}
                    >
                      <Minus />
                    </Button>
                    <span className="w-5 text-center text-sm">{line.quantity}</span>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-sm"
                      onClick={() => cart.setQuantity(line.key, line.quantity + 1)}
                      aria-label={`Increase quantity of ${line.name}`}
                    >
                      <Plus />
                    </Button>
                    <Button type="button" variant="ghost" size="icon-sm" onClick={() => cart.removeLine(line.key)} aria-label={`Remove ${line.name} from cart`}>
                      <Trash2 />
                    </Button>
                  </div>
                  <span className="text-sm font-medium">{formatNPR((line.unitPrice + line.addonsTotal) * line.quantity)}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        <DialogFooter className="flex-col gap-3 sm:flex-col">
          <div className="flex w-full items-center justify-between font-medium">
            <span>Subtotal</span>
            <span>{formatNPR(cart.subtotal)}</span>
          </div>
          <Button type="button" className="w-full" disabled={cart.lines.length === 0 || submitting} onClick={() => void onSubmit()}>
            {submitting ? 'Submitting…' : submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
