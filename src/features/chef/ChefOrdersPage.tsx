import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Volume2, VolumeX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { StatusBadge } from '@/components/common/StatusBadge'
import { useRealtimeTable } from '@/hooks/useRealtimeTable'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { cn } from '@/lib/utils'
import { listKitchenOrders, updateOrderItemStatus, type Order, type OrderItem } from '@/services/orders'
import { listStaff } from '@/services/staff'
import { listTables } from '@/services/tables'

const FILTERS: { label: string; value: OrderItem['status'] | 'ALL' }[] = [
  { label: 'All', value: 'ALL' },
  { label: 'New', value: 'NEW' },
  { label: 'Accepted', value: 'ACCEPTED' },
  { label: 'Preparing', value: 'PREPARING' },
  { label: 'Ready', value: 'READY' },
]

const NEXT_STATUS: Record<string, OrderItem['status']> = {
  NEW: 'ACCEPTED',
  ACCEPTED: 'PREPARING',
  PREPARING: 'READY',
}

const NEXT_LABEL: Record<string, string> = {
  NEW: 'Accept',
  ACCEPTED: 'Start preparing',
  PREPARING: 'Mark ready',
}

function playBeep() {
  try {
    const AudioCtx = window.AudioContext
    const ctx = new AudioCtx()
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = 880
    gain.gain.value = 0.15
    oscillator.connect(gain)
    gain.connect(ctx.destination)
    oscillator.start()
    oscillator.stop(ctx.currentTime + 0.25)
    oscillator.onended = () => void ctx.close()
  } catch {
    // Audio not available (e.g. no user gesture yet) -- silently skip.
  }
}

function elapsedMinutes(createdAt: string, now: number) {
  return Math.max(0, Math.floor((now - new Date(createdAt).getTime()) / 60000))
}

function OrderCard({
  order,
  tableNumber,
  waiterName,
  now,
  onUpdateItem,
}: {
  order: Order & { items: OrderItem[] }
  tableNumber: string | null
  waiterName: string | null
  now: number
  onUpdateItem: (itemId: string, status: OrderItem['status']) => void
}) {
  const minutes = elapsedMinutes(order.created_at, now)
  const isLate = minutes >= 15

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">
            Order {order.order_number}
            {tableNumber && <span className="text-muted-foreground ml-2 text-sm font-normal">{tableNumber}</span>}
          </CardTitle>
          <span className={cn('text-sm font-medium', isLate ? 'text-destructive' : 'text-muted-foreground')}>{minutes}m</span>
        </div>
        <div className="text-muted-foreground flex items-center justify-between text-xs">
          <span>{waiterName ?? 'Unknown waiter'}</span>
          <span>{format(new Date(order.created_at), 'h:mm a')}</span>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">
        {order.items.map((item) => (
          <div key={item.id} className="flex items-center justify-between gap-2 border-b pb-2 text-sm last:border-b-0">
            <div className="flex flex-col">
              <span className="font-medium">
                {item.quantity}× {item.item_name}
                {item.variant_name ? ` (${item.variant_name})` : ''}
              </span>
              {item.addons.length > 0 && (
                <span className="text-muted-foreground">+ {item.addons.map((a) => a.name).join(', ')}</span>
              )}
              {item.special_instructions && <span className="text-muted-foreground italic">{item.special_instructions}</span>}
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={item.status} />
              {NEXT_STATUS[item.status] && (
                <Button size="sm" onClick={() => onUpdateItem(item.id, NEXT_STATUS[item.status])}>
                  {NEXT_LABEL[item.status]}
                </Button>
              )}
              {(item.status === 'NEW' || item.status === 'ACCEPTED' || item.status === 'PREPARING') && (
                <Button size="sm" variant="ghost" onClick={() => onUpdateItem(item.id, 'CANCELLED')}>
                  Cancel
                </Button>
              )}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

export function ChefOrdersPage() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState<OrderItem['status'] | 'ALL'>('ALL')
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem('chef-kds-muted') === '1'
    } catch {
      return false
    }
  })
  const [now, setNow] = useState(() => Date.now())
  const seenOrderIds = useRef<Set<string> | null>(null)

  const queryKey = ['kitchenOrders', restaurantId]
  const ordersQuery = useQuery({
    queryKey,
    queryFn: () => listKitchenOrders(restaurantId),
    refetchInterval: 10000,
  })
  const tablesQuery = useQuery({
    queryKey: ['tables', restaurantId],
    queryFn: () => listTables(restaurantId),
  })
  const staffQuery = useQuery({
    queryKey: ['staff', restaurantId],
    queryFn: () => listStaff(restaurantId),
  })

  const tableNumberById = new Map((tablesQuery.data ?? []).map((t) => [t.id, t.table_number]))
  const waiterNameById = new Map((staffQuery.data ?? []).map((s) => [s.id, s.full_name]))

  useRealtimeTable(['orders', 'order_items', 'order_batches'], restaurantId, [queryKey])

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 30000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!ordersQuery.data) return
    const currentIds = new Set(ordersQuery.data.map((o) => o.id))
    if (seenOrderIds.current) {
      const hasNew = [...currentIds].some((id) => !seenOrderIds.current!.has(id))
      if (hasNew && !muted) playBeep()
    }
    seenOrderIds.current = currentIds
  }, [ordersQuery.data, muted])

  function toggleMuted() {
    setMuted((prev) => {
      const next = !prev
      try {
        localStorage.setItem('chef-kds-muted', next ? '1' : '0')
      } catch {
        // per-viewer convenience only
      }
      return next
    })
  }

  async function handleUpdateItem(itemId: string, status: OrderItem['status']) {
    try {
      await updateOrderItemStatus(itemId, status)
      void queryClient.invalidateQueries({ queryKey })
    } catch (error) {
      logClientError('ChefOrdersPage.handleUpdateItem', error)
      toast.error(getErrorMessage(error, 'Could not update item'))
    }
  }

  if (ordersQuery.isLoading) {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-48" />
        ))}
      </div>
    )
  }

  if (ordersQuery.isError) {
    return <EmptyState title="Couldn't load kitchen orders" description={(ordersQuery.error as Error).message} />
  }

  const orders = ordersQuery.data ?? []
  const visibleOrders =
    filter === 'ALL' ? orders : orders.filter((o) => o.items.some((i) => i.status === filter))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Kitchen orders</h1>
        <Button
          variant="outline"
          size="icon"
          onClick={toggleMuted}
          title={muted ? 'Unmute alerts' : 'Mute alerts'}
          aria-label={muted ? 'Unmute alerts' : 'Mute alerts'}
        >
          {muted ? <VolumeX /> : <Volume2 />}
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Button key={f.value} size="sm" variant={filter === f.value ? 'secondary' : 'outline'} onClick={() => setFilter(f.value)}>
            {f.label}
          </Button>
        ))}
      </div>

      {visibleOrders.length === 0 ? (
        <EmptyState title="No orders" description="New orders will appear here as waiters send them." />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visibleOrders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              tableNumber={order.table_id ? tableNumberById.get(order.table_id) ?? null : null}
              waiterName={order.waiter_id ? waiterNameById.get(order.waiter_id) ?? null : null}
              now={now}
              onUpdateItem={handleUpdateItem}
            />
          ))}
        </div>
      )}
    </div>
  )
}
