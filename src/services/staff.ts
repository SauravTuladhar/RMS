import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '@/integrations/supabase/client'
import type { Database } from '@/integrations/supabase/types'

export type Staff = Database['public']['Tables']['profiles']['Row']
type ProfileInsert = Database['public']['Tables']['profiles']['Insert']

export async function listStaff(restaurantId: string) {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .order('full_name')
  if (error) throw error
  return data
}

export async function updateStaff(
  id: string,
  patch: Partial<Pick<ProfileInsert, 'role' | 'is_active' | 'phone' | 'full_name'>>,
) {
  const { error } = await supabase.from('profiles').update(patch).eq('id', id)
  if (error) throw error
}

export async function createStaffLogin(input: {
  fullName: string
  email: string
  phone: string | null
  role: 'ADMIN' | 'SERVICE' | 'RESTRODESK' | 'CHEF' | 'HOTELDESK'
}) {
  const { data, error } = await supabase.functions.invoke<{ id: string; email: string; temp_password: string }>(
    'create-staff',
    { body: { full_name: input.fullName, email: input.email, phone: input.phone, role: input.role } },
  )
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null)
      throw new Error(body?.error ?? error.message)
    }
    throw error
  }
  if (!data) throw new Error('No response from create-staff')
  return data
}

export async function resetStaffPassword(input: { userId: string; password: string }) {
  const { error } = await supabase.functions.invoke<{ success: true }>('admin-change-password', {
    body: { user_id: input.userId, password: input.password },
  })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const body = await error.context.json().catch(() => null)
      throw new Error(body?.error ?? error.message)
    }
    throw error
  }
}
