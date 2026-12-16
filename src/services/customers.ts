import { supabase } from '@/integrations/supabase/client'
import type { Database } from '@/integrations/supabase/types'

export type Customer = Database['public']['Tables']['customers']['Row']
type CustomerInsert = Database['public']['Tables']['customers']['Insert']

export async function getCustomerByPhone(restaurantId: string, phone: string) {
  const trimmed = phone.trim()
  if (!trimmed) return null
  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .eq('phone', trimmed)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function linkOrderCustomer(orderId: string, phone: string, name?: string | null) {
  const { data, error } = await supabase.rpc('link_order_to_customer', {
    p_order_id: orderId,
    p_customer_phone: phone,
    p_customer_name: name ?? null,
  })
  if (error) throw error
  return data
}

export async function listCustomers(restaurantId: string, filters: { search?: string } = {}) {
  let query = supabase.from('customers').select('*').eq('restaurant_id', restaurantId)
  if (filters.search) {
    const term = filters.search.trim()
    if (term) query = query.or(`name.ilike.%${term}%,phone.ilike.%${term}%`)
  }
  const { data, error } = await query.order('last_visit_at', { ascending: false })
  if (error) throw error
  return data
}

export async function getCustomer(id: string) {
  const { data, error } = await supabase.from('customers').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return data
}

export async function updateCustomer(id: string, patch: Partial<Pick<CustomerInsert, 'name' | 'email'>>) {
  const { error } = await supabase.from('customers').update(patch).eq('id', id)
  if (error) throw error
}
