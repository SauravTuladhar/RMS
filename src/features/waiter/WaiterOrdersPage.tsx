import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { useAuth } from '@/features/auth/useAuth'
import { useMutedSound } from '@/hooks/useMutedSound'
import { useRealtimeTable } from '@/hooks/useRealtimeTable'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { playNotificationSound } from '@/lib/notificationSound'
import { listActiveOrdersForWaiter, listHeldOrders, requestBill, updateOrderItemStatus } from '@/services/orders'
import { listTables, resumeHeldOrder, type RestaurantTable } from '@/services/tables'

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
      logClientError('WaiterOrdersPage.handleSubmit', error)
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

export function WaiterOrdersPage() {
  const restaurantId = useRestaurantId()
  const { profile } = useAuth()
  const waiterId = profile!.id
  const queryClient = useQueryClient()

  const queryKey = ['waiterOrders', restaurantId, waiterId]
  const ordersQuery = useQuery({
    queryKey,
    queryFn: () => listActiveOrdersForWaiter(restaurantId, waiterId),
    refetchInterval: 15000,
  })
  const heldOrdersKey = ['heldOrders', restaurantId]
  const heldOrdersQuery = useQuery({
    queryKey: heldOrdersKey,
    queryFn: () => listHeldOrders(restaurantId),
    refetchInterval: 30000,
  })
  const tablesQuery = useQuery({ queryKey: ['tables', restaurantId], queryFn: () => listTables(restaurantId) })

  useRealtimeTable(['orders', 'order_items', 'order_batches'], restaurantId, [queryKey])

  const { muted, toggleMuted } = useMutedSound('waiter-orders-muted')
  const seenReadyItemIds = useRef<Set<string> | null>(null)

  useEffect(() => {
    if (!ordersQuery.data) return
    const readyIds = new Set(
      ordersQuery.data.flatMap((o) => o.items.filter((i) => i.status === 'READY').map((i) => i.id)),
    )
    if (seenReadyItemIds.current) {
      const hasNew = [...readyIds].some((id) => !seenReadyItemIds.current!.has(id))
      if (hasNew && !muted) playNotificationSound()
    }
    seenReadyItemIds.current = readyIds
  }, [ordersQuery.data, muted])

  function refresh() {
    void queryClient.invalidateQueries({ queryKey })
    void queryClient.invalidateQueries({ queryKey: heldOrdersKey })
    void queryClient.invalidateQueries({ queryKey: ['tables', restaurantId] })
  }

  async function handleMarkServed(itemId: string) {
    try {
      await updateOrderItemStatus(itemId, 'SERVED')
      refresh()
    } catch (error) {
      logClientError('WaiterOrdersPage.handleMarkServed', error)
      toast.error(getErrorMessage(error, 'Could not update item'))
    }
  }

  async function handleRequestBill(orderId: string) {
    try {
      await requestBill(orderId)
      toast.success('Bill requested')
      refresh()
    } catch (error) {
      logClientError('WaiterOrdersPage.handleRequestBill', error)
      toast.error(getErrorMessage(error, 'Could not request bill'))
    }
  }

  if (ordersQuery.isLoading) {
    return (
      <div className="flex flex-col gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-40" />
        ))}
      </div>
    )
  }

  if (ordersQuery.isError) {
    return <EmptyState title="Couldn't load orders" description={(ordersQuery.error as Error).message} />
  }

  const orders = ordersQuery.data ?? []
  const activeOrders = orders.filter((o) => !['COMPLETED', 'CANCELLED', 'WRITTEN_OFF'].includes(o.order_status))
  const heldOrders = heldOrdersQuery.data ?? []
  const availableTables = (tablesQuery.data ?? []).filter((t) => t.status === 'AVAILABLE')

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="My orders"
        actions={
          <Button
            variant="outline"
            size="icon"
            onClick={toggleMuted}
            title={muted ? 'Unmute alerts' : 'Mute alerts'}
            aria-label={muted ? 'Unmute alerts' : 'Mute alerts'}
          >
            {muted ? <VolumeX /> : <Volume2 />}
          </Button>
        }
      />

      {heldOrders.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="font-medium">Held</h2>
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
                    </div>
                  </div>
                )
              })}
            </CardContent>
          </Card>
        </div>
      )}

      {activeOrders.length === 0 ? (
        <EmptyState title="No active orders" description="Orders you create from Tables will show up here." />
      ) : (
        <div className="flex flex-col gap-3">
          {activeOrders.map((order) => (
            <Card key={order.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">
                    Order {order.order_number}
                    {order.table_id && <span className="text-muted-foreground ml-2 text-sm font-normal">· table</span>}
                  </CardTitle>
                  <StatusBadge status={order.order_status} />
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="text-muted-foreground flex items-center justify-between text-sm">
                  <span>{format(new Date(order.created_at), 'MMM d, h:mm a')} · {order.customer_name ?? 'Walk-in'}</span>
                  <span className="font-medium text-foreground">{formatNPR(order.total_amount)}</span>
                </div>
                <div className="flex flex-col gap-2">
                  {order.items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 border-b pb-2 text-sm last:border-b-0">
                      <span>
                        {item.quantity}× {item.item_name}
                        {item.variant_name ? ` (${item.variant_name})` : ''}
                      </span>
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
                {order.order_status !== 'BILL_REQUESTED' && (
                  <Button variant="outline" onClick={() => handleRequestBill(order.id)}>
                    Request bill
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
