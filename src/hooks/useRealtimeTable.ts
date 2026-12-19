import { useQueryClient, type QueryKey } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { supabase } from '@/integrations/supabase/client'

/**
 * Subscribes to postgres_changes on the given tables, scoped to this restaurant, and
 * invalidates the given query keys on any change. `tables` should be a stable array
 * (module-level constant or memoized) -- it's joined into the effect's dep key.
 */
export function useRealtimeTable(
  tables: string[],
  restaurantId: string,
  queryKeys: QueryKey[],
  channelSuffix = '',
) {
  const queryClient = useQueryClient()
  const queryKeysRef = useRef(queryKeys)
  useEffect(() => {
    queryKeysRef.current = queryKeys
  })

  const tablesKey = tables.join(',')

  useEffect(() => {
    const channel = supabase.channel(`rt:${tablesKey}:${restaurantId}${channelSuffix ? `:${channelSuffix}` : ''}`)
    for (const table of tablesKey.split(',')) {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table, filter: `restaurant_id=eq.${restaurantId}` },
        () => {
          for (const key of queryKeysRef.current) void queryClient.invalidateQueries({ queryKey: key })
        },
      )
    }
    void channel.subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [tablesKey, restaurantId, queryClient, channelSuffix])
}
