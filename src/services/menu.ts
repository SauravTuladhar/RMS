import { supabase } from '@/integrations/supabase/client'
import type { Database } from '@/integrations/supabase/types'

export type MenuCategory = Database['public']['Tables']['menu_categories']['Row']
type MenuCategoryInsert = Database['public']['Tables']['menu_categories']['Insert']
export type MenuItem = Database['public']['Tables']['menu_items']['Row']
type MenuItemInsert = Database['public']['Tables']['menu_items']['Insert']
export type MenuItemVariant = Database['public']['Tables']['menu_item_variants']['Row']
type MenuItemVariantInsert = Database['public']['Tables']['menu_item_variants']['Insert']
export type MenuItemAddon = Database['public']['Tables']['menu_item_addons']['Row']
type MenuItemAddonInsert = Database['public']['Tables']['menu_item_addons']['Insert']

export interface MenuItemWithOptions extends MenuItem {
  variants: MenuItemVariant[]
  addons: MenuItemAddon[]
}

export async function listCategories(restaurantId: string) {
  const { data, error } = await supabase
    .from('menu_categories')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .order('display_order')
  if (error) throw error
  return data
}

export async function createCategory(input: MenuCategoryInsert) {
  const { error } = await supabase.from('menu_categories').insert(input)
  if (error) throw error
}

export async function updateCategory(id: string, patch: Partial<MenuCategoryInsert>) {
  const { error } = await supabase.from('menu_categories').update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteCategory(id: string) {
  const { error } = await supabase.from('menu_categories').delete().eq('id', id)
  if (error) throw error
}

export async function swapCategoryOrder(a: { id: string; display_order: number }, b: { id: string; display_order: number }) {
  const { error: e1 } = await supabase.from('menu_categories').update({ display_order: b.display_order }).eq('id', a.id)
  if (e1) throw e1
  const { error: e2 } = await supabase.from('menu_categories').update({ display_order: a.display_order }).eq('id', b.id)
  if (e2) throw e2
}

export async function listMenuItemsWithOptions(restaurantId: string): Promise<MenuItemWithOptions[]> {
  const { data: items, error: itemsError } = await supabase
    .from('menu_items')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .eq('is_archived', false)
    .order('name')
  if (itemsError) throw itemsError
  if (items.length === 0) return []

  const itemIds = items.map((item) => item.id)
  const [{ data: variants, error: variantsError }, { data: addons, error: addonsError }] = await Promise.all([
    supabase.from('menu_item_variants').select('*').in('menu_item_id', itemIds).order('display_order'),
    supabase.from('menu_item_addons').select('*').in('menu_item_id', itemIds).order('display_order'),
  ])
  if (variantsError) throw variantsError
  if (addonsError) throw addonsError

  return items.map((item) => ({
    ...item,
    variants: variants.filter((v) => v.menu_item_id === item.id),
    addons: addons.filter((a) => a.menu_item_id === item.id),
  }))
}

export async function createMenuItem(input: MenuItemInsert) {
  const { data, error } = await supabase.from('menu_items').insert(input).select('id').single()
  if (error) throw error
  return data.id
}

export async function updateMenuItem(id: string, patch: Partial<MenuItemInsert>) {
  const { error } = await supabase.from('menu_items').update(patch).eq('id', id)
  if (error) throw error
}

export async function archiveMenuItem(id: string) {
  const { error } = await supabase.from('menu_items').update({ is_archived: true }).eq('id', id)
  if (error) throw error
}

export async function createVariant(input: MenuItemVariantInsert) {
  const { error } = await supabase.from('menu_item_variants').insert(input)
  if (error) throw error
}

export async function updateVariant(id: string, patch: Partial<MenuItemVariantInsert>) {
  const { error } = await supabase.from('menu_item_variants').update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteVariant(id: string) {
  const { error } = await supabase.from('menu_item_variants').delete().eq('id', id)
  if (error) throw error
}

export async function createAddon(input: MenuItemAddonInsert) {
  const { error } = await supabase.from('menu_item_addons').insert(input)
  if (error) throw error
}

export async function updateAddon(id: string, patch: Partial<MenuItemAddonInsert>) {
  const { error } = await supabase.from('menu_item_addons').update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteAddon(id: string) {
  const { error } = await supabase.from('menu_item_addons').delete().eq('id', id)
  if (error) throw error
}

export async function getMenuItemAndVariantNames(menuItemIds: string[], variantIds: string[]): Promise<Map<string, string>> {
  const [{ data: items, error: itemsError }, { data: variants, error: variantsError }] = await Promise.all([
    menuItemIds.length > 0
      ? supabase.from('menu_items').select('id, name').in('id', menuItemIds)
      : Promise.resolve({ data: [], error: null }),
    variantIds.length > 0
      ? supabase.from('menu_item_variants').select('id, name').in('id', variantIds)
      : Promise.resolve({ data: [], error: null }),
  ])
  if (itemsError) throw itemsError
  if (variantsError) throw variantsError
  const lookup = new Map<string, string>()
  for (const item of items ?? []) lookup.set(item.id, item.name)
  for (const variant of variants ?? []) lookup.set(variant.id, variant.name)
  return lookup
}
