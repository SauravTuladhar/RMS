import { PageHeader } from '@/components/common/PageHeader'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { MenuBrowser } from '@/features/waiter/MenuBrowser'

export function WaiterMenuPage() {
  const restaurantId = useRestaurantId()
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Menu" />
      <MenuBrowser restaurantId={restaurantId} mode="browse" />
    </div>
  )
}
