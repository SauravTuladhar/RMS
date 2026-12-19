import { useQuery } from '@tanstack/react-query'
import { getPublicHotelInfo } from '@/services/publicBooking'

/**
 * Shared query for the public hotel/restaurant info. Uses a fixed query key so
 * every public page that calls this hook shares one cached fetch instead of
 * re-requesting the same data on every page.
 */
export function usePublicHotelInfo() {
  return useQuery({
    queryKey: ['publicHotelInfo'],
    queryFn: getPublicHotelInfo,
    staleTime: 5 * 60 * 1000,
  })
}
