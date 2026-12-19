import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { HourlyChargeControl } from '@/components/common/HourlyChargeControl'
import { StatusBadge } from '@/components/common/StatusBadge'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { generateInvoice, listBillableOrders, listDiscounts } from '@/services/billing'
import { applyDiscount, removeTableHourlyCharge } from '@/services/orders'
import { getSettings } from '@/services/settings'
import { listTables } from '@/services/tables'

// Radix's Select.Item forbids an empty-string value (it's reserved for "no selection"),
// so "no discount" needs its own sentinel instead of "".
const NO_DISCOUNT = 'none'

export function ToInvoiceTab() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const [discountChoice, setDiscountChoice] = useState<Record<string, string>>({})

  const ordersQuery = useQuery({
    queryKey: ['billableOrders', restaurantId],
    queryFn: () => listBillableOrders(restaurantId),
  })
  const discountsQuery = useQuery({
    queryKey: ['discounts', restaurantId],
    queryFn: () => listDiscounts(restaurantId),
  })
  const settingsQuery = useQuery({ queryKey: ['settings', restaurantId], queryFn: () => getSettings(restaurantId) })
  const tablesQuery = useQuery({ queryKey: ['tables', restaurantId], queryFn: () => listTables(restaurantId) })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['billableOrders', restaurantId] })
    void queryClient.invalidateQueries({ queryKey: ['invoices', restaurantId] })
  }

  async function handleRemoveHourlyCharge(orderId: string) {
    try {
      await removeTableHourlyCharge(orderId)
      toast.success('Hourly charge removed')
      refresh()
    } catch (error) {
      logClientError('ToInvoiceTab.handleRemoveHourlyCharge', error)
      toast.error(getErrorMessage(error, 'Could not remove hourly charge'))
    }
  }

  async function handleApplyDiscount(orderId: string) {
    const order = (ordersQuery.data ?? []).find((o) => o.id === orderId)
    const selected = discountChoice[orderId] ?? order?.discount_id ?? NO_DISCOUNT
    const discountId = selected === NO_DISCOUNT ? null : selected
    try {
      await applyDiscount(orderId, discountId)
      toast.success(discountId ? 'Discount applied' : 'Discount removed')
      refresh()
    } catch (error) {
      logClientError('ToInvoiceTab.handleApplyDiscount', error)
      toast.error(getErrorMessage(error, 'Could not apply discount'))
    }
  }

  async function handleGenerateInvoice(orderId: string) {
    try {
      await generateInvoice(orderId)
      toast.success('Invoice generated')
      refresh()
    } catch (error) {
      logClientError('ToInvoiceTab.handleGenerateInvoice', error)
      toast.error(getErrorMessage(error, 'Could not generate invoice'))
    }
  }

  if (ordersQuery.isLoading) return <Skeleton className="h-40" />
  if (ordersQuery.isError) return <EmptyState title="Couldn't load orders" description={(ordersQuery.error as Error).message} />

  const orders = ordersQuery.data ?? []
  const discounts = (discountsQuery.data ?? []).filter((d) => d.is_active)
  const tableById = new Map((tablesQuery.data ?? []).map((t) => [t.id, t]))
  const hourlyChargeEnabled = settingsQuery.data?.hourly_table_charge_enabled ?? false

  if (orders.length === 0) {
    return <EmptyState title="Nothing to invoice" description="Orders that are served or ready for billing will show up here." />
  }

  return (
    <div className="flex flex-col gap-3">
      {orders.map((order) => {
        const table = order.table_id ? tableById.get(order.table_id) : undefined
        return (
          <Card key={order.id}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Order {order.order_number}</CardTitle>
                <StatusBadge status={order.order_status} />
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-muted-foreground text-sm">
                  {order.customer_name ?? 'Walk-in'} · {formatNPR(order.total_amount)}
                </div>
                <div className="flex items-center gap-2">
                  <Select
                    value={discountChoice[order.id] ?? order.discount_id ?? NO_DISCOUNT}
                    onValueChange={(v) => setDiscountChoice((prev) => ({ ...prev, [order.id]: v }))}
                  >
                    <SelectTrigger className="w-40">
                      <SelectValue placeholder="No discount" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_DISCOUNT}>No discount</SelectItem>
                      {discounts.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="sm" onClick={() => handleApplyDiscount(order.id)}>
                    Apply
                  </Button>
                  <Button size="sm" onClick={() => handleGenerateInvoice(order.id)}>
                    Generate invoice
                  </Button>
                </div>
              </div>
              {hourlyChargeEnabled && table?.occupied_at && order.hourly_charge_amount != null && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                  <span>
                    Table charge: {order.hourly_occupied_hours} hrs × {formatNPR(order.hourly_rate ?? 0)}/hr ={' '}
                    {formatNPR(order.hourly_charge_amount)}
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => handleRemoveHourlyCharge(order.id)}>
                    Remove
                  </Button>
                </div>
              )}
              {hourlyChargeEnabled && table?.occupied_at && order.hourly_charge_amount == null && (
                <HourlyChargeControl orderId={order.id} occupiedAt={table.occupied_at} onDone={refresh} />
              )}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
