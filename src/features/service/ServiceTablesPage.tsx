import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Users } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { NewOrderDialog } from '@/features/service/NewOrderDialog'
import { ReviewCustomerRequestDialog } from '@/features/service/ReviewCustomerRequestDialog'
import { TableOrderDialog } from '@/features/service/TableOrderDialog'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { listPendingCustomerRequests, type CustomerOrderRequest } from '@/services/customerRequests'
import { listActiveOrdersForTables, type Order } from '@/services/orders'
import { closeTable, listTables, type RestaurantTable } from '@/services/tables'

export function ServiceTablesPage() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const [selectedTable, setSelectedTable] = useState<RestaurantTable | null>(null)
  const [reviewTable, setReviewTable] = useState<RestaurantTable | null>(null)

  const tablesQuery = useQuery({
    queryKey: ['tables', restaurantId],
    queryFn: () => listTables(restaurantId),
    refetchInterval: 15000,
  })
  const occupiedTableIds = (tablesQuery.data ?? [])
    .filter((t) => t.status === 'OCCUPIED' || t.status === 'BILL_REQUESTED')
    .map((t) => t.id)
  const activeOrdersQuery = useQuery({
    queryKey: ['activeOrdersForTables', occupiedTableIds],
    queryFn: () => listActiveOrdersForTables(occupiedTableIds),
    enabled: occupiedTableIds.length > 0,
  })
  const orderByTableId = new Map((activeOrdersQuery.data ?? []).map((o): [string, Order] => [o.table_id!, o]))

  const pendingRequestsQuery = useQuery({
    queryKey: ['pendingCustomerRequests', restaurantId],
    queryFn: () => listPendingCustomerRequests(restaurantId),
    refetchInterval: 10000,
  })
  const pendingRequestsByTableId = new Map<string, CustomerOrderRequest[]>()
  for (const request of pendingRequestsQuery.data ?? []) {
    const list = pendingRequestsByTableId.get(request.table_id) ?? []
    list.push(request)
    pendingRequestsByTableId.set(request.table_id, list)
  }

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['tables', restaurantId] })
    void queryClient.invalidateQueries({ queryKey: ['activeOrdersForTables'] })
    void queryClient.invalidateQueries({ queryKey: ['pendingCustomerRequests', restaurantId] })
  }

  function canClear(table: RestaurantTable) {
    if (table.status === 'AVAILABLE' || table.status === 'RESERVED') return false
    const activeOrder = orderByTableId.get(table.id)
    return !activeOrder || activeOrder.order_status === 'BILL_REQUESTED'
  }

  async function handleClearTable(table: RestaurantTable) {
    try {
      await closeTable(table.id)
      toast.success(`${table.table_number} cleared`)
      refresh()
    } catch (error) {
      logClientError('ServiceTablesPage.handleClearTable', error)
      toast.error(getErrorMessage(error, 'Could not clear table'))
    }
  }

  if (tablesQuery.isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
    )
  }

  if (tablesQuery.isError) {
    return <EmptyState title="Couldn't load tables" description={(tablesQuery.error as Error).message} />
  }

  const tables = tablesQuery.data ?? []

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Tables" />

      {tables.length === 0 ? (
        <EmptyState title="No tables yet" description="Ask an admin to set up tables." />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {tables.map((table) => {
            const pendingRequests = pendingRequestsByTableId.get(table.id) ?? []
            return (
              <Card key={table.id} className="cursor-pointer transition-colors hover:border-primary" onClick={() => setSelectedTable(table)}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>{table.table_number}</CardTitle>
                    <StatusBadge status={table.status} />
                  </div>
                </CardHeader>
                <CardContent className="flex flex-col gap-2 text-sm">
                  <p className="text-muted-foreground flex items-center gap-1.5">
                    <Users className="size-3.5" /> Seats {table.capacity}
                    {table.current_customer_count ? ` · ${table.current_customer_count} seated` : ''}
                  </p>
                  {pendingRequests.length > 0 && (
                    <Button
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation()
                        setReviewTable(table)
                      }}
                    >
                      Review order ({pendingRequests.length})
                    </Button>
                  )}
                  {canClear(table) && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation()
                        void handleClearTable(table)
                      }}
                    >
                      Clear
                    </Button>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {selectedTable && (selectedTable.status === 'AVAILABLE' || selectedTable.status === 'RESERVED') && (
        <NewOrderDialog
          table={selectedTable}
          open={!!selectedTable}
          onOpenChange={(open) => !open && setSelectedTable(null)}
          onCreated={refresh}
        />
      )}
      {selectedTable && selectedTable.status !== 'AVAILABLE' && selectedTable.status !== 'RESERVED' && (
        <TableOrderDialog
          table={selectedTable}
          allTables={tables}
          open={!!selectedTable}
          onOpenChange={(open) => !open && setSelectedTable(null)}
          onChanged={refresh}
        />
      )}
      {reviewTable && (pendingRequestsByTableId.get(reviewTable.id)?.length ?? 0) > 0 && (
        <ReviewCustomerRequestDialog
          table={reviewTable}
          requests={pendingRequestsByTableId.get(reviewTable.id) ?? []}
          open={!!reviewTable}
          onOpenChange={(open) => !open && setReviewTable(null)}
          onDone={refresh}
        />
      )}
    </div>
  )
}
