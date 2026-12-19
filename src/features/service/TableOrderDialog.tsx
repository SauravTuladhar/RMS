import { useQuery } from '@tanstack/react-query'
import { Lock, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { HourlyChargeControl } from '@/components/common/HourlyChargeControl'
import { StatusBadge } from '@/components/common/StatusBadge'
import { AddBatchDialog } from '@/features/service/AddBatchDialog'
import { HoldOrderDialog } from '@/features/service/HoldOrderDialog'
import { MergeIntoTableDialog } from '@/features/service/MergeIntoTableDialog'
import { useAuth } from '@/features/auth/useAuth'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { listDiscounts } from '@/services/billing'
import {
  applyDiscount,
  listActiveOrdersForTables,
  listOrderForTable,
  removeTableHourlyCharge,
  requestBill,
  updateOrderItemStatus,
} from '@/services/orders'
import { getSettings } from '@/services/settings'
import { closeTable, type RestaurantTable } from '@/services/tables'

// Radix's Select.Item forbids an empty-string value (it's reserved for "no selection"),
// so "no discount" needs its own sentinel instead of "".
const NO_DISCOUNT = 'none'

export function TableOrderDialog({
  table,
  allTables,
  open,
  onOpenChange,
  onChanged,
}: {
  table: RestaurantTable
  allTables: RestaurantTable[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onChanged: () => void
}) {
  const restaurantId = useRestaurantId()
  const { profile } = useAuth()
  const canApplyDiscount = profile?.role === 'ADMIN' || profile?.role === 'RESTRODESK'
  const isAdmin = profile?.role === 'ADMIN'
  const [addOpen, setAddOpen] = useState(false)
  const [discountChoice, setDiscountChoice] = useState<string | null>(null)

  const orderQuery = useQuery({
    queryKey: ['orderForTable', table.id],
    queryFn: () => listOrderForTable(table.id),
    enabled: open,
  })
  const settingsQuery = useQuery({
    queryKey: ['settings', restaurantId],
    queryFn: () => getSettings(restaurantId),
    enabled: open,
  })
  const hourlyChargeEnabled = settingsQuery.data?.hourly_table_charge_enabled ?? false
  useEffect(() => {
    // Deliberate: resets the editable discount choice when the loaded order changes,
    // keyed on the narrower id/discount_id fields rather than orderQuery.data itself so
    // this doesn't re-run on every refetch that returns an equal-but-new object.
    // eslint-disable-next-line react/set-state-in-effect
    if (orderQuery.data) setDiscountChoice(orderQuery.data.discount_id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderQuery.data?.id, orderQuery.data?.discount_id])
  const discountsQuery = useQuery({
    queryKey: ['discounts', restaurantId],
    queryFn: () => listDiscounts(restaurantId),
    enabled: open,
  })
  const otherOccupiedTableIds = allTables
    .filter((t) => t.id !== table.id && (t.status === 'OCCUPIED' || t.status === 'BILL_REQUESTED'))
    .map((t) => t.id)
  const otherOrdersQuery = useQuery({
    queryKey: ['activeOrdersForTables', otherOccupiedTableIds],
    queryFn: () => listActiveOrdersForTables(otherOccupiedTableIds),
    enabled: open && otherOccupiedTableIds.length > 0,
  })
  const mergeCandidates = (otherOrdersQuery.data ?? []).flatMap((o) => {
    const t = allTables.find((t) => t.id === o.table_id)
    return t ? [{ table: t, orderId: o.id }] : []
  })

  function refresh() {
    void orderQuery.refetch()
    onChanged()
  }

  async function handleApplyDiscount() {
    if (!orderQuery.data) return
    try {
      await applyDiscount(orderQuery.data.id, discountChoice || null)
      toast.success(discountChoice ? 'Discount applied' : 'Discount removed')
      refresh()
    } catch (error) {
      logClientError('TableOrderDialog.handleApplyDiscount', error)
      toast.error(getErrorMessage(error, 'Could not apply discount'))
    }
  }

  async function handleMarkServed(itemId: string) {
    try {
      await updateOrderItemStatus(itemId, 'SERVED')
      refresh()
    } catch (error) {
      logClientError('TableOrderDialog.handleMarkServed', error)
      toast.error(getErrorMessage(error, 'Could not update item'))
    }
  }

  async function handleRequestBill() {
    if (!orderQuery.data) return
    try {
      await requestBill(orderQuery.data.id)
      toast.success('Bill requested')
      refresh()
    } catch (error) {
      logClientError('TableOrderDialog.handleRequestBill', error)
      toast.error(getErrorMessage(error, 'Could not request bill'))
    }
  }

  async function handleRemoveHourlyCharge() {
    if (!orderQuery.data) return
    try {
      await removeTableHourlyCharge(orderQuery.data.id)
      toast.success('Hourly charge removed')
      refresh()
    } catch (error) {
      logClientError('TableOrderDialog.handleRemoveHourlyCharge', error)
      toast.error(getErrorMessage(error, 'Could not remove hourly charge'))
    }
  }

  async function handleClearTable() {
    try {
      await closeTable(table.id)
      toast.success(`${table.table_number} cleared`)
      onOpenChange(false)
      onChanged()
    } catch (error) {
      logClientError('TableOrderDialog.handleClearTable', error)
      toast.error(getErrorMessage(error, 'Could not clear table'))
    }
  }

  const order = orderQuery.data

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {table.table_number} <StatusBadge status={table.status} className="ml-2" />
          </DialogTitle>
        </DialogHeader>

        {orderQuery.isLoading && <Skeleton className="h-40" />}
        {!orderQuery.isLoading && !order && (
          <div className="flex flex-col gap-3">
            <EmptyState title="No active order on this table" description="The bill for this table has already been settled, cancelled, or written off." />
            <Button onClick={handleClearTable}>Clear table</Button>
          </div>
        )}

        {order && (
          <div className="flex flex-col gap-4">
            <div className="text-muted-foreground flex items-center justify-between text-sm">
              <span>{order.customer_name ?? 'Walk-in'} · {order.customer_count ?? '—'} guests</span>
              <span className="font-medium text-foreground">{formatNPR(order.total_amount)}</span>
            </div>
            <div className="flex flex-col gap-2">
              {order.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-2 border-b pb-2 text-sm last:border-b-0">
                  <div className="flex flex-col">
                    <span className="font-medium">
                      {item.quantity}× {item.item_name}
                      {item.variant_name ? ` (${item.variant_name})` : ''}
                    </span>
                    {item.special_instructions && <span className="text-muted-foreground italic">{item.special_instructions}</span>}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={item.status} />
                    {item.status === 'READY' && (
                      <Button size="sm" variant="outline" onClick={() => handleMarkServed(item.id)}>
                        Mark served
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {canApplyDiscount && (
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
                        const locked = d.requires_authorization && !isAdmin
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

            {hourlyChargeEnabled && table.occupied_at && order.hourly_charge_amount != null && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">
                  Table charge: {order.hourly_occupied_hours} hrs × {formatNPR(order.hourly_rate ?? 0)}/hr ={' '}
                  {formatNPR(order.hourly_charge_amount)}
                </span>
                <Button variant="ghost" size="sm" onClick={handleRemoveHourlyCharge}>
                  Remove
                </Button>
              </div>
            )}
            {hourlyChargeEnabled && table.occupied_at && order.hourly_charge_amount == null && (
              <HourlyChargeControl orderId={order.id} occupiedAt={table.occupied_at} onDone={refresh} />
            )}

            <div className="flex gap-2">
              <Button variant="outline" className="flex-1" onClick={() => setAddOpen(true)}>
                <Plus /> Add items
              </Button>
              <Button
                className="flex-1"
                disabled={order.order_status === 'BILL_REQUESTED' || order.order_status === 'COMPLETED'}
                onClick={handleRequestBill}
              >
                Request bill
              </Button>
            </div>

            <div className="flex gap-2">
              {(order.order_status === 'SERVED' || order.order_status === 'BILL_REQUESTED') && (
                <HoldOrderDialog orderId={order.id} onDone={refresh} />
              )}
              {order.order_status === 'BILL_REQUESTED' && (
                <Button variant="outline" className="flex-1" onClick={handleClearTable}>
                  Clear table
                </Button>
              )}
              {mergeCandidates.length > 0 && <MergeIntoTableDialog orderId={order.id} candidates={mergeCandidates} onDone={refresh} />}
            </div>
          </div>
        )}
      </DialogContent>

      {order && (
        <AddBatchDialog orderId={order.id} restaurantId={restaurantId} open={addOpen} onOpenChange={setAddOpen} onAdded={refresh} />
      )}
    </Dialog>
  )
}
