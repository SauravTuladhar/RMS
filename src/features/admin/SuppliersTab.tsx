import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { SupplierFormDialog } from '@/features/admin/SupplierFormDialog'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { listSuppliers } from '@/services/inventory'

export function SuppliersTab() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const suppliersQuery = useQuery({ queryKey: ['suppliers', restaurantId], queryFn: () => listSuppliers(restaurantId) })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['suppliers', restaurantId] })
  }

  if (suppliersQuery.isLoading) return <Skeleton className="h-40" />
  const suppliers = suppliersQuery.data ?? []

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <SupplierFormDialog onSaved={refresh} trigger={<Button size="sm">New supplier</Button>} />
      </div>
      {suppliers.length === 0 ? (
        <EmptyState title="No suppliers yet" />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {suppliers.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="flex flex-col">
                  <span className="font-medium">{s.name}</span>
                  <span className="text-muted-foreground text-xs">{s.contact_person ?? '—'} {s.phone ? `· ${s.phone}` : ''}</span>
                </div>
                <SupplierFormDialog supplier={s} onSaved={refresh} trigger={<Button variant="outline" size="sm">Edit</Button>} />
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
