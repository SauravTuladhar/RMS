import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Lock, Plus, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { HourlyChargeControl } from '@/components/common/HourlyChargeControl'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { useAuth } from '@/features/auth/useAuth'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { CartDrawer } from '@/features/service/CartDrawer'
import { MenuBrowser } from '@/features/service/MenuBrowser'
import { useOrderCart } from '@/features/service/useOrderCart'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { supabase } from '@/integrations/supabase/client'
import { listDiscounts } from '@/services/billing'
import { getCustomerByPhone, linkOrderCustomer } from '@/services/customers'
import {
  approveCustomerOrderRequest,
  listPendingCustomerRequests,
  rejectCustomerOrderRequest,
  type CustomerOrderRequest,
} from '@/services/customerRequests'
import {
  addOrderBatch,
  applyDiscount,
  createOrder,
  listActiveOrdersForTables,
  listOrderForTable,
  removeTableHourlyCharge,
  requestBill,
  updateOrderItemStatus,
  type Order,
} from '@/services/orders'
import { getSettings } from '@/services/settings'
import { closeTable, holdOrder, listTables, mergeTables, type RestaurantTable } from '@/services/tables'

// Radix's Select.Item forbids an empty-string value (it's reserved for "no selection"),
// so "no discount" needs its own sentinel instead of "".
const NO_DISCOUNT = 'none'

