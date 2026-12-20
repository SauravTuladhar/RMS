import { useQuery } from '@tanstack/react-query'
import { getSettings } from '@/services/settings'

export function useSettings(restaurantId: string, enabled = true) {
  return useQuery({
    queryKey: ['settings', restaurantId],
    queryFn: () => getSettings(restaurantId),
    enabled,
  })
}
