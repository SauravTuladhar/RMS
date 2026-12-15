import { supabase } from '@/integrations/supabase/client'

export interface PublicMenuItem {
  id: string
  name: string
  description: string | null
  price: number
  image_url: string | null
}

export interface PublicMenuCategory {
  id: string
  name: string
  items: PublicMenuItem[]
}

export interface PublicMenu {
  restaurant_id: string
  categories: PublicMenuCategory[]
}

export async function getPublicMenu(restaurantId: string): Promise<PublicMenu> {
  const { data, error } = await supabase.rpc('get_public_menu', { p_restaurant_id: restaurantId })
  if (error) throw error
  return data as unknown as PublicMenu
}
