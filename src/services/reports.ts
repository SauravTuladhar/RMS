import { supabase } from '@/integrations/supabase/client'
import type { DateRange } from '@/lib/dateRanges'

export async function getSalesReport(restaurantId: string, range: DateRange) {
  const { data, error } = await supabase
    .from('orders')
    .select('created_at,subtotal,discount_amount,service_charge,tax_amount,total_amount')
    .eq('restaurant_id', restaurantId)
    .eq('order_status', 'COMPLETED')
    .gte('created_at', range.from.toISOString())
    .lte('created_at', range.to.toISOString())
  if (error) throw error

  const totals = data.reduce(
    (acc, o) => ({
      grossSales: acc.grossSales + o.subtotal,
      discounts: acc.discounts + o.discount_amount,
      serviceCharges: acc.serviceCharges + o.service_charge,
      taxCollected: acc.taxCollected + o.tax_amount,
      netSales: acc.netSales + o.total_amount,
    }),
    { grossSales: 0, discounts: 0, serviceCharges: 0, taxCollected: 0, netSales: 0 },
  )

  const byDay = new Map<string, number>()
  for (const o of data) {
    const day = o.created_at.slice(0, 10)
    byDay.set(day, (byDay.get(day) ?? 0) + o.total_amount)
  }
  const dailyBreakdown = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, total]) => ({ date, total }))

  return { ...totals, orderCount: data.length, dailyBreakdown }
}

export async function getOrdersReport(restaurantId: string, range: DateRange) {
  const { data: orders, error } = await supabase
    .from('orders')
    .select('id,order_status,total_amount,created_at')
    .eq('restaurant_id', restaurantId)
    .gte('created_at', range.from.toISOString())
    .lte('created_at', range.to.toISOString())
  if (error) throw error

  const completed = orders.filter((o) => o.order_status === 'COMPLETED')
  const cancelled = orders.filter((o) => o.order_status === 'CANCELLED')
  const avgOrderValue = completed.length > 0 ? completed.reduce((s, o) => s + o.total_amount, 0) / completed.length : 0

  let avgPrepMinutes: number | null = null
  if (orders.length > 0) {
    const { data: items, error: itemsError } = await supabase
      .from('order_items')
      .select('id,created_at')
      .in(
        'order_id',
        orders.map((o) => o.id),
      )
    if (itemsError) throw itemsError
    if (items.length > 0) {
      const { data: history, error: historyError } = await supabase
        .from('order_item_status_history')
        .select('order_item_id,changed_at,new_status')
        .eq('new_status', 'READY')
        .in(
          'order_item_id',
          items.map((i) => i.id),
        )
      if (historyError) throw historyError
      const itemById = new Map(items.map((i) => [i.id, i]))
      const durations = history
        .map((h) => {
          const item = itemById.get(h.order_item_id)
          if (!item) return null
          return (new Date(h.changed_at).getTime() - new Date(item.created_at).getTime()) / 60000
        })
        .filter((v): v is number => v !== null)
      if (durations.length > 0) avgPrepMinutes = durations.reduce((s, v) => s + v, 0) / durations.length
    }
  }

  return {
    totalOrders: orders.length,
    completedOrders: completed.length,
    cancelledOrders: cancelled.length,
    avgOrderValue,
    avgPrepMinutes,
  }
}

export async function getProductReport(restaurantId: string, range: DateRange) {
  const { data: orders, error: ordersError } = await supabase
    .from('orders')
    .select('id')
    .eq('restaurant_id', restaurantId)
    .eq('order_status', 'COMPLETED')
    .gte('created_at', range.from.toISOString())
    .lte('created_at', range.to.toISOString())
  if (ordersError) throw ordersError
  if (orders.length === 0) return { items: [] as { name: string; quantity: number; revenue: number }[] }

  const { data: items, error: itemsError } = await supabase
    .from('order_items')
    .select('item_name,quantity,unit_price,addons')
    .in(
      'order_id',
      orders.map((o) => o.id),
    )
    .neq('status', 'CANCELLED')
  if (itemsError) throw itemsError

  const byName = new Map<string, { name: string; quantity: number; revenue: number }>()
  for (const item of items) {
    const addonsTotal = item.addons.reduce((s, a) => s + a.price, 0)
    const lineTotal = (item.unit_price + addonsTotal) * item.quantity
    const existing = byName.get(item.item_name) ?? { name: item.item_name, quantity: 0, revenue: 0 }
    existing.quantity += item.quantity
    existing.revenue += lineTotal
    byName.set(item.item_name, existing)
  }

  return { items: [...byName.values()].sort((a, b) => b.revenue - a.revenue) }
}

