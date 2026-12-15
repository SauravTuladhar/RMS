import { useQuery } from '@tanstack/react-query'
import { countPendingInvoices } from '@/services/billing'
import { useRealtimeTable } from './useRealtimeTable'

/**
 * Count of BILL_REQUESTED orders that don't have an invoice yet. Shared between
 * BillingPage's "Awaiting invoice" StatCard and the Billing nav badge in
 * DashboardShell so both stay in sync off a single query key.
 */
export function usePendingInvoiceCount(restaurantId: string, enabled = true) {
  const queryKey = ['pendingInvoiceCount', restaurantId]
  const query = useQuery({
    queryKey,
    queryFn: () => countPendingInvoices(restaurantId),
    enabled,
  })

  useRealtimeTable(['orders', 'invoices'], restaurantId, enabled ? [queryKey] : [])

  return query
}
