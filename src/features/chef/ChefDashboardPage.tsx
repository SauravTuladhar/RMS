import { useQuery } from '@tanstack/react-query'
import { Bell, CheckCircle2, ChefHat, ClipboardList, Flame, type LucideIcon } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { PageHeader } from '@/components/common/PageHeader'
import { useAuth } from '@/features/auth/useAuth'
import { useRealtimeTable } from '@/hooks/useRealtimeTable'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { listCompletedKitchenOrders, listKitchenOrders } from '@/services/orders'

function StatCard({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <Card className="shadow-soft-hover">
      <CardContent className="flex items-center gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-5" />
        </div>
        <div className="flex flex-col">
          <span className="text-muted-foreground text-xs">{label}</span>
          <span className="text-xl font-semibold">{value}</span>
        </div>
      </CardContent>
    </Card>
  )
}

export function ChefDashboardPage() {
  const restaurantId = useRestaurantId()
  const { profile } = useAuth()

  const activeQueryKey = ['kitchenOrders', restaurantId]
  const activeQuery = useQuery({
    queryKey: activeQueryKey,
    queryFn: () => listKitchenOrders(restaurantId),
    refetchInterval: 15000,
  })
  const completedQuery = useQuery({
    queryKey: ['completedKitchenOrders', restaurantId],
    queryFn: () => listCompletedKitchenOrders(restaurantId),
  })

  useRealtimeTable(['orders', 'order_items', 'order_batches'], restaurantId, [activeQueryKey])

  if (activeQuery.isLoading || completedQuery.isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    )
  }

  const activeOrders = activeQuery.data ?? []
  const allActiveItems = activeOrders.flatMap((o) => o.items)
  const newCount = allActiveItems.filter((i) => i.status === 'NEW').length
  const preparingCount = allActiveItems.filter((i) => i.status === 'ACCEPTED' || i.status === 'PREPARING').length
  const readyCount = allActiveItems.filter((i) => i.status === 'READY').length
  const completedToday = completedQuery.data?.length ?? 0

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={`Welcome back, ${profile?.full_name?.split(' ')[0] ?? 'chef'}`}
        description="Here's what's cooking right now."
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard icon={ClipboardList} label="Active orders" value={String(activeOrders.length)} />
        <StatCard icon={Bell} label="New items" value={String(newCount)} />
        <StatCard icon={Flame} label="Preparing" value={String(preparingCount)} />
        <StatCard icon={ChefHat} label="Ready" value={String(readyCount)} />
      </div>

      <StatCard icon={CheckCircle2} label="Completed today" value={String(completedToday)} />
    </div>
  )
}
