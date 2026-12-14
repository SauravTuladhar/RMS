import type { AppRole } from '@/integrations/supabase/types'

const ROLE_LABELS: Record<AppRole, string> = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  SERVICE: 'Service Staff',
  RESTRODESK: 'Restrodesk',
  CHEF: 'Chef',
  HOTELDESK: 'Hoteldesk',
}

export function roleLabel(role: AppRole | undefined | null): string {
  if (!role) return ''
  return ROLE_LABELS[role] ?? role
}
