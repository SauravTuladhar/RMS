import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Lock } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { DateRangeFilter } from '@/components/common/DateRangeFilter'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { useAuth } from '@/features/auth/useAuth'
import { useDateRangeFilter } from '@/hooks/useDateRangeFilter'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { listDiscounts } from '@/services/billing'
import { getCustomer } from '@/services/customers'
import {
  applyDiscount,
  cancelOrder,
  getOrderWithItems,
  listHeldOrders,
  listOrderStatusHistory,
  listOrdersForAdmin,
  type AdminOrderFilters,
  type Order,
} from '@/services/orders'
import { listStaff } from '@/services/staff'
import { forceCloseOrder, listTables, resumeHeldOrder, type RestaurantTable } from '@/services/tables'

const STATUSES: Order['order_status'][] = [
  'OPEN',
  'IN_PROGRESS',
  'READY',
  'SERVED',
  'BILL_REQUESTED',
  'COMPLETED',
  'CANCELLED',
  'WRITTEN_OFF',
]
const TYPES: Order['order_type'][] = ['DINE_IN', 'TAKEAWAY', 'DELIVERY']
const TERMINAL_STATUSES: Order['order_status'][] = ['COMPLETED', 'CANCELLED', 'WRITTEN_OFF']
const DISCOUNT_LOCKED_STATUSES: Order['order_status'][] = ['BILL_REQUESTED', 'COMPLETED', 'CANCELLED', 'WRITTEN_OFF']
// Radix's Select.Item forbids an empty-string value (it's reserved for "no selection"),
// so "no discount" needs its own sentinel instead of "".
const NO_DISCOUNT = 'none'

