import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { StatusBadge } from '@/components/common/StatusBadge'
import { InvoiceDetailDialog } from '@/features/admin/InvoiceDetailDialog'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import { listInvoices } from '@/services/billing'

export function InvoicesTab() {
  const restaurantId = useRestaurantId()
  const invoicesQuery = useQuery({
    queryKey: ['invoices', restaurantId],
    queryFn: () => listInvoices(restaurantId),
  })

  if (invoicesQuery.isLoading) return <Skeleton className="h-40" />
  if (invoicesQuery.isError) return <EmptyState title="Couldn't load invoices" description={(invoicesQuery.error as Error).message} />

  const invoices = invoicesQuery.data ?? []
  if (invoices.length === 0) return <EmptyState title="No invoices yet" />

  return (
    <Card>
      <CardContent className="divide-y p-0">
        {invoices.map((invoice) => (
          <div key={invoice.id} className="flex items-center justify-between gap-4 px-4 py-3">
            <div className="flex flex-col">
              <span className="font-medium">{invoice.invoice_number}</span>
              <span className="text-muted-foreground text-xs">
                {invoice.customer_name_snapshot ?? 'Walk-in'} · {format(new Date(invoice.created_at), 'MMM d, h:mm a')}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium">{formatNPR(invoice.total_amount)}</span>
              <StatusBadge status={invoice.payment_status} />
              <InvoiceDetailDialog invoiceId={invoice.id} trigger={<Button variant="outline" size="sm">View</Button>} />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
