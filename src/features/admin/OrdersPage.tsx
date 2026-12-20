import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useState } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { DateRangeFilter } from '@/components/common/DateRangeFilter'
import { EmptyState } from '@/components/common/EmptyState'
import { ModuleDisabledNotice } from '@/components/common/ModuleDisabledNotice'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { ForceCloseOrderDialog } from '@/features/admin/ForceCloseOrderDialog'
import { OrderDetailDialog } from '@/features/admin/OrderDetailDialog'
import { ResumeHeldOrderDialog } from '@/features/admin/ResumeHeldOrderDialog'
import { useAuth } from '@/features/auth/useAuth'
import { useDateRangeFilter } from '@/hooks/useDateRangeFilter'
import { useModuleGuard } from '@/hooks/useModuleGuard'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import {
  listHeldOrders,
  listOrdersForAdmin,
  type AdminOrderFilters,
  type Order,
} from '@/services/orders'
import { listStaff } from '@/services/staff'
import { listTables } from '@/services/tables'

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

export function AdminOrdersPage() {
  const restaurantId = useRestaurantId()
  const restaurantModuleEnabled = useModuleGuard('restaurant')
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

  if (!restaurantModuleEnabled) return <ModuleDisabledNotice module="restaurant" />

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
