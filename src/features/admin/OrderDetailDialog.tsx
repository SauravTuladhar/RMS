import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Lock } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { StatusBadge } from '@/components/common/StatusBadge'
import { CancelOrderDialog } from '@/features/admin/CancelOrderDialog'
import { ForceCloseOrderDialog } from '@/features/admin/ForceCloseOrderDialog'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { listDiscounts } from '@/services/billing'
import { getCustomer } from '@/services/customers'
import { applyDiscount, getOrderWithItems, listOrderStatusHistory, type Order } from '@/services/orders'

const TERMINAL_STATUSES: Order['order_status'][] = ['COMPLETED', 'CANCELLED', 'WRITTEN_OFF']
const DISCOUNT_LOCKED_STATUSES: Order['order_status'][] = ['BILL_REQUESTED', 'COMPLETED', 'CANCELLED', 'WRITTEN_OFF']
// Radix's Select.Item forbids an empty-string value (it's reserved for "no selection"),
// so "no discount" needs its own sentinel instead of "".
const NO_DISCOUNT = 'none'

export function OrderDetailDialog({
  order,
  tableNumber,
  waiterName,
  canManage,
  open,
  onOpenChange,
  onChanged,
}: {
  order: Order
  tableNumber: string | null
  waiterName: string | null
  canManage: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  onChanged: () => void
}) {
  const restaurantId = useRestaurantId()
  const [discountChoice, setDiscountChoice] = useState<string | null>(order.discount_id)
  const detailQuery = useQuery({
    queryKey: ['orderDetail', order.id],
    queryFn: () => getOrderWithItems(order.id),
    enabled: open,
  })
  const historyQuery = useQuery({
    queryKey: ['orderHistory', order.id],
    queryFn: () => listOrderStatusHistory(order.id),
    enabled: open,
  })
  const discountsQuery = useQuery({
    queryKey: ['discounts', restaurantId],
    queryFn: () => listDiscounts(restaurantId),
    enabled: open,
  })
  const customerQuery = useQuery({
    queryKey: ['customer', order.customer_id],
    queryFn: () => getCustomer(order.customer_id!),
    enabled: open && !!order.customer_id,
  })

  async function handleApplyDiscount() {
    try {
      await applyDiscount(order.id, discountChoice || null)
      toast.success(discountChoice ? 'Discount applied' : 'Discount removed')
      onChanged()
      void detailQuery.refetch()
    } catch (error) {
      logClientError('OrderDetailDialog.handleApplyDiscount', error)
      toast.error(getErrorMessage(error, 'Could not apply discount'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Order {order.order_number}</DialogTitle>
        </DialogHeader>

        {detailQuery.isLoading ? (
          <Skeleton className="h-48" />
        ) : detailQuery.data ? (
          <div className="flex flex-col gap-4">
            <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>
                {tableNumber ?? 'No table'} · {waiterName ?? 'Unknown service staff'} · {order.customer_name ?? 'Walk-in'}
              </span>
              <StatusBadge status={order.order_status} />
            </div>

            {customerQuery.data && (
              <div className="text-muted-foreground text-sm">
                {customerQuery.data.name || customerQuery.data.phone} · {customerQuery.data.visit_count} visit
                {customerQuery.data.visit_count === 1 ? '' : 's'} · {formatNPR(customerQuery.data.total_spent)} lifetime
              </div>
            )}

            <div className="flex flex-col divide-y divide-dashed">
              {detailQuery.data.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
                  <span>
                    {item.quantity}× {item.item_name}
                    {item.variant_name ? ` (${item.variant_name})` : ''}
                  </span>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={item.status} />
                    <span className="tabular-nums">
                      {formatNPR((item.unit_price + item.addons.reduce((s, a) => s + a.price, 0)) * item.quantity)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-1 rounded-lg bg-muted/40 p-3 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="tabular-nums">{formatNPR(detailQuery.data.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Discount</span>
                <span className="tabular-nums">-{formatNPR(detailQuery.data.discount_amount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Service charge</span>
                <span className="tabular-nums">{formatNPR(detailQuery.data.service_charge)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Tax</span>
                <span className="tabular-nums">{formatNPR(detailQuery.data.tax_amount)}</span>
              </div>
              <Separator className="my-1" />
              <div className="flex justify-between text-base font-semibold">
                <span>Total</span>
                <span className="tabular-nums text-primary">{formatNPR(detailQuery.data.total_amount)}</span>
              </div>
            </div>

            {order.cancellation_reason && (
              <p className="text-destructive text-sm">Cancelled: {order.cancellation_reason}</p>
            )}
            {order.write_off_reason && (
              <p className="text-destructive text-sm">Force-closed: {order.write_off_reason}</p>
            )}
            {order.held_until && (
              <p className="text-sm">
                Held until {format(new Date(order.held_until), 'MMM d, h:mm a')}
                {order.held_note ? ` — ${order.held_note}` : ''}
              </p>
            )}

            {!!historyQuery.data?.length && (
              <>
                <Separator />
                <div className="flex flex-col gap-1">
                  <Label>History</Label>
                  {historyQuery.data.map((h) => (
                    <div key={h.id} className="text-muted-foreground flex justify-between text-xs">
                      <span>
                        {h.previous_status ? `${h.previous_status} → ` : ''}
                        {h.new_status}
                      </span>
                      <span>{format(new Date(h.changed_at), 'MMM d, h:mm a')}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            {!DISCOUNT_LOCKED_STATUSES.includes(order.order_status) && (
              <div className="flex items-center gap-2">
                <Select
                  value={discountChoice ?? NO_DISCOUNT}
                  onValueChange={(v) => setDiscountChoice(v === NO_DISCOUNT ? null : v)}
                >
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="No discount" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_DISCOUNT}>No discount</SelectItem>
                    {(discountsQuery.data ?? [])
                      .filter((d) => d.is_active)
                      .map((d) => {
                        const locked = d.requires_authorization && !canManage
                        return (
                          <SelectItem key={d.id} value={d.id} disabled={locked}>
                            {locked ? (
                              <span className="flex items-center gap-1.5">
                                <Lock className="size-3.5" /> {d.name} — Requires admin authorization
                              </span>
                            ) : (
                              d.name
                            )}
                          </SelectItem>
                        )
                      })}
                  </SelectContent>
                </Select>
                <Button variant="outline" size="sm" onClick={handleApplyDiscount}>
                  Apply
                </Button>
              </div>
            )}

            {canManage && !TERMINAL_STATUSES.includes(order.order_status) && (
              <div className="flex gap-2">
                <CancelOrderDialog orderId={order.id} onCancelled={onChanged} />
                <ForceCloseOrderDialog orderId={order.id} onDone={onChanged} />
              </div>
            )}
          </div>
        ) : (
          <EmptyState title="Couldn't load order" />
        )}
      </DialogContent>
    </Dialog>
  )
}