export async function getStaffReport(restaurantId: string, range: DateRange) {
  const { data: orders, error } = await supabase
    .from('orders')
    .select('waiter_id,total_amount')
    .eq('restaurant_id', restaurantId)
    .eq('order_status', 'COMPLETED')
    .gte('created_at', range.from.toISOString())
    .lte('created_at', range.to.toISOString())
  if (error) throw error

  const waiterIds = [...new Set(orders.map((o) => o.waiter_id).filter((id): id is string => id !== null))]
  const { data: profiles, error: profilesError } =
    waiterIds.length > 0
      ? await supabase.from('profiles').select('id,full_name').in('id', waiterIds)
      : { data: [] as { id: string; full_name: string }[], error: null }
  if (profilesError) throw profilesError
  const nameById = new Map(profiles.map((p) => [p.id, p.full_name]))

  const byWaiter = new Map<string, { waiterId: string; name: string; orders: number; sales: number }>()
  for (const o of orders) {
    if (!o.waiter_id) continue
    const existing = byWaiter.get(o.waiter_id) ?? {
      waiterId: o.waiter_id,
      name: nameById.get(o.waiter_id) ?? 'Unknown',
      orders: 0,
      sales: 0,
    }
    existing.orders += 1
    existing.sales += o.total_amount
    byWaiter.set(o.waiter_id, existing)
  }

  return { waiters: [...byWaiter.values()].sort((a, b) => b.sales - a.sales) }
}

export async function getPaymentReport(restaurantId: string, range: DateRange) {
  const { data, error } = await supabase
    .from('payments')
    .select('method,amount')
    .eq('restaurant_id', restaurantId)
    .gte('paid_at', range.from.toISOString())
    .lte('paid_at', range.to.toISOString())
  if (error) throw error

  const byMethod = new Map<string, number>()
  for (const p of data) byMethod.set(p.method, (byMethod.get(p.method) ?? 0) + p.amount)

  return { byMethod: [...byMethod.entries()].map(([method, total]) => ({ method, total })) }
}

export async function getHotelReport(restaurantId: string, range: DateRange) {
  const { data: bookings, error } = await supabase
    .from('room_bookings')
    .select('room_id,nights,total_amount,check_in')
    .eq('restaurant_id', restaurantId)
    .neq('status', 'CANCELLED')
    .gte('check_in', range.from.toISOString().slice(0, 10))
    .lte('check_in', range.to.toISOString().slice(0, 10))
  if (error) throw error

  const totalBookings = bookings.length
  const totalRevenue = bookings.reduce((s, b) => s + b.total_amount, 0)
  const totalNights = bookings.reduce((s, b) => s + (b.nights ?? 0), 0)
  const avgBookingValue = totalBookings > 0 ? totalRevenue / totalBookings : 0

  const roomIds = [...new Set(bookings.map((b) => b.room_id))]
  const { data: rooms, error: roomsError } =
    roomIds.length > 0
      ? await supabase.from('rooms').select('id,name').eq('restaurant_id', restaurantId).in('id', roomIds)
      : { data: [] as { id: string; name: string }[], error: null }
  if (roomsError) throw roomsError
  const nameById = new Map(rooms.map((r) => [r.id, r.name]))

  const byRoomMap = new Map<string, { roomId: string; name: string; bookings: number; revenue: number }>()
  for (const b of bookings) {
    const existing = byRoomMap.get(b.room_id) ?? {
      roomId: b.room_id,
      name: nameById.get(b.room_id) ?? 'Unknown',
      bookings: 0,
      revenue: 0,
    }
    existing.bookings += 1
    existing.revenue += b.total_amount
    byRoomMap.set(b.room_id, existing)
  }
  const byRoom = [...byRoomMap.values()].sort((a, b) => b.revenue - a.revenue)

  const { data: payments, error: paymentsError } = await supabase
    .from('room_booking_payments')
    .select('method,amount')
    .eq('restaurant_id', restaurantId)
    .gte('paid_at', range.from.toISOString())
    .lte('paid_at', range.to.toISOString())
  if (paymentsError) throw paymentsError

  const byPaymentMethodMap = new Map<string, number>()
  for (const p of payments) byPaymentMethodMap.set(p.method, (byPaymentMethodMap.get(p.method) ?? 0) + p.amount)
  const byPaymentMethod = [...byPaymentMethodMap.entries()].map(([method, total]) => ({ method, total }))

  const byDay = new Map<string, number>()
  for (const b of bookings) {
    const day = b.check_in.slice(0, 10)
    byDay.set(day, (byDay.get(day) ?? 0) + b.total_amount)
  }
  const dailyBreakdown = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, total]) => ({ date, total }))

  return { totalBookings, totalRevenue, totalNights, avgBookingValue, byRoom, byPaymentMethod, dailyBreakdown }
}

export async function getCustomerReport(restaurantId: string, range: DateRange) {
  const { data: customers, error } = await supabase
    .from('customers')
    .select('id,name,phone,visit_count,total_spent,first_seen_at,last_visit_at')
    .eq('restaurant_id', restaurantId)
  if (error) throw error

  const totalCustomers = customers.length
  const repeatCustomers = customers.filter((c) => c.visit_count > 1).length
  const repeatRate = totalCustomers > 0 ? repeatCustomers / totalCustomers : 0
  const newCustomersInRange = customers.filter(
    (c) => c.first_seen_at >= range.from.toISOString() && c.first_seen_at <= range.to.toISOString(),
  ).length

  const topCustomers = [...customers].sort((a, b) => b.total_spent - a.total_spent).slice(0, 10)

  return { totalCustomers, repeatCustomers, repeatRate, newCustomersInRange, topCustomers }
}
