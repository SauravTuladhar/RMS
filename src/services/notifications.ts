import { supabase } from '@/integrations/supabase/client'
import type { Database } from '@/integrations/supabase/types'

export type AppNotification = Database['public']['Tables']['notifications']['Row']

export async function listNotifications(restaurantId: string, userId: string, role: AppNotification['recipient_role']) {
  const { data, error } = await supabase
    .from('notifications')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .or(`recipient_id.eq.${userId},recipient_role.eq.${role}`)
    .order('created_at', { ascending: false })
    .limit(50)
  if (error) throw error
  return data
}

export async function markNotificationRead(id: string) {
  const { error } = await supabase.from('notifications').update({ is_read: true }).eq('id', id)
  if (error) throw error
}
