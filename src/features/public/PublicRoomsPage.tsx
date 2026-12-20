import { BedDouble, Check, Users } from 'lucide-react'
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

function amenitiesFor(room: PublicRoom): string[] {
  const shared = ['Shared common bathroom down the hall', 'Daily housekeeping', 'Free Wi-Fi']
  if (room.room_type === 'ROOM_WITH_KITCHEN') {
    return ['Private kitchenette', 'Dining space', ...shared]
  }
  return ['Cozy, quiet room', ...shared]
}

function RoomDetailCard({ room }: { room: PublicRoom }) {
  return (
    <Card className="overflow-hidden">
      {room.image_url ? (
        <img src={room.image_url} alt={room.name} className="h-48 w-full object-cover" />
      ) : (
        <div className="flex h-48 items-center justify-center bg-gradient-to-br from-primary/15 to-muted text-primary">
          <BedDouble className="size-14" />
        </div>
      )}
      <CardHeader>
        <CardTitle className="text-xl">{room.name}</CardTitle>
        <p className="text-sm font-medium text-primary">{roomTypeLabel(room)}</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {room.description && <p className="text-sm text-muted-foreground">{room.description}</p>}

        <ul className="flex flex-col gap-1.5">
          {amenitiesFor(room).map((amenity) => (
            <li key={amenity} className="flex items-center gap-2 text-sm">
              <Check className="size-4 shrink-0 text-success" />
              <span>{amenity}</span>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Users className="size-4 shrink-0" />
          <span>Up to {room.max_guests} guests</span>
        </div>

        <p className="text-2xl font-semibold">
          {formatNPR(room.nightly_rate)} <span className="text-sm font-normal text-muted-foreground">/ night</span>
        </p>
      </CardContent>
      <CardFooter className="justify-end bg-transparent">
        <Button asChild>
          <Link to={`/book?room=${room.id}`}>Book this room</Link>
        </Button>
      </CardFooter>
    </Card>
  )
}

export function PublicRoomsPage() {
  usePageMeta({
    title: 'Rooms',
    description: 'Browse our rooms, photos, amenities, and nightly rates, and book your stay online.',
  })

  const hotelQuery = usePublicHotelInfo()
  const hotel = hotelQuery.data

  return (
    <PublicLayout>
      <section className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
        <div className="mb-10 flex flex-col items-center gap-2 text-center">
          <h1 className="font-heading text-3xl font-semibold sm:text-4xl">Our rooms</h1>
          <p className="max-w-lg text-muted-foreground">
            Two private rooms above the restaurant, each sharing a common toilet down the hall. Pick the one that
            fits your stay.
          </p>
        </div>

        {hotelQuery.isLoading && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <Skeleton className="h-[30rem] w-full rounded-xl" />
            <Skeleton className="h-[30rem] w-full rounded-xl" />
          </div>
        )}

        {hotelQuery.isError && (
          <EmptyState
            icon={BedDouble}
            title="Couldn't load our rooms right now"
            description="Please refresh the page and try again, or contact us directly."
          />
        )}

        {hotel && !hotel.hotel_module_enabled && (
          <EmptyState
            icon={BedDouble}
            title="We don't offer rooms right now"
            description="This property isn't taking room bookings at the moment."
            action={
              <Button variant="outline" asChild>
                <Link to="/restaurant">View our restaurant</Link>
              </Button>
            }
          />
        )}

        {hotel && hotel.hotel_module_enabled && hotel.rooms.length > 0 && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {hotel.rooms.map((room) => (
              <RoomDetailCard key={room.id} room={room} />
            ))}
          </div>
        )}

        {hotel && hotel.hotel_module_enabled && hotel.rooms.length === 0 && (
          <EmptyState icon={BedDouble} title="No rooms are listed yet" description="Please check back soon." />
        )}
      </section>
    </PublicLayout>
  )
}
