import { useQuery } from '@tanstack/react-query'
import { UtensilsCrossed } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { PublicLayout } from '@/features/public/PublicLayout'
import { usePublicHotelInfo } from '@/features/public/usePublicHotelInfo'
import { usePageMeta } from '@/hooks/usePageMeta'
import { formatNPR } from '@/lib/currency'
import { getPublicMenu, type PublicMenuCategory } from '@/services/publicMenu'

function MenuCategorySection({ category }: { category: PublicMenuCategory }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{category.name}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col divide-y">
        {category.items.map((item) => (
          <div key={item.id} className="flex items-start gap-4 py-4 first:pt-0 last:pb-0">
            {item.image_url ? (
              <img
                src={item.image_url}
                alt={item.name}
                className="size-16 shrink-0 rounded-lg border object-cover"
              />
            ) : (
              <div className="flex size-16 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-primary/15 to-muted text-primary">
                <UtensilsCrossed className="size-6" />
              </div>
            )}
            <div className="flex flex-1 flex-col gap-1">
              <div className="flex items-start justify-between gap-3">
                <span className="font-medium">{item.name}</span>
                <span className="shrink-0 font-semibold">{formatNPR(item.price)}</span>
              </div>
              {item.description && <p className="text-sm text-muted-foreground">{item.description}</p>}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

export function PublicMenuPage() {
  usePageMeta({
    title: 'Menu',
    description: 'Browse our full menu, with prices and photos for every dish.',
  })

  const hotelQuery = usePublicHotelInfo()
  const hotel = hotelQuery.data
  const restaurantId = hotel?.restaurant_id
  const restaurantEnabled = hotel?.restaurant_module_enabled ?? true

  const menuQuery = useQuery({
    queryKey: ['publicMenu', restaurantId],
    queryFn: () => getPublicMenu(restaurantId as string),
    enabled: Boolean(restaurantId) && restaurantEnabled,
  })

  const isLoading = hotelQuery.isLoading || (Boolean(restaurantId) && restaurantEnabled && menuQuery.isLoading)
  const isError = hotelQuery.isError || menuQuery.isError
  const categories = menuQuery.data?.categories ?? []

  if (hotel && !hotel.restaurant_module_enabled) {
    return (
      <PublicLayout>
        <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
          <EmptyState
            icon={UtensilsCrossed}
            title="We don't run a restaurant here"
            description="This property doesn't offer dining right now."
            action={
              <Button variant="outline" asChild>
                <Link to="/rooms">View our rooms</Link>
              </Button>
            }
          />
        </section>
      </PublicLayout>
    )
  }

  return (
    <PublicLayout>
      <section className="border-b bg-gradient-to-b from-primary/10 via-background to-background">
        <div className="mx-auto flex max-w-4xl flex-col items-center gap-4 px-4 py-16 text-center sm:px-6">
          <div className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
            <UtensilsCrossed className="size-7" />
          </div>
          <h1 className="font-heading text-3xl font-semibold sm:text-4xl">Our Menu</h1>
          <p className="max-w-xl text-muted-foreground">
            A relaxed all-day menu of local and international favorites, open to guests and walk-ins alike.
          </p>
        </div>
      </section>

      <section className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-16 sm:px-6">
        {isLoading && (
          <div className="flex flex-col gap-4">
            <Skeleton className="h-48 w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
        )}

        {!isLoading && isError && (
          <EmptyState
            icon={UtensilsCrossed}
            title="Couldn't load our menu right now"
            description="Please refresh the page and try again, or contact us directly."
          />
        )}

        {!isLoading && !isError && categories.length === 0 && (
          <EmptyState icon={UtensilsCrossed} title="Our menu isn't posted yet" description="Please check back soon." />
        )}

        {!isLoading &&
          !isError &&
          categories.map((category) => <MenuCategorySection key={category.id} category={category} />)}
      </section>
    </PublicLayout>
  )
}
