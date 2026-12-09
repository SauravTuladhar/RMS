import { supabase } from '@/integrations/supabase/client'
import type { Database } from '@/integrations/supabase/types'

export type Expense = Database['public']['Tables']['expenses']['Row']
type ExpenseInsert = Database['public']['Tables']['expenses']['Insert']

export async function listExpenses(restaurantId: string, range?: { from: Date; to: Date }) {
  let query = supabase.from('expenses').select('*').eq('restaurant_id', restaurantId)
  if (range) {
    query = query.gte('expense_date', range.from.toISOString().slice(0, 10)).lte('expense_date', range.to.toISOString().slice(0, 10))
  }
  const { data, error } = await query.order('expense_date', { ascending: false }).limit(500)
  if (error) throw error
  return data
}

export async function createExpense(input: ExpenseInsert) {
  const { error } = await supabase.from('expenses').insert(input)
  if (error) throw error
}

export async function updateExpense(id: string, patch: Partial<ExpenseInsert>) {
  const { error } = await supabase.from('expenses').update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteExpense(id: string) {
  const { error } = await supabase.from('expenses').delete().eq('id', id)
  if (error) throw error
}

export async function getRevenueTotal(restaurantId: string, range: { from: Date; to: Date }) {
  const { data, error } = await supabase
    .from('orders')
    .select('total_amount')
    .eq('restaurant_id', restaurantId)
    .eq('order_status', 'COMPLETED')
    .gte('created_at', range.from.toISOString())
    .lte('created_at', range.to.toISOString())
  if (error) throw error
  return data.reduce((sum, o) => sum + o.total_amount, 0)
}