function NewOrderDialog({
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
          logClientError('ServiceTablesPage.linkOrderCustomer', error)
          toast.error('Order sent, but could not link the customer record')
        })
      }
      cart.clear()
      setCartOpen(false)
      onOpenChange(false)
      onCreated()
    } catch (error) {
      logClientError('ServiceTablesPage.handleSubmit', error)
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

function AddBatchDialog({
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
      logClientError('ServiceTablesPage.handleSubmit', error)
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

function HoldOrderDialog({ orderId, onDone }: { orderId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [minutes, setMinutes] = useState('60')
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    const parsed = Number(minutes)
    if (!parsed || parsed <= 0) {
      toast.error('Enter a positive number of minutes')
      return
    }
    setSubmitting(true)
    try {
      await holdOrder(orderId, parsed, note.trim() || null)
      toast.success('Table held — it is now available for other guests')
      setOpen(false)
      onDone()
    } catch (error) {
      logClientError('ServiceTablesPage.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not hold order'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="outline" className="flex-1" onClick={() => setOpen(true)}>
        Hold table
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hold this order</DialogTitle>
        </DialogHeader>
        <p className="text-muted-foreground text-sm">
          The table is freed immediately for other guests. The bill stays open until the customer returns and the
          order is resumed from Orders → Held.
        </p>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="hold_minutes">Expected return (minutes)</Label>
          <Input id="hold_minutes" type="number" min={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="hold_note">Note (optional)</Label>
          <Input id="hold_note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Stepped out, back soon" />
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Holding…' : 'Hold table'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function MergeIntoTableDialog({
  orderId,
  candidates,
  onDone,
}: {
  orderId: string
  candidates: { table: RestaurantTable; orderId: string }[]
  onDone: () => void
}) {
  const [open, setOpen] = useState(false)
  const [targetOrderId, setTargetOrderId] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (!targetOrderId) {
      toast.error('Pick a table to merge into')
      return
    }
    setSubmitting(true)
    try {
      await mergeTables(targetOrderId, orderId)
      toast.success('Tables merged')
      setOpen(false)
      onDone()
    } catch (error) {
      logClientError('ServiceTablesPage.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not merge tables'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="outline" className="flex-1" onClick={() => setOpen(true)}>
        Merge into…
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Merge into another table</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label>Destination table</Label>
          <Select value={targetOrderId} onValueChange={setTargetOrderId}>
            <SelectTrigger>
              <SelectValue placeholder="Select a table" />
            </SelectTrigger>
            <SelectContent>
              {candidates.map((c) => (
                <SelectItem key={c.orderId} value={c.orderId}>
                  {c.table.table_number}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Merging…' : 'Merge'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

type MenuLookup = Map<string, string>

function RequestItemsPreview({ items, lookup }: { items: CustomerOrderRequest['items']; lookup: MenuLookup }) {
  return (
    <div className="flex flex-col gap-1.5">
      {items.map((item, i) => (
        <div key={i} className="text-sm">
          <span className="font-medium">
            {item.quantity}× {lookup.get(item.menu_item_id) ?? 'Unknown item'}
            {item.variant_id ? ` (${lookup.get(item.variant_id) ?? 'variant'})` : ''}
          </span>
          {item.special_instructions && (
            <span className="text-muted-foreground italic"> — {item.special_instructions}</span>
          )}
          {item.addon_ids.length > 0 && (
            <span className="text-muted-foreground"> · {item.addon_ids.length} add-on(s)</span>
          )}
        </div>
      ))}
    </div>
  )
}

function ReviewCustomerRequestDialog({
  table,
  requests,
  open,
  onOpenChange,
  onDone,
}: {
  table: RestaurantTable
  requests: CustomerOrderRequest[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone: () => void
}) {
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [submittingId, setSubmittingId] = useState<string | null>(null)

  const menuItemIds = [...new Set(requests.flatMap((r) => r.items.map((i) => i.menu_item_id)))]
  const variantIds = [...new Set(requests.flatMap((r) => r.items.flatMap((i) => (i.variant_id ? [i.variant_id] : []))))]

  const lookupQuery = useQuery({
    queryKey: ['customerRequestMenuLookup', menuItemIds, variantIds],
    queryFn: async (): Promise<MenuLookup> => {
      const [{ data: items, error: itemsError }, { data: variants, error: variantsError }] = await Promise.all([
        menuItemIds.length > 0
          ? supabase.from('menu_items').select('id, name').in('id', menuItemIds)
          : Promise.resolve({ data: [], error: null }),
        variantIds.length > 0
          ? supabase.from('menu_item_variants').select('id, name').in('id', variantIds)
          : Promise.resolve({ data: [], error: null }),
      ])
      if (itemsError) throw itemsError
      if (variantsError) throw variantsError
      const lookup: MenuLookup = new Map()
      for (const item of items ?? []) lookup.set(item.id, item.name)
      for (const variant of variants ?? []) lookup.set(variant.id, variant.name)
      return lookup
    },
    enabled: open,
  })

  async function handleApprove(requestId: string) {
    setSubmittingId(requestId)
    try {
      await approveCustomerOrderRequest(requestId)
      toast.success('Order approved and sent to the kitchen')
      onDone()
    } catch (error) {
      logClientError('ServiceTablesPage.handleApprove', error)
      toast.error(getErrorMessage(error, 'Could not approve order'))
    } finally {
      setSubmittingId(null)
    }
  }

  async function handleReject(requestId: string) {
    if (!reason.trim()) {
      toast.error('Enter a reason for the customer')
      return
    }
    setSubmittingId(requestId)
    try {
      await rejectCustomerOrderRequest(requestId, reason.trim())
      toast.success('Request rejected')
      setRejectingId(null)
      setReason('')
      onDone()
    } catch (error) {
      logClientError('ServiceTablesPage.handleReject', error)
      toast.error(getErrorMessage(error, 'Could not reject request'))
    } finally {
      setSubmittingId(null)
    }
  }

  const lookup = lookupQuery.data ?? new Map()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Self-order requests — {table.table_number}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {requests.map((request) => (
            <div key={request.id} className="flex flex-col gap-2 rounded-lg border p-3">
              <div className="text-muted-foreground text-sm">
                {request.customer_name ?? 'Guest'} · {request.customer_count ?? '—'} guests
              </div>
              <RequestItemsPreview items={request.items} lookup={lookup} />
              {rejectingId === request.id ? (
                <div className="flex flex-col gap-2">
                  <Input
                    placeholder="Reason for the customer"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => {
                        setRejectingId(null)
                        setReason('')
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="destructive"
                      className="flex-1"
                      disabled={submittingId === request.id}
                      onClick={() => void handleReject(request.id)}
                    >
                      Confirm reject
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    className="flex-1"
                    disabled={submittingId === request.id}
                    onClick={() => setRejectingId(request.id)}
                  >
                    Reject
                  </Button>
                  <Button
                    className="flex-1"
                    disabled={submittingId === request.id}
                    onClick={() => void handleApprove(request.id)}
                  >
                    Approve
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}

function TableOrderDialog({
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
    if (orderQuery.data) setDiscountChoice(orderQuery.data.discount_id)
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
      logClientError('ServiceTablesPage.handleApplyDiscount', error)
      toast.error(getErrorMessage(error, 'Could not apply discount'))
    }
  }

  async function handleMarkServed(itemId: string) {
    try {
      await updateOrderItemStatus(itemId, 'SERVED')
      refresh()
    } catch (error) {
      logClientError('ServiceTablesPage.handleMarkServed', error)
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
      logClientError('ServiceTablesPage.handleRequestBill', error)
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
      logClientError('ServiceTablesPage.handleRemoveHourlyCharge', error)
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
      logClientError('ServiceTablesPage.handleClearTable', error)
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

export function ServiceTablesPage() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const [selectedTable, setSelectedTable] = useState<RestaurantTable | null>(null)
  const [reviewTable, setReviewTable] = useState<RestaurantTable | null>(null)

  const tablesQuery = useQuery({
    queryKey: ['tables', restaurantId],
    queryFn: () => listTables(restaurantId),
    refetchInterval: 15000,
  })
  const occupiedTableIds = (tablesQuery.data ?? [])
    .filter((t) => t.status === 'OCCUPIED' || t.status === 'BILL_REQUESTED')
    .map((t) => t.id)
  const activeOrdersQuery = useQuery({
    queryKey: ['activeOrdersForTables', occupiedTableIds],
    queryFn: () => listActiveOrdersForTables(occupiedTableIds),
    enabled: occupiedTableIds.length > 0,
  })
  const orderByTableId = new Map((activeOrdersQuery.data ?? []).map((o): [string, Order] => [o.table_id!, o]))

  const pendingRequestsQuery = useQuery({
    queryKey: ['pendingCustomerRequests', restaurantId],
    queryFn: () => listPendingCustomerRequests(restaurantId),
    refetchInterval: 10000,
  })
  const pendingRequestsByTableId = new Map<string, CustomerOrderRequest[]>()
  for (const request of pendingRequestsQuery.data ?? []) {
    const list = pendingRequestsByTableId.get(request.table_id) ?? []
    list.push(request)
    pendingRequestsByTableId.set(request.table_id, list)
  }

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['tables', restaurantId] })
    void queryClient.invalidateQueries({ queryKey: ['activeOrdersForTables'] })
    void queryClient.invalidateQueries({ queryKey: ['pendingCustomerRequests', restaurantId] })
  }

  function canClear(table: RestaurantTable) {
    if (table.status === 'AVAILABLE' || table.status === 'RESERVED') return false
    const activeOrder = orderByTableId.get(table.id)
    return !activeOrder || activeOrder.order_status === 'BILL_REQUESTED'
  }

  async function handleClearTable(table: RestaurantTable) {
    try {
      await closeTable(table.id)
      toast.success(`${table.table_number} cleared`)
      refresh()
    } catch (error) {
      logClientError('ServiceTablesPage.handleClearTable', error)
      toast.error(getErrorMessage(error, 'Could not clear table'))
    }
  }

  if (tablesQuery.isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
    )
  }

  if (tablesQuery.isError) {
    return <EmptyState title="Couldn't load tables" description={(tablesQuery.error as Error).message} />
  }

  const tables = tablesQuery.data ?? []

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Tables" />

      {tables.length === 0 ? (
        <EmptyState title="No tables yet" description="Ask an admin to set up tables." />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {tables.map((table) => {
            const pendingRequests = pendingRequestsByTableId.get(table.id) ?? []
            return (
              <Card key={table.id} className="cursor-pointer transition-colors hover:border-primary" onClick={() => setSelectedTable(table)}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>{table.table_number}</CardTitle>
                    <StatusBadge status={table.status} />
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-2 text-sm">
                  <p className="text-muted-foreground flex items-center gap-1.5">
                    <Users className="size-3.5" /> Seats {table.capacity}
                    {table.current_customer_count ? ` · ${table.current_customer_count} seated` : ''}
                  </p>
                  {pendingRequests.length > 0 && (
                    <Button
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation()
                        setReviewTable(table)
                      }}
                    >
                      Review order ({pendingRequests.length})
                    </Button>
                  )}
                  {canClear(table) && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation()
                        void handleClearTable(table)
                      }}
                    >
                      Clear
                    </Button>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {selectedTable && (selectedTable.status === 'AVAILABLE' || selectedTable.status === 'RESERVED') && (
        <NewOrderDialog
          table={selectedTable}
          open={!!selectedTable}
          onOpenChange={(open) => !open && setSelectedTable(null)}
          onCreated={refresh}
        />
      )}
      {selectedTable && selectedTable.status !== 'AVAILABLE' && selectedTable.status !== 'RESERVED' && (
        <TableOrderDialog
          table={selectedTable}
          allTables={tables}
          open={!!selectedTable}
          onOpenChange={(open) => !open && setSelectedTable(null)}
          onChanged={refresh}
        />
      )}
      {reviewTable && (pendingRequestsByTableId.get(reviewTable.id)?.length ?? 0) > 0 && (
        <ReviewCustomerRequestDialog
          table={reviewTable}
          requests={pendingRequestsByTableId.get(reviewTable.id) ?? []}
          open={!!reviewTable}
          onOpenChange={(open) => !open && setReviewTable(null)}
          onDone={refresh}
        />
      )}
    </div>
  )
}
