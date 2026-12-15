import { supabase } from '@/integrations/supabase/client'
import type { Database } from '@/integrations/supabase/types'

export type ClientErrorLog = Database['public']['Tables']['client_error_logs']['Row']

export async function listClientErrorLogs(restaurantId: string, limit = 200) {
  const { data, error } = await supabase
    .from('client_error_logs')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .order('occurred_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data
}
