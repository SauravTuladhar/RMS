import { supabase } from '@/integrations/supabase/client'
import type { Database } from '@/integrations/supabase/types'

export type Order = Database['public']['Tables']['orders']['Row']
export type OrderItem = Database['public']['Tables']['order_items']['Row']
export type OrderStatusHistory = Database['public']['Tables']['order_status_history']['Row']
export type OrderItemStatusHistory = Database['public']['Tables']['order_item_status_history']['Row']

export interface OrderWithItems extends Order {
  items: OrderItem[]
}

export type OrderItemInput = {
  menu_item_id: string
  variant_id: string | null
  quantity: number
  addon_ids: string[]
  special_instructions: string | null
}

const ACTIVE_ORDER_STATUSES: Order['order_status'][] = [
  'OPEN',
  'IN_PROGRESS',
  'READY',
  'SERVED',
  'BILL_REQUESTED',
]

export async function createOrder(input: {
  tableId: string | null
  customerName: string | null
  customerCount: number | null
  orderType: Order['order_type']
  items: OrderItemInput[]
  notes?: string | null
}) {
  const { data, error } = await supabase.rpc('create_order_with_items', {
    p_table_id: input.tableId,
    p_customer_name: input.customerName,
    p_customer_count: input.customerCount,
    p_order_type: input.orderType,
    p_items: input.items,
    p_notes: input.notes ?? null,
    p_idempotency_key: crypto.randomUUID(),
  })
  if (error) throw error
  return data
}

export async function addOrderBatch(orderId: string, items: OrderItemInput[]) {
  const { data, error } = await supabase.rpc('add_order_batch', {
    p_order_id: orderId,
    p_items: items,
    p_idempotency_key: crypto.randomUUID(),
  })
  if (error) throw error
  return data
}

export async function updateOrderItemStatus(orderItemId: string, newStatus: OrderItem['status']) {
  const { error } = await supabase.rpc('update_order_item_status', {
    p_order_item_id: orderItemId,
    p_new_status: newStatus,
  })
  if (error) throw error
}

export async function requestBill(orderId: string) {
  const { error } = await supabase.rpc('request_bill', { p_order_id: orderId })
  if (error) throw error
}

export async function applyDiscount(orderId: string, discountId: string | null) {
  const { error } = await supabase.rpc('apply_order_discount', {
    p_order_id: orderId,
    p_discount_id: discountId,
  })
  if (error) throw error
}

export async function applyTableHourlyCharge(orderId: string, hourlyRate: number) {
  const { error } = await supabase.rpc('apply_table_hourly_charge', {
    p_order_id: orderId,
    p_hourly_rate: hourlyRate,
  })
  if (error) throw error
}

export async function removeTableHourlyCharge(orderId: string) {
  const { error } = await supabase.rpc('remove_table_hourly_charge', { p_order_id: orderId })
  if (error) throw error
}

export async function cancelOrder(orderId: string, reason: string) {
  const { error } = await supabase
    .from('orders')
    .update({ order_status: 'CANCELLED', cancellation_reason: reason, closed_at: new Date().toISOString() })
    .eq('id', orderId)
  if (error) throw error
}

async function attachItems<T extends Order>(orders: T[]): Promise<(T & { items: OrderItem[] })[]> {
  if (orders.length === 0) return []
  const { data: items, error } = await supabase
    .from('order_items')
    .select('*')
    .in(
      'order_id',
      orders.map((o) => o.id),
    )
    .order('created_at')
  if (error) throw error
  return orders.map((order) => ({ ...order, items: items.filter((item) => item.order_id === order.id) }))
}

export async function getOrderWithItems(orderId: string): Promise<OrderWithItems> {
  const { data: order, error } = await supabase.from('orders').select('*').eq('id', orderId).single()
  if (error) throw error
  const [withItems] = await attachItems([order])
  return withItems
}

export async function listActiveOrdersForWaiter(restaurantId: string, waiterId: string) {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .eq('waiter_id', waiterId)
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  return attachItems(data)
}

export async function listOrderForTable(tableId: string) {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('table_id', tableId)
    .in('order_status', ACTIVE_ORDER_STATUSES)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const [withItems] = await attachItems([data])
  return withItems
}

export async function listKitchenOrders(restaurantId: string) {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .in('order_status', ACTIVE_ORDER_STATUSES)
    .order('created_at')
  if (error) throw error
  return attachItems(data)
}

export async function listCompletedKitchenOrders(restaurantId: string) {
  const since = new Date()
  since.setHours(0, 0, 0, 0)
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .in('order_status', ['SERVED', 'COMPLETED'])
    .gte('created_at', since.toISOString())
    .order('created_at', { ascending: false })
  if (error) throw error
  return attachItems(data)
}

export interface AdminOrderFilters {
  status?: Order['order_status']
  orderType?: Order['order_type']
  from?: Date
  to?: Date
  search?: string
}

export async function listOrdersForAdmin(restaurantId: string, filters: AdminOrderFilters = {}) {
  let query = supabase.from('orders').select('*').eq('restaurant_id', restaurantId)
  if (filters.status) query = query.eq('order_status', filters.status)
  if (filters.orderType) query = query.eq('order_type', filters.orderType)
  if (filters.from) query = query.gte('created_at', filters.from.toISOString())
  if (filters.to) query = query.lte('created_at', filters.to.toISOString())
  if (filters.search) query = query.ilike('order_number', `%${filters.search}%`)
  const { data, error } = await query.order('created_at', { ascending: false }).limit(200)
  if (error) throw error
  return data
}

export async function listActiveOrdersForTables(tableIds: string[]) {
  if (tableIds.length === 0) return []
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .in('table_id', tableIds)
    .in('order_status', ACTIVE_ORDER_STATUSES)
  if (error) throw error
  return data
}

export async function listHeldOrders(restaurantId: string) {
  const { data, error } = await supabase
    .from('orders')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .not('held_until', 'is', null)
    .order('held_until')
  if (error) throw error
  return data
}


export async function listOrderStatusHistory(orderId: string) {
  const { data, error } = await supabase
    .from('order_status_history')
    .select('*')
    .eq('order_id', orderId)
    .order('changed_at')
  if (error) throw error
  return data
}

export async function listOrderItemStatusHistory(orderItemIds: string[]) {
  if (orderItemIds.length === 0) return []
  const { data, error } = await supabase
    .from('order_item_status_history')
    .select('*')
    .in('order_item_id', orderItemIds)
    .order('changed_at')
  if (error) throw error
  return data
}
