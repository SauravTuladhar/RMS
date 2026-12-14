import { PageHeader } from '@/components/common/PageHeader'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { MenuBrowser } from '@/features/service/MenuBrowser'

export function ServiceMenuPage() {
  const restaurantId = useRestaurantId()
  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Menu" />
      <MenuBrowser restaurantId={restaurantId} mode="browse" />
    </div>
  )
}
