import type { AppRole } from '@/integrations/supabase/types'

export function roleHome(role: AppRole) {
  switch (role) {
    case 'OWNER':
    case 'ADMIN':
      return '/admin/dashboard'
    case 'SERVICE':
      return '/service/dashboard'
    case 'RESTRODESK':
      return '/restrodesk/dashboard'
    case 'CHEF':
      return '/chef/dashboard'
    case 'HOTELDESK':
      return '/hoteldesk/dashboard'
  }
}
