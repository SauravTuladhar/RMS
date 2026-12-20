import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useState } from 'react'
import { toast } from 'sonner'
import { Ban, CalendarCheck, LogIn, LogOut, Receipt, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState } from '@/components/common/EmptyState'
import { ModuleDisabledNotice } from '@/components/common/ModuleDisabledNotice'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { useModuleGuard } from '@/hooks/useModuleGuard'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { getCustomer } from '@/services/customers'
import {
  cancelBooking,
  checkInBooking,
  checkOutBooking,
  confirmBooking,
  listBookings,
  listPaymentsForBooking,
  listRooms,
  recordBookingPayment,
  type RoomBooking,
} from '@/services/hotel'

const PAYMENT_METHODS = ['CASH', 'CARD', 'ESEWA', 'KHALTI', 'BANK_TRANSFER', 'OTHER'] as const

const STATUS_FILTERS: { label: string; value: RoomBooking['status'] | 'ALL' }[] = [
  { label: 'All', value: 'ALL' },
  { label: 'Pending', value: 'PENDING' },
  { label: 'Confirmed', value: 'CONFIRMED' },
  { label: 'Checked in', value: 'CHECKED_IN' },
  { label: 'Checked out', value: 'CHECKED_OUT' },
  { label: 'Cancelled', value: 'CANCELLED' },
]

function bookingsQueryKey(restaurantId: string, status: RoomBooking['status'] | 'ALL') {
  return ['hotelBookings', restaurantId, status] as const
}

