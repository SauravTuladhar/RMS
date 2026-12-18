import { supabase } from '@/integrations/supabase/client'
import type { Database } from '@/integrations/supabase/types'
import type { Order } from './orders'

export type Invoice = Database['public']['Tables']['invoices']['Row']
export type InvoiceItem = Database['public']['Tables']['invoice_items']['Row']
export type Payment = Database['public']['Tables']['payments']['Row']
export type PaymentRefund = Database['public']['Tables']['payment_refunds']['Row']
export type Discount = Database['public']['Tables']['discounts']['Row']
type DiscountInsert = Database['public']['Tables']['discounts']['Insert']
export type TableHourlyRate = Database['public']['Tables']['table_hourly_rates']['Row']

const BILLABLE_STATUSES: Order['order_status'][] = ['BILL_REQUESTED', 'SERVED', 'READY']

export async function listBillableOrders(restaurantId: string) {
  const { data: orders, error } = await supabase
    .from('orders')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .in('order_status', BILLABLE_STATUSES)
    .order('created_at')
  if (error) throw error
  if (orders.length === 0) return []

  const { data: invoices, error: invoiceError } = await supabase
    .from('invoices')
    .select('order_id')
    .in(
      'order_id',
      orders.map((o) => o.id),
    )
  if (invoiceError) throw invoiceError
  const invoicedOrderIds = new Set(invoices.map((i) => i.order_id))
  return orders.filter((order) => !invoicedOrderIds.has(order.id))
}

export async function countPendingInvoices(restaurantId: string): Promise<number> {
  const orders = await listBillableOrders(restaurantId)
  return orders.filter((order) => order.order_status === 'BILL_REQUESTED').length
}

export async function generateInvoice(orderId: string) {
  const { data, error } = await supabase.rpc('generate_invoice', { p_order_id: orderId })
  if (error) throw error
  return data
}

export async function getInvoiceWithItems(invoiceId: string) {
  const [{ data: invoice, error: invoiceError }, { data: items, error: itemsError }] = await Promise.all([
    supabase.from('invoices').select('*').eq('id', invoiceId).single(),
    supabase.from('invoice_items').select('*').eq('invoice_id', invoiceId).order('created_at'),
  ])
  if (invoiceError) throw invoiceError
  if (itemsError) throw itemsError
  return { invoice, items }
}

export async function getInvoiceForOrder(orderId: string) {
  const { data, error } = await supabase.from('invoices').select('*').eq('order_id', orderId).maybeSingle()
  if (error) throw error
  return data
}

export async function listInvoices(restaurantId: string, filters: { from?: Date; to?: Date } = {}) {
  let query = supabase.from('invoices').select('*').eq('restaurant_id', restaurantId)
  if (filters.from) query = query.gte('created_at', filters.from.toISOString())
  if (filters.to) query = query.lte('created_at', filters.to.toISOString())
  const { data, error } = await query.order('created_at', { ascending: false }).limit(200)
  if (error) throw error
  return data
}

export async function listPayments(invoiceId: string) {
  const { data, error } = await supabase.from('payments').select('*').eq('invoice_id', invoiceId).order('paid_at')
  if (error) throw error
  return data
}

export async function listRecentPayments(restaurantId: string, limit = 10) {
  const { data, error } = await supabase
    .from('payments')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .order('paid_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data
}

export async function recordPayment(input: {
  invoiceId: string
  amount: number
  method: Payment['method']
  referenceNumber?: string | null
  notes?: string | null
}) {
  const { data, error } = await supabase.rpc('record_payment', {
    p_invoice_id: input.invoiceId,
    p_amount: input.amount,
    p_method: input.method,
    p_reference_number: input.referenceNumber ?? null,
    p_notes: input.notes ?? null,
    p_idempotency_key: crypto.randomUUID(),
  })
  if (error) throw error
  return data
}

export async function listRefundsForPayments(paymentIds: string[]) {
  if (paymentIds.length === 0) return []
  const { data, error } = await supabase.from('payment_refunds').select('*').in('payment_id', paymentIds)
  if (error) throw error
  return data
}

export async function processRefund(paymentId: string, amount: number, reason: string) {
  const { data, error } = await supabase.rpc('process_refund', {
    p_payment_id: paymentId,
    p_amount: amount,
    p_reason: reason,
  })
  if (error) throw error
  return data
}

export async function listDiscounts(restaurantId: string) {
  const { data, error } = await supabase.from('discounts').select('*').eq('restaurant_id', restaurantId).order('name')
  if (error) throw error
  return data
}

export async function createDiscount(input: DiscountInsert) {
  const { error } = await supabase.from('discounts').insert(input)
  if (error) throw error
}

export async function updateDiscount(id: string, patch: Partial<DiscountInsert>) {
  const { error } = await supabase.from('discounts').update(patch).eq('id', id)
  if (error) throw error
}

export async function listTableHourlyRates(restaurantId: string) {
  const { data, error } = await supabase
    .from('table_hourly_rates')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .order('rate')
  if (error) throw error
  return data
}

export async function createTableHourlyRate(restaurantId: string, rate: number) {
  const { error } = await supabase.from('table_hourly_rates').insert({ restaurant_id: restaurantId, rate })
  if (error) throw error
}

export async function deleteTableHourlyRate(id: string) {
  const { error } = await supabase.from('table_hourly_rates').delete().eq('id', id)
  if (error) throw error
}
