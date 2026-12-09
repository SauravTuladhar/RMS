import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Users } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { StatusBadge } from '@/components/common/StatusBadge'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { CartDrawer } from '@/features/waiter/CartDrawer'
import { MenuBrowser } from '@/features/waiter/MenuBrowser'
import { useOrderCart } from '@/features/waiter/useOrderCart'
import { formatNPR } from '@/lib/currency'
import { listDiscounts } from '@/services/billing'
import {
  addOrderBatch,
  applyDiscount,
  createOrder,
  listActiveOrdersForTables,
  listOrderForTable,
  requestBill,
  updateOrderItemStatus,
} from '@/services/orders'
import { holdOrder, listTables, mergeTables, type RestaurantTable } from '@/services/tables'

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
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    setSubmitting(true)
    try {
      await createOrder({
        tableId: table.id,
        customerName: customerName.trim() || null,
        customerCount: Number(customerCount) || null,
        orderType: 'DINE_IN',
        items: cart.toOrderItemInputs(),
      })
      toast.success('Order sent to the kitchen')
      cart.clear()
      setCartOpen(false)
      onOpenChange(false)
      onCreated()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not create order')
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
      toast.error(error instanceof Error ? error.message : 'Could not add items')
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
      toast.error(error instanceof Error ? error.message : 'Could not hold order')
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
      toast.error(error instanceof Error ? error.message : 'Could not merge tables')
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
  const [addOpen, setAddOpen] = useState(false)
  const [discountChoice, setDiscountChoice] = useState<string | null>(null)

  const orderQuery = useQuery({
    queryKey: ['orderForTable', table.id],
    queryFn: () => listOrderForTable(table.id),
    enabled: open,
  })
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
      toast.error(error instanceof Error ? error.message : 'Could not apply discount')
    }
  }

  async function handleMarkServed(itemId: string) {
    try {
      await updateOrderItemStatus(itemId, 'SERVED')
      refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update item')
    }
  }

  async function handleRequestBill() {
    if (!orderQuery.data) return
    try {
      await requestBill(orderQuery.data.id)
      toast.success('Bill requested')
      refresh()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not request bill')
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
        {!orderQuery.isLoading && !order && <EmptyState title="No active order on this table" />}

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

            <div className="flex items-center gap-2">
              <Select value={discountChoice ?? ''} onValueChange={(v) => setDiscountChoice(v || null)}>
                <SelectTrigger className="flex-1">
                  <SelectValue placeholder="No discount" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">No discount</SelectItem>
                  {(discountsQuery.data ?? [])
                    .filter((d) => d.is_active)
                    .map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
              <Button variant="outline" size="sm" onClick={handleApplyDiscount}>
                Apply
              </Button>
            </div>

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

export function WaiterTablesPage() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const [selectedTable, setSelectedTable] = useState<RestaurantTable | null>(null)

  const tablesQuery = useQuery({
    queryKey: ['tables', restaurantId],
    queryFn: () => listTables(restaurantId),
    refetchInterval: 15000,
  })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['tables', restaurantId] })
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
      <h1 className="text-2xl font-semibold">Tables</h1>

      {tables.length === 0 ? (
        <EmptyState title="No tables yet" description="Ask an admin to set up tables." />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {tables.map((table) => (
            <Card key={table.id} className="cursor-pointer transition-colors hover:border-primary" onClick={() => setSelectedTable(table)}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>{table.table_number}</CardTitle>
                  <StatusBadge status={table.status} />
                </div>
              </CardHeader>
              <CardContent className="text-muted-foreground flex items-center gap-1.5 text-sm">
                <Users className="size-3.5" /> Seats {table.capacity}
                {table.current_customer_count ? ` · ${table.current_customer_count} seated` : ''}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {selectedTable && selectedTable.status === 'AVAILABLE' && (
        <NewOrderDialog
          table={selectedTable}
          open={!!selectedTable}
          onOpenChange={(open) => !open && setSelectedTable(null)}
          onCreated={refresh}
        />
      )}
      {selectedTable && selectedTable.status !== 'AVAILABLE' && (
        <TableOrderDialog
          table={selectedTable}
          allTables={tables}
          open={!!selectedTable}
          onOpenChange={(open) => !open && setSelectedTable(null)}
          onChanged={refresh}
        />
      )}
    </div>
  )
}
