import { useQuery } from '@tanstack/react-query'
import { useId } from 'react'
import { countPendingInvoices } from '@/services/billing'
import { useRealtimeTable } from './useRealtimeTable'

/**
 * Count of BILL_REQUESTED orders that don't have an invoice yet. Shared between
 * BillingPage's "Awaiting invoice" StatCard and the Billing nav badge in
 * DashboardShell so both stay in sync off a single query key. Each mounted
 * instance gets its own realtime channel (via useId) rather than sharing one by
 * name, since supabase-js reuses a channel object for a repeated topic and
 * throws if a second mount tries to register `.on()` callbacks on a channel
 * that's already subscribed.
 */
export function usePendingInvoiceCount(restaurantId: string, enabled = true) {
  const instanceId = useId()
  const queryKey = ['pendingInvoiceCount', restaurantId]
  const query = useQuery({
    queryKey,
    queryFn: () => countPendingInvoices(restaurantId),
    enabled,
  })

  useRealtimeTable(['orders', 'invoices'], restaurantId, enabled ? [queryKey] : [], instanceId)

  return query
}