function CancelBookingDialog({ bookingId, onDone }: { bookingId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleConfirm() {
    setSubmitting(true)
    try {
      await cancelBooking(bookingId, reason.trim() || null)
      toast.success('Booking cancelled')
      setOpen(false)
      setReason('')
      onDone()
    } catch (error) {
      logClientError('HotelBookingsPage.handleCancel', error)
      toast.error(getErrorMessage(error, 'Could not cancel booking'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          <Ban /> Cancel
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel booking</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="cancel_reason">Reason (optional)</Label>
          <Textarea id="cancel_reason" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="destructive" onClick={handleConfirm} disabled={submitting}>
            {submitting ? 'Cancelling…' : 'Cancel booking'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function RecordPaymentDialog({ booking, onDone }: { booking: RoomBooking; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<(typeof PAYMENT_METHODS)[number]>('CASH')
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const paymentsQuery = useQuery({
    queryKey: ['hotelBookingPayments', booking.id],
    queryFn: () => listPaymentsForBooking(booking.id),
    enabled: open,
  })

  const payments = paymentsQuery.data ?? []
  const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0)
  const remaining = booking.total_amount - totalPaid

  async function handleSubmit() {
    const value = Number(amount)
    if (!value || value <= 0) {
      toast.error('Enter a valid amount')
      return
    }
    setSubmitting(true)
    try {
      await recordBookingPayment({
        bookingId: booking.id,
        amount: value,
        method,
        referenceNumber: reference.trim() || null,
        notes: notes.trim() || null,
      })
      toast.success('Payment recorded')
      setAmount('')
      setReference('')
      setNotes('')
      void paymentsQuery.refetch()
      onDone()
    } catch (error) {
      logClientError('HotelBookingsPage.handleRecordPayment', error)
      toast.error(getErrorMessage(error, 'Could not record payment'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Receipt /> Record payment
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Record payment — {booking.guest_name}</DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="text-muted-foreground flex justify-between text-sm">
            <span>Total</span>
            <span>{formatNPR(booking.total_amount)}</span>
          </div>
          <div className="text-muted-foreground flex justify-between text-sm">
            <span>Paid so far</span>
            <span>{formatNPR(totalPaid)}</span>
          </div>
          <div className="flex justify-between text-sm font-medium">
            <span>Remaining balance</span>
            <span>{formatNPR(remaining)}</span>
          </div>

          {payments.length > 0 && (
            <>
              <Separator />
              <div className="flex flex-col gap-1.5">
                <Label>Payment history</Label>
                {payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-sm">
                    <span>
                      {formatNPR(p.amount)} · {p.method}
                    </span>
                    <span className="text-muted-foreground text-xs">{format(new Date(p.paid_at), 'MMM d, h:mm a')}</span>
                  </div>
                ))}
              </div>
            </>
          )}

          <Separator />

          <div className="grid grid-cols-2 gap-2">
            <Input placeholder="Amount" type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
            <Select value={method} onValueChange={(v) => setMethod(v as (typeof PAYMENT_METHODS)[number])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAYMENT_METHODS.map((m) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Input placeholder="Reference number (optional)" value={reference} onChange={(e) => setReference(e.target.value)} />
          <Textarea placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Recording…' : 'Record payment'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function BookingCard({
  booking,
  roomName,
  onRefresh,
}: {
  booking: RoomBooking
  roomName: string | null
  onRefresh: () => void
}) {
  const [busy, setBusy] = useState(false)
  const customerQuery = useQuery({
    queryKey: ['customer', booking.customer_id],
    queryFn: () => getCustomer(booking.customer_id!),
    enabled: !!booking.customer_id,
  })

  async function handleAction(action: () => Promise<void>, successMessage: string, errorContext: string) {
    setBusy(true)
    try {
      await action()
      toast.success(successMessage)
      onRefresh()
    } catch (error) {
      logClientError(errorContext, error)
      toast.error(getErrorMessage(error, 'Something went wrong'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">
            {booking.guest_name}
            {roomName && <span className="text-muted-foreground ml-2 text-sm font-normal">{roomName}</span>}
          </CardTitle>
          <div className="flex items-center gap-2">
            <StatusBadge status={booking.status} />
            <StatusBadge status={booking.payment_status} />
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <div className="text-muted-foreground flex flex-wrap items-center gap-4 text-sm">
          <span className="flex items-center gap-1">
            <CalendarCheck className="size-3.5" />
            {format(new Date(booking.check_in), 'MMM d, yyyy')} → {format(new Date(booking.check_out), 'MMM d, yyyy')}
          </span>
          <span>{booking.nights} night{booking.nights === 1 ? '' : 's'}</span>
          <span className="flex items-center gap-1">
            <Users className="size-3.5" /> {booking.num_guests}
          </span>
          <span className="font-medium text-foreground">{formatNPR(booking.total_amount)}</span>
        </div>
        {booking.special_requests && <p className="text-muted-foreground text-sm italic">{booking.special_requests}</p>}
        {customerQuery.data && customerQuery.data.visit_count > 1 && (
          <p className="text-muted-foreground text-sm">
            Returning guest · {customerQuery.data.visit_count} visits · {formatNPR(customerQuery.data.total_spent)}{' '}
            lifetime
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {booking.status === 'PENDING' && (
            <>
              <Button
                size="sm"
                disabled={busy}
                onClick={() =>
                  handleAction(() => confirmBooking(booking.id), 'Booking confirmed', 'HotelBookingsPage.handleConfirm')
                }
              >
                <CalendarCheck /> Confirm
              </Button>
              <CancelBookingDialog bookingId={booking.id} onDone={onRefresh} />
            </>
          )}
          {booking.status === 'CONFIRMED' && (
            <>
              <Button
                size="sm"
                disabled={busy}
                onClick={() =>
                  handleAction(() => checkInBooking(booking.id), 'Guest checked in', 'HotelBookingsPage.handleCheckIn')
                }
              >
                <LogIn /> Check in
              </Button>
              <CancelBookingDialog bookingId={booking.id} onDone={onRefresh} />
            </>
          )}
          {booking.status === 'CHECKED_IN' && (
            <Button
              size="sm"
              disabled={busy}
              onClick={() =>
                handleAction(() => checkOutBooking(booking.id), 'Guest checked out', 'HotelBookingsPage.handleCheckOut')
              }
            >
              <LogOut /> Check out
            </Button>
          )}
          {booking.payment_status !== 'PAID' && <RecordPaymentDialog booking={booking} onDone={onRefresh} />}
        </div>
      </CardContent>
    </Card>
  )
}

export function HotelBookingsPage() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const hotelModuleEnabled = useModuleGuard('hotel')
  const [statusFilter, setStatusFilter] = useState<RoomBooking['status'] | 'ALL'>('ALL')

  const queryKey = bookingsQueryKey(restaurantId, statusFilter)
  const bookingsQuery = useQuery({
    queryKey,
    queryFn: () => listBookings(restaurantId, statusFilter === 'ALL' ? {} : { status: statusFilter }),
  })
  const roomsQuery = useQuery({
    queryKey: ['hotelRooms', restaurantId],
    queryFn: () => listRooms(restaurantId),
  })

  const roomNameById = new Map((roomsQuery.data ?? []).map((r) => [r.id, r.name]))

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['hotelBookings', restaurantId] })
  }

  if (!hotelModuleEnabled) return <ModuleDisabledNotice module="hotel" />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Bookings" description="Manage room bookings, check-ins, check-outs, and payments." />

      <div className="flex flex-wrap gap-2">
        {STATUS_FILTERS.map((f) => (
          <Button
            key={f.value}
            size="sm"
            variant={statusFilter === f.value ? 'secondary' : 'outline'}
            onClick={() => setStatusFilter(f.value)}
          >
            {f.label}
          </Button>
        ))}
      </div>

      {bookingsQuery.isLoading && (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
      )}

      {bookingsQuery.isError && (
        <EmptyState title="Couldn't load bookings" description={(bookingsQuery.error as Error).message} />
      )}

      {bookingsQuery.data && bookingsQuery.data.length === 0 && (
        <EmptyState
          icon={CalendarCheck}
          title="No bookings"
          description="Bookings will show up here once guests book a room."
        />
      )}

      {bookingsQuery.data && bookingsQuery.data.length > 0 && (
        <div className="flex flex-col gap-3">
          {bookingsQuery.data.map((booking) => (
            <BookingCard
              key={booking.id}
              booking={booking}
              roomName={roomNameById.get(booking.room_id) ?? null}
              onRefresh={refresh}
            />
          ))}
        </div>
      )}
    </div>
  )
}