function ForceCloseOrderDialog({ orderId, onDone }: { orderId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (!reason.trim()) {
      toast.error('A reason is required to force-close an order')
      return
    }
    setSubmitting(true)
    try {
      await forceCloseOrder(orderId, reason.trim())
      toast.success('Order force-closed')
      setOpen(false)
      onDone()
    } catch (error) {
      logClientError('OrdersPage.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not force-close order'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Force close
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Force close order</DialogTitle>
        </DialogHeader>
        <p className="text-muted-foreground text-sm">
          Frees the table even though the bill isn't fully paid. Any invoice stays unpaid/partially paid for
          follow-up — this does not record a payment.
        </p>
        <div className="flex flex-col gap-1.5">
          <Label>Reason (required)</Label>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this being force-closed?" />
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Closing…' : 'Confirm force close'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ResumeHeldOrderDialog({
  orderId,
  availableTables,
  onDone,
}: {
  orderId: string
  availableTables: RestaurantTable[]
  onDone: () => void
}) {
  const [open, setOpen] = useState(false)
  const [tableId, setTableId] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (!tableId) {
      toast.error('Pick a table to seat this order at')
      return
    }
    setSubmitting(true)
    try {
      await resumeHeldOrder(orderId, tableId, null)
      toast.success('Order resumed')
      setOpen(false)
      onDone()
    } catch (error) {
      logClientError('OrdersPage.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not resume order'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button size="sm" onClick={() => setOpen(true)}>
        Resume
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Resume held order</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label>Seat at table</Label>
          <Select value={tableId} onValueChange={setTableId}>
            <SelectTrigger>
              <SelectValue placeholder="Select a table" />
            </SelectTrigger>
            <SelectContent>
              {availableTables.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.table_number}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Resuming…' : 'Resume order'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function CancelOrderDialog({ orderId, onCancelled }: { orderId: string; onCancelled: () => void }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (!reason.trim()) {
      toast.error('A cancellation reason is required')
      return
    }
    setSubmitting(true)
    try {
      await cancelOrder(orderId, reason.trim())
      toast.success('Order cancelled')
      setOpen(false)
      onCancelled()
    } catch (error) {
      logClientError('OrdersPage.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not cancel order'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
        Cancel order
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel order</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label>Reason</Label>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this order being cancelled?" />
        </div>
        <DialogFooter>
          <Button variant="destructive" onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Cancelling…' : 'Confirm cancellation'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function OrderDetailDialog({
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
      logClientError('OrdersPage.handleApplyDiscount', error)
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

export function AdminOrdersPage() {
  const restaurantId = useRestaurantId()
  const { profile } = useAuth()
  const canManage = profile?.role === 'ADMIN'
  const queryClient = useQueryClient()
  const dateFilter = useDateRangeFilter('today')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<Order['order_status'] | 'ALL'>('ALL')
  const [orderType, setOrderType] = useState<Order['order_type'] | 'ALL'>('ALL')
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)

  const filters: AdminOrderFilters = {
    from: dateFilter.range.from,
    to: dateFilter.range.to,
    ...(status !== 'ALL' ? { status } : {}),
    ...(orderType !== 'ALL' ? { orderType } : {}),
    ...(search.trim() ? { search: search.trim() } : {}),
  }

  const ordersQuery = useQuery({
    queryKey: ['adminOrders', restaurantId, filters],
    queryFn: () => listOrdersForAdmin(restaurantId, filters),
  })
  const tablesQuery = useQuery({ queryKey: ['tables', restaurantId], queryFn: () => listTables(restaurantId) })
  const staffQuery = useQuery({ queryKey: ['staff', restaurantId], queryFn: () => listStaff(restaurantId) })
  const heldOrdersQuery = useQuery({
    queryKey: ['heldOrders', restaurantId],
    queryFn: () => listHeldOrders(restaurantId),
    refetchInterval: 30_000,
  })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['adminOrders', restaurantId] })
    void queryClient.invalidateQueries({ queryKey: ['orderDetail'] })
    void queryClient.invalidateQueries({ queryKey: ['heldOrders', restaurantId] })
    void queryClient.invalidateQueries({ queryKey: ['tables', restaurantId] })
  }

  const tableNumberById = new Map((tablesQuery.data ?? []).map((t) => [t.id, t.table_number]))
  const waiterNameById = new Map((staffQuery.data ?? []).map((s) => [s.id, s.full_name]))
  const orders = ordersQuery.data ?? []
  const heldOrders = heldOrdersQuery.data ?? []
  const availableTables = (tablesQuery.data ?? []).filter((t) => t.status === 'AVAILABLE')

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Orders" />

      <div className="flex flex-wrap items-center gap-2">
        <Input placeholder="Search order number…" value={search} onChange={(e) => setSearch(e.target.value)} className="w-48" />
        <Select value={status} onValueChange={(v) => setStatus(v as Order['order_status'] | 'ALL')}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All statuses</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {s.replace(/_/g, ' ')}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={orderType} onValueChange={(v) => setOrderType(v as Order['order_type'] | 'ALL')}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL">All types</SelectItem>
            {TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                {t.replace(/_/g, ' ')}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DateRangeFilter value={dateFilter} />
      </div>

      {heldOrders.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="font-medium">Held orders</h2>
          <Card>
            <CardContent className="divide-y p-0">
              {heldOrders.map((order) => {
                const overdue = order.held_until ? new Date(order.held_until) < new Date() : false
                return (
                  <div key={order.id} className="flex items-center justify-between gap-4 px-4 py-3">
                    <div className="flex flex-col">
                      <span className="font-medium">{order.order_number}</span>
                      <span className={`text-xs ${overdue ? 'text-destructive' : 'text-muted-foreground'}`}>
                        {overdue ? 'Overdue — ' : 'Held until '}
                        {order.held_until ? format(new Date(order.held_until), 'MMM d, h:mm a') : ''}
                        {order.held_note ? ` · ${order.held_note}` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{formatNPR(order.total_amount)}</span>
                      <ResumeHeldOrderDialog orderId={order.id} availableTables={availableTables} onDone={refresh} />
                      {canManage && <ForceCloseOrderDialog orderId={order.id} onDone={refresh} />}
                    </div>
                  </div>
                )
              })}
            </CardContent>
          </Card>
        </div>
      )}

      {ordersQuery.isLoading ? (
        <Skeleton className="h-64" />
      ) : orders.length === 0 ? (
        <EmptyState title="No orders match these filters" />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {orders.map((order) => (
              <div
                key={order.id}
                className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3 hover:bg-muted/50"
                onClick={() => setSelectedOrder(order)}
              >
                <div className="flex flex-col">
                  <span className="font-medium">
                    {order.order_number}
                    {order.table_id && <span className="text-muted-foreground ml-2 text-xs">{tableNumberById.get(order.table_id)}</span>}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {order.waiter_id ? waiterNameById.get(order.waiter_id) ?? 'Unknown service staff' : '—'} ·{' '}
                    {format(new Date(order.created_at), 'MMM d, h:mm a')}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium">{formatNPR(order.total_amount)}</span>
                  <StatusBadge status={order.order_status} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {selectedOrder && (
        <OrderDetailDialog
          order={selectedOrder}
          tableNumber={selectedOrder.table_id ? tableNumberById.get(selectedOrder.table_id) ?? null : null}
          waiterName={selectedOrder.waiter_id ? waiterNameById.get(selectedOrder.waiter_id) ?? null : null}
          canManage={canManage}
          open={!!selectedOrder}
          onOpenChange={(open) => !open && setSelectedOrder(null)}
          onChanged={refresh}
        />
      )}
    </div>
  )
}
