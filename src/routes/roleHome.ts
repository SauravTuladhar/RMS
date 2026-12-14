import type { AppRole } from '@/integrations/supabase/types'

export function roleHome(role: AppRole) {
  switch (role) {
    case 'OWNER':
    case 'ADMIN':
      return '/admin/dashboard'
    case 'WAITER':
      return '/waiter/dashboard'
    case 'FRONTDESK':
      return '/frontdesk/dashboard'
    case 'CHEF':
      return '/chef/dashboard'
    case 'HOTELDESK':
      return '/hoteldesk/dashboard'
  }
}
