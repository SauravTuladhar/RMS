import type { AppRole } from '@/integrations/supabase/types'

// OWNER is retired (merged into ADMIN) and never assigned anymore, but the
// enum value still exists in the DB, so it stays here to keep this record exhaustive.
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
