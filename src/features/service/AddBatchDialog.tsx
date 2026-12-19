import { useState } from 'react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CartDrawer } from '@/features/service/CartDrawer'
import { MenuBrowser } from '@/features/service/MenuBrowser'
import { useOrderCart } from '@/features/service/useOrderCart'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { addOrderBatch } from '@/services/orders'

export function AddBatchDialog({
  orderId,
  restaurantId,
  open,
  onOpenChange,
  onAdded,
}: {
  orderId: string
  restaurantId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onAdded: () => void
}) {
  const cart = useOrderCart()
  const [cartOpen, setCartOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    setSubmitting(true)
    try {
      await addOrderBatch(orderId, cart.toOrderItemInputs())
      toast.success('Items added to order')
      cart.clear()
      setCartOpen(false)
      onOpenChange(false)
      onAdded()
    } catch (error) {
      logClientError('AddBatchDialog.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not add items'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) cart.clear()
        onOpenChange(next)
      }}
    >
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Add items</DialogTitle>
        </DialogHeader>
        <MenuBrowser restaurantId={restaurantId} mode="order" onAddToCart={cart.addLine} />
        <DialogFooter>
          <CartDrawer
            cart={cart}
            open={cartOpen}
            onOpenChange={setCartOpen}
            submitLabel="Add to order"
            submitting={submitting}
            onSubmit={handleSubmit}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
