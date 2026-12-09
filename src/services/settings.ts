import { supabase } from '@/integrations/supabase/client'
import type { Database } from '@/integrations/supabase/types'

export type RestaurantSettings = Database['public']['Tables']['restaurant_settings']['Row']
type RestaurantSettingsInsert = Database['public']['Tables']['restaurant_settings']['Insert']
export type Restaurant = Database['public']['Tables']['restaurants']['Row']
type RestaurantInsert = Database['public']['Tables']['restaurants']['Insert']

export async function getSettings(restaurantId: string) {
  const { data, error } = await supabase
    .from('restaurant_settings')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .single()
  if (error) throw error
  return data
}

export async function updateSettings(id: string, patch: Partial<RestaurantSettingsInsert>) {
  const { error } = await supabase.from('restaurant_settings').update(patch).eq('id', id)
  if (error) throw error
}

export async function getRestaurant(restaurantId: string) {
  const { data, error } = await supabase.from('restaurants').select('*').eq('id', restaurantId).single()
  if (error) throw error
  return data
}

export async function updateRestaurant(id: string, patch: Partial<RestaurantInsert>) {
  const { error } = await supabase.from('restaurants').update(patch).eq('id', id)
  if (error) throw error
}
