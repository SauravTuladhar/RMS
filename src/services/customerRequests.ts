import { supabase } from '@/integrations/supabase/client'
import type { Database } from '@/integrations/supabase/types'
import type { OrderItemInput } from '@/services/orders'

export type CustomerOrderRequest = Omit<Database['public']['Tables']['customer_order_requests']['Row'], 'items'> & {
  items: OrderItemInput[]
}

export async function listPendingCustomerRequests(restaurantId: string): Promise<CustomerOrderRequest[]> {
  const { data, error } = await supabase
    .from('customer_order_requests')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .eq('status', 'PENDING')
    .order('created_at')
  if (error) throw error
  return data as unknown as CustomerOrderRequest[]
}

export async function approveCustomerOrderRequest(requestId: string) {
  const { data, error } = await supabase.rpc('approve_customer_order_request', { p_request_id: requestId })
  if (error) throw error
  return data
}

export async function rejectCustomerOrderRequest(requestId: string, reason: string) {
  const { error } = await supabase.rpc('reject_customer_order_request', {
    p_request_id: requestId,
    p_reason: reason,
  })
  if (error) throw error
}
