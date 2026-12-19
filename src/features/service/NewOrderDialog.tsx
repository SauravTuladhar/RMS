import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { CartDrawer } from '@/features/service/CartDrawer'
import { MenuBrowser } from '@/features/service/MenuBrowser'
import { useOrderCart } from '@/features/service/useOrderCart'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { getCustomerByPhone, linkOrderCustomer } from '@/services/customers'
import { createOrder } from '@/services/orders'
import { type RestaurantTable } from '@/services/tables'

export function NewOrderDialog({
  table,
  open,
  onOpenChange,
  onCreated,
}: {
  table: RestaurantTable
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated: () => void
}) {
  const restaurantId = useRestaurantId()
  const cart = useOrderCart()
  const [cartOpen, setCartOpen] = useState(false)
  const [customerName, setCustomerName] = useState('')
  const [customerCount, setCustomerCount] = useState(String(table.capacity))
  const [customerPhone, setCustomerPhone] = useState('')
  const [debouncedPhone, setDebouncedPhone] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedPhone(customerPhone.trim()), 400)
    return () => clearTimeout(timer)
  }, [customerPhone])

  const existingCustomerQuery = useQuery({
    queryKey: ['customerByPhone', restaurantId, debouncedPhone],
    queryFn: () => getCustomerByPhone(restaurantId, debouncedPhone),
    enabled: debouncedPhone.length >= 7,
  })
  const existingCustomer = existingCustomerQuery.data

  async function handleSubmit() {
    setSubmitting(true)
    try {
      const orderId = await createOrder({
        tableId: table.id,
        customerName: customerName.trim() || null,
        customerCount: Number(customerCount) || null,
        orderType: 'DINE_IN',
        items: cart.toOrderItemInputs(),
      })
      toast.success('Order sent to the kitchen')
      const phone = customerPhone.trim()
      if (phone && orderId) {
        linkOrderCustomer(orderId, phone, customerName.trim() || null).catch((error) => {
          logClientError('NewOrderDialog.linkOrderCustomer', error)
          toast.error('Order sent, but could not link the customer record')
        })
      }
      cart.clear()
      setCartOpen(false)
      onOpenChange(false)
      onCreated()
    } catch (error) {
      logClientError('NewOrderDialog.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not create order'))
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
          <DialogTitle>New order — {table.table_number}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="customer_name">Customer name (optional)</Label>
              <Input id="customer_name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="customer_count">Guests</Label>
              <Input
                id="customer_count"
                type="number"
                min={1}
                value={customerCount}
                onChange={(e) => setCustomerCount(e.target.value)}
              />
            </div>
            <div className="col-span-2 flex flex-col gap-1.5">
              <Label htmlFor="customer_phone">Phone number (optional)</Label>
              <Input
                id="customer_phone"
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
              />
              {existingCustomer && (
                <Badge variant="success" className="w-fit">
                  Returning · visit #{existingCustomer.visit_count + 1} · last on{' '}
                  {format(new Date(existingCustomer.last_visit_at), 'MMM d')}
                </Badge>
              )}
            </div>
          </div>
          <MenuBrowser restaurantId={restaurantId} mode="order" onAddToCart={cart.addLine} />
        </div>
        <DialogFooter>
          <CartDrawer
            cart={cart}
            open={cartOpen}
            onOpenChange={setCartOpen}
            submitLabel="Send order to kitchen"
            submitting={submitting}
            onSubmit={handleSubmit}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
