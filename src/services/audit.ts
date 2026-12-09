import { supabase } from '@/integrations/supabase/client'
import type { Database } from '@/integrations/supabase/types'

export type AuditLog = Database['public']['Tables']['audit_logs']['Row']

export async function listAuditLogs(
  restaurantId: string,
  filters: { from?: Date; to?: Date; entityType?: string } = {},
) {
  let query = supabase.from('audit_logs').select('*').eq('restaurant_id', restaurantId)
  if (filters.from) query = query.gte('created_at', filters.from.toISOString())
  if (filters.to) query = query.lte('created_at', filters.to.toISOString())
  if (filters.entityType) query = query.eq('entity_type', filters.entityType)
  const { data, error } = await query.order('created_at', { ascending: false }).limit(200)
  if (error) throw error
  return data
}
