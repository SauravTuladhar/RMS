import { useRestaurantId } from '@/hooks/useRestaurantId'
import { MenuBrowser } from '@/features/waiter/MenuBrowser'

export function WaiterMenuPage() {
  const restaurantId = useRestaurantId()
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">Menu</h1>
      <MenuBrowser restaurantId={restaurantId} mode="browse" />
    </div>
  )
}
