import { Clock, Mail, MapPin, Phone, UtensilsCrossed } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { PublicLayout } from '@/features/public/PublicLayout'
import { usePublicHotelInfo } from '@/features/public/usePublicHotelInfo'
import { usePageMeta } from '@/hooks/usePageMeta'

const FALLBACK_HOURS = 'Please contact us for current hours.'

export function PublicRestaurantPage() {
  usePageMeta({
    title: 'Restaurant',
    description: 'Hours, contact details, and our full menu for the restaurant, open to guests and walk-ins alike.',
  })

  const hotelQuery = usePublicHotelInfo()
  const hotel = hotelQuery.data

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
          <h1 className="font-heading text-3xl font-semibold sm:text-4xl">{hotel?.name ?? 'Our Restaurant'}</h1>
          <p className="max-w-xl text-muted-foreground">
            A relaxed all-day menu of local and international favorites, served in a comfortable dining room just
            above our rooms &mdash; open to guests and walk-ins alike.
          </p>
        </div>
      </section>

      <section className="mx-auto grid max-w-4xl grid-cols-1 gap-6 px-4 py-16 sm:px-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Clock className="size-5 text-primary" />
              <CardTitle>Hours</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-1 text-sm text-muted-foreground">
            {hotelQuery.isLoading ? (
              <Skeleton className="h-6 w-40" />
            ) : (
              <p className="whitespace-pre-line text-base font-medium text-foreground">
                {hotel?.hours_text || FALLBACK_HOURS}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <UtensilsCrossed className="size-5 text-primary" />
              <CardTitle>What to expect</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm text-muted-foreground">
            <p>
              A relaxed, all-day menu of local and international favorites, made with fresh ingredients and served
              in a warm, welcoming dining room.
            </p>
            <Button variant="outline" size="sm" className="w-fit" asChild>
              <Link to="/menu">View menu</Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Visit us</CardTitle>
          </CardHeader>
          <CardContent>
            {hotelQuery.isLoading && <Skeleton className="h-16 w-full" />}
            {hotel && (
              <div className="flex flex-col gap-2 text-sm text-muted-foreground">
                {hotel.address && (
                  <div className="flex items-center gap-2">
                    <MapPin className="size-4 shrink-0" />
                    <span>{hotel.address}</span>
                  </div>
                )}
                {hotel.phone && (
                  <div className="flex items-center gap-2">
                    <Phone className="size-4 shrink-0" />
                    <span>{hotel.phone}</span>
                  </div>
                )}
                {hotel.email && (
                  <div className="flex items-center gap-2">
                    <Mail className="size-4 shrink-0" />
                    <span>{hotel.email}</span>
                  </div>
                )}
                {!hotel.address && !hotel.phone && !hotel.email && (
                  <p>Contact details will be posted here soon.</p>
                )}
              </div>
            )}
            {hotelQuery.isError && <p className="text-sm text-muted-foreground">Contact details unavailable right now.</p>}
          </CardContent>
        </Card>
      </section>
    </PublicLayout>
  )
}
