import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useState } from 'react'
import { toast } from 'sonner'
import { CalendarCheck, LogIn, LogOut, Hourglass } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { confirmBooking, listBookings } from '@/services/hotel'

function StatCard({ icon: Icon, label, value }: { icon: typeof CalendarCheck; label: string; value: number }) {
  return (
    <Card>
      <CardContent className="flex items-center gap-3 py-4">
        <div className="bg-muted flex size-10 items-center justify-center rounded-full">
          <Icon className="text-muted-foreground size-5" />
        </div>
        <div>
          <p className="text-2xl font-semibold leading-none">{value}</p>
          <p className="text-muted-foreground text-xs">{label}</p>
        </div>
      </CardContent>
    </Card>
  )
}

export function HotelDashboardPage() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const [confirmingId, setConfirmingId] = useState<string | null>(null)
  const todayStr = format(new Date(), 'yyyy-MM-dd')

  const confirmedQuery = useQuery({
    queryKey: ['hotelBookings', restaurantId, 'CONFIRMED'],
    queryFn: () => listBookings(restaurantId, { status: 'CONFIRMED' }),
  })
  const checkedInQuery = useQuery({
    queryKey: ['hotelBookings', restaurantId, 'CHECKED_IN'],
    queryFn: () => listBookings(restaurantId, { status: 'CHECKED_IN' }),
  })
  const pendingQuery = useQuery({
    queryKey: ['hotelBookings', restaurantId, 'PENDING'],
    queryFn: () => listBookings(restaurantId, { status: 'PENDING' }),
  })

  const isLoading = confirmedQuery.isLoading || checkedInQuery.isLoading || pendingQuery.isLoading

  const todayCheckIns = (confirmedQuery.data ?? []).filter((b) => b.check_in === todayStr).length
  const todayCheckOuts = (checkedInQuery.data ?? []).filter((b) => b.check_out === todayStr).length
  const pendingBookings = pendingQuery.data ?? []

  async function handleConfirm(bookingId: string) {
    setConfirmingId(bookingId)
    try {
      await confirmBooking(bookingId)
      toast.success('Booking confirmed')
      void queryClient.invalidateQueries({ queryKey: ['hotelBookings', restaurantId] })
    } catch (error) {
      logClientError('HotelDashboardPage.handleConfirm', error)
      toast.error(getErrorMessage(error, 'Could not confirm booking'))
    } finally {
      setConfirmingId(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Hotel overview" description="Today's check-ins, check-outs, and bookings awaiting confirmation." />

      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-20" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StatCard icon={LogIn} label="Check-ins today" value={todayCheckIns} />
          <StatCard icon={LogOut} label="Check-outs today" value={todayCheckOuts} />
          <StatCard icon={Hourglass} label="Pending confirmation" value={pendingBookings.length} />
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Awaiting confirmation</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {pendingQuery.isLoading ? (
            <div className="p-4">
              <Skeleton className="h-16" />
            </div>
          ) : pendingBookings.length === 0 ? (
            <div className="p-4">
              <EmptyState icon={CalendarCheck} title="Nothing pending" description="New bookings that need confirmation will show up here." />
            </div>
          ) : (
            <div className="divide-y">
              {pendingBookings.map((booking) => (
                <div key={booking.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="flex flex-col">
                    <span className="font-medium">{booking.guest_name}</span>
                    <span className="text-muted-foreground text-xs">
                      {format(new Date(booking.check_in), 'MMM d')} → {format(new Date(booking.check_out), 'MMM d, yyyy')} ·{' '}
                      {formatNPR(booking.total_amount)}
                    </span>
                  </div>
                  <Button size="sm" disabled={confirmingId === booking.id} onClick={() => handleConfirm(booking.id)}>
                    {confirmingId === booking.id ? 'Confirming…' : 'Confirm'}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
