import { useRestaurantId } from './useRestaurantId'
import { useSettings } from './useSettings'

/**
 * Defense-in-depth against direct-URL access to a module-specific ADMIN page --
 * RoleLayout's nav filtering is the primary guard for ADMIN, and the other roles
 * are already blocked whole-group by RoleLayout's requiredModule check before
 * these pages ever render. Fails open (true) while settings are loading rather
 * than flashing a false "disabled" notice -- by the time these pages render,
 * RoleLayout above them has almost always already warmed the same settings
 * query cache key.
 */
export function useModuleGuard(module: 'hotel' | 'restaurant') {
  const restaurantId = useRestaurantId()
  const settingsQuery = useSettings(restaurantId)
  const flag = module === 'hotel' ? settingsQuery.data?.hotel_module_enabled : settingsQuery.data?.restaurant_module_enabled
  return flag ?? true
}
