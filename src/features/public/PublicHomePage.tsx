import { ArrowRight, BedDouble, ChefHat, UtensilsCrossed } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { PublicLayout } from '@/features/public/PublicLayout'
import { usePublicHotelInfo } from '@/features/public/usePublicHotelInfo'
import { usePageMeta } from '@/hooks/usePageMeta'
import { formatNPR } from '@/lib/currency'
import type { PublicRoom } from '@/services/publicBooking'

function roomTypeLabel(room: PublicRoom): string {
  return room.room_type === 'ROOM_WITH_KITCHEN' ? 'Private kitchen' : 'Cozy room, shared bathroom'
}

function RoomTeaserCard({ room }: { room: PublicRoom }) {
  return (
    <Card>
      {room.image_url ? (
        <img src={room.image_url} alt={room.name} className="h-36 w-full rounded-t-xl object-cover" />
      ) : (
        <div className="flex h-36 items-center justify-center bg-gradient-to-br from-primary/15 to-muted text-primary">
          <BedDouble className="size-10" />
        </div>
      )}
      <CardHeader>
        <CardTitle>{room.name}</CardTitle>
        <p className="text-sm text-muted-foreground">{roomTypeLabel(room)}</p>
      </CardHeader>
      <CardContent>
        <p className="text-lg font-semibold">
          {formatNPR(room.nightly_rate)} <span className="text-sm font-normal text-muted-foreground">/ night</span>
        </p>
      </CardContent>
      <CardFooter className="justify-end bg-transparent">
        <Button variant="outline" size="sm" asChild>
          <Link to="/rooms">
            See rooms <ArrowRight />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  )
}

export function PublicHomePage() {
  usePageMeta({
    title: 'Home',
    description: 'A comfortable stay and a relaxed place to eat, all under one roof. Book a room or view our menu.',
  })

  const hotelQuery = usePublicHotelInfo()
  const hotel = hotelQuery.data

  // Fails open (both "on") while the flags are unknown, same idiom as the nav --
  // this only shapes copy/visibility, not the actual booking/ordering boundary.
  const hotelEnabled = hotel?.hotel_module_enabled ?? true
  const restaurantEnabled = hotel?.restaurant_module_enabled ?? true

  const hero = hotelEnabled
    ? restaurantEnabled
      ? {
          headline: 'A comfortable stay, right above a great meal',
          subtext:
            "Two private rooms and a relaxed restaurant, all under one roof. Book a room for the night or stop by to eat — either way, you're welcome here.",
        }
      : {
          headline: 'A comfortable stay, right here',
          subtext: 'Two private rooms, ready whenever you need a place to stay. Book your room online in minutes.',
        }
    : {
        headline: 'A relaxed place to eat',
        subtext:
          "A relaxed all-day menu of local and international favorites, open to guests and walk-ins alike.",
      }

  return (
    <PublicLayout>
      <section className="border-b bg-gradient-to-b from-primary/10 via-background to-background">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-6 px-4 py-20 text-center sm:px-6 md:py-28">
          <h1 className="max-w-2xl font-heading text-4xl font-semibold tracking-tight sm:text-5xl">
            {hero.headline}
          </h1>
          <p className="max-w-xl text-lg text-muted-foreground">{hero.subtext}</p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {hotelEnabled && (
              <Button size="lg" asChild>
                <Link to="/book">
                  Book your stay <ArrowRight />
                </Link>
              </Button>
            )}
            {restaurantEnabled && (
              <Button size="lg" variant={hotelEnabled ? 'outline' : 'default'} asChild>
                <Link to="/restaurant">View menu / restaurant</Link>
              </Button>
            )}
          </div>
        </div>
      </section>

      {hotelEnabled && (
        <section className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="mb-8 flex flex-col items-center gap-2 text-center">
            <h2 className="font-heading text-2xl font-semibold sm:text-3xl">Our rooms</h2>
            <p className="max-w-md text-muted-foreground">Two rooms, each with its own feel. Pick what suits you.</p>
          </div>

          {hotelQuery.isLoading && (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Skeleton className="h-72 w-full rounded-xl" />
              <Skeleton className="h-72 w-full rounded-xl" />
            </div>
          )}

          {hotelQuery.isError && (
            <EmptyState
              icon={BedDouble}
              title="Couldn't load room info right now"
              description="Please refresh the page, or head straight to the booking page to check availability."
              action={
                <Button variant="outline" asChild>
                  <Link to="/book">Go to booking</Link>
                </Button>
              }
            />
          )}

          {hotel && hotel.rooms.length > 0 && (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              {hotel.rooms.map((room) => (
                <RoomTeaserCard key={room.id} room={room} />
              ))}
            </div>
          )}

          {hotel && hotel.rooms.length === 0 && (
            <EmptyState icon={BedDouble} title="No rooms are listed yet" description="Please check back soon." />
          )}
        </section>
      )}

      {restaurantEnabled && (
        <section className="border-t bg-muted/30">
          <div className="mx-auto flex max-w-6xl flex-col items-center gap-5 px-4 py-16 text-center sm:px-6">
            <div className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary">
              <UtensilsCrossed className="size-7" />
            </div>
            <h2 className="font-heading text-2xl font-semibold sm:text-3xl">Hungry? So are we.</h2>
            <p className="max-w-xl text-muted-foreground">
              Our restaurant serves a relaxed all-day menu, whether you're staying with us or just stopping by. Open
              to guests and walk-ins alike.
            </p>
            <Button variant="outline" asChild>
              <Link to="/restaurant">
                Visit the restaurant page <ChefHat />
              </Link>
            </Button>
          </div>
        </section>
      )}
    </PublicLayout>
  )
}
