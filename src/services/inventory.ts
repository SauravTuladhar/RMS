import { supabase } from '@/integrations/supabase/client'
import type { Database } from '@/integrations/supabase/types'

export type Ingredient = Database['public']['Tables']['inventory_ingredients']['Row']
type IngredientInsert = Database['public']['Tables']['inventory_ingredients']['Insert']
export type Supplier = Database['public']['Tables']['suppliers']['Row']
type SupplierInsert = Database['public']['Tables']['suppliers']['Insert']
export type Purchase = Database['public']['Tables']['purchases']['Row']
export type Recipe = Database['public']['Tables']['recipes']['Row']
type RecipeInsert = Database['public']['Tables']['recipes']['Insert']

export async function listIngredients(restaurantId: string) {
  const { data, error } = await supabase
    .from('inventory_ingredients')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .order('name')
  if (error) throw error
  return data
}

export async function createIngredient(input: IngredientInsert) {
  const { error } = await supabase.from('inventory_ingredients').insert(input)
  if (error) throw error
}

export async function updateIngredient(id: string, patch: Partial<IngredientInsert>) {
  const { error } = await supabase.from('inventory_ingredients').update(patch).eq('id', id)
  if (error) throw error
}

export async function listSuppliers(restaurantId: string) {
  const { data, error } = await supabase.from('suppliers').select('*').eq('restaurant_id', restaurantId).order('name')
  if (error) throw error
  return data
}

export async function createSupplier(input: SupplierInsert) {
  const { error } = await supabase.from('suppliers').insert(input)
  if (error) throw error
}

export async function updateSupplier(id: string, patch: Partial<SupplierInsert>) {
  const { error } = await supabase.from('suppliers').update(patch).eq('id', id)
  if (error) throw error
}

export async function listPurchases(restaurantId: string) {
  const { data, error } = await supabase
    .from('purchases')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .order('purchase_date', { ascending: false })
    .limit(200)
  if (error) throw error
  return data
}

export async function recordPurchase(input: {
  ingredientId: string
  supplierId: string | null
  quantity: number
  unitCost: number
  purchaseDate: string
  invoiceReference: string | null
}) {
  const { error } = await supabase.rpc('record_purchase', {
    p_ingredient_id: input.ingredientId,
    p_supplier_id: input.supplierId,
    p_quantity: input.quantity,
    p_unit_cost: input.unitCost,
    p_purchase_date: input.purchaseDate,
    p_invoice_reference: input.invoiceReference,
  })
  if (error) throw error
}

export async function listRecipesForItem(menuItemId: string) {
  const { data, error } = await supabase.from('recipes').select('*').eq('menu_item_id', menuItemId)
  if (error) throw error
  return data
}

export async function upsertRecipe(input: RecipeInsert) {
  const { data: existing, error: findError } = await supabase
    .from('recipes')
    .select('id')
    .eq('menu_item_id', input.menu_item_id)
    .eq('ingredient_id', input.ingredient_id)
    .maybeSingle()
  if (findError) throw findError

  if (existing) {
    const { error } = await supabase
      .from('recipes')
      .update({ quantity_required: input.quantity_required })
      .eq('id', existing.id)
    if (error) throw error
  } else {
    const { error } = await supabase.from('recipes').insert(input)
    if (error) throw error
  }
}

export async function deleteRecipe(id: string) {
  const { error } = await supabase.from('recipes').delete().eq('id', id)
  if (error) throw error
}
