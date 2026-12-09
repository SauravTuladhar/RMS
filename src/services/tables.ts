import { supabase } from '@/integrations/supabase/client'
import type { Database } from '@/integrations/supabase/types'

export type RestaurantTable = Database['public']['Tables']['restaurant_tables']['Row']
type RestaurantTableInsert = Database['public']['Tables']['restaurant_tables']['Insert']

export async function listTables(restaurantId: string) {
  const { data, error } = await supabase
    .from('restaurant_tables')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .eq('is_archived', false)
    .order('table_number')
  if (error) throw error
  return data
}

export async function createTable(input: RestaurantTableInsert) {
  const { error } = await supabase.from('restaurant_tables').insert(input)
  if (error) throw error
}

export async function updateTable(id: string, patch: Partial<RestaurantTableInsert>) {
  const { error } = await supabase.from('restaurant_tables').update(patch).eq('id', id)
  if (error) throw error
}

export async function archiveTable(id: string) {
  const { error } = await supabase.from('restaurant_tables').update({ is_archived: true }).eq('id', id)
  if (error) throw error
}

export async function transferOrderTable(orderId: string, toTableId: string, customerCount: number | null) {
  const { error } = await supabase.rpc('transfer_order_table', {
    p_order_id: orderId,
    p_to_table_id: toTableId,
    p_customer_count: customerCount,
  })
  if (error) throw error
}

export async function closeTable(tableId: string) {
  const { error } = await supabase.rpc('close_table', { p_table_id: tableId })
  if (error) throw error
}

export async function holdOrder(orderId: string, minutes: number, note: string | null) {
  const { error } = await supabase.rpc('hold_order_and_release_table', {
    p_order_id: orderId,
    p_minutes: minutes,
    p_note: note,
  })
  if (error) throw error
}

export async function resumeHeldOrder(orderId: string, tableId: string, customerCount: number | null) {
  const { error } = await supabase.rpc('resume_held_order', {
    p_order_id: orderId,
    p_table_id: tableId,
    p_customer_count: customerCount,
  })
  if (error) throw error
}

export async function forceCloseOrder(orderId: string, reason: string) {
  const { error } = await supabase.rpc('force_close_order', { p_order_id: orderId, p_reason: reason })
  if (error) throw error
}

export async function mergeTables(primaryOrderId: string, secondaryOrderId: string) {
  const { error } = await supabase.rpc('merge_tables', {
    p_primary_order_id: primaryOrderId,
    p_secondary_order_id: secondaryOrderId,
  })
  if (error) throw error
}

export async function regenerateTableQr(tableId: string) {
  const { data, error } = await supabase.rpc('regenerate_table_qr_token', { p_table_id: tableId })
  if (error) throw error
  return data
}
