import { supabase } from '@/integrations/supabase/client'
import type { OrderItemInput } from '@/services/orders'
import type { TableStatus, OrderStatus, CustomerOrderRequestStatus } from '@/integrations/supabase/types'

export interface ResolvedTable {
  restaurant_id: string
  restaurant_name: string
  table_id: string
  table_number: string
  capacity: number
  status: TableStatus
}

export interface CustomerOrderRequestStatusResult {
  status: CustomerOrderRequestStatus
  rejection_reason: string | null
  order_id: string | null
  order_status: OrderStatus | null
}

export async function resolveTableByQr(tableId: string, qrToken: string): Promise<ResolvedTable> {
  const { data, error } = await supabase.rpc('resolve_table_by_qr', { p_table_id: tableId, p_qr_token: qrToken })
  if (error) throw error
  return data as unknown as ResolvedTable
}

export async function submitCustomerOrderRequest(input: {
  tableId: string
  qrToken: string
  customerName: string | null
  customerCount: number | null
  customerPhone: string | null
  items: OrderItemInput[]
}): Promise<{ request_id: string; request_token: string }> {
  const { data, error } = await supabase.rpc('submit_customer_order_request', {
    p_table_id: input.tableId,
    p_qr_token: input.qrToken,
    p_customer_name: input.customerName,
    p_customer_count: input.customerCount,
    p_items: input.items,
    p_customer_phone: input.customerPhone,
  })
  if (error) throw error
  return data as unknown as { request_id: string; request_token: string }
}

export async function getCustomerOrderRequestStatus(
  requestId: string,
  requestToken: string,
): Promise<CustomerOrderRequestStatusResult> {
  const { data, error } = await supabase.rpc('get_customer_order_request_status', {
    p_request_id: requestId,
    p_request_token: requestToken,
  })
  if (error) throw error
  return data as unknown as CustomerOrderRequestStatusResult
}

export { listCategories, listMenuItemsWithOptions } from '@/services/menu'
