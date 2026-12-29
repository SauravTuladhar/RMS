import { differenceInCalendarDays, format } from 'date-fns'
import { BadgeCheck, BedDouble, CalendarDays, Landmark, Loader2, Search, Wallet, XCircle } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { BankTransferInstructions } from '@/components/payments/BankTransferInstructions'
import { EmptyState } from '@/components/common/EmptyState'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { PublicLayout } from '@/features/public/PublicLayout'
import { usePublicHotelInfo } from '@/features/public/usePublicHotelInfo'
import { usePageMeta } from '@/hooks/usePageMeta'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { submitGatewayRedirectForm, type PaymentGateway } from '@/services/paymentGateway'
import {
  checkRoomAvailability,
  createRoomBooking,
  getRoomBookingStatus,
  initiateBookingGatewayPayment,
  type BookingStatusResult,
  type CreateBookingResult,
  type PublicRoom,
} from '@/services/publicBooking'

type AvailabilityState = 'idle' | 'checking' | 'available' | 'unavailable' | 'error'

function todayIso(): string {
  return format(new Date(), 'yyyy-MM-dd')
}

function BookingLookupCard() {
  const [reference, setReference] = useState('')
  const [phone, setPhone] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<BookingStatusResult | null>(null)
  const [notFound, setNotFound] = useState(false)

  async function handleLookup() {
    if (!reference.trim() || !phone.trim()) return
    setLoading(true)
    setNotFound(false)
    setResult(null)
    try {
      const status = await getRoomBookingStatus(reference.trim(), phone.trim())
      setResult(status)
    } catch (error) {
      logClientError('PublicBookingPage.handleLookup', error)
      setNotFound(true)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Already booked? Look up your booking</CardTitle>
        <CardDescription>Enter your booking reference and the phone number you used.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lookup_reference">Booking reference</Label>
            <Input
              id="lookup_reference"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g. BKG-1234"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="lookup_phone">Phone number</Label>
            <Input id="lookup_phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
        </div>

        <Button
          variant="outline"
          onClick={handleLookup}
          disabled={loading || !reference.trim() || !phone.trim()}
          className="self-start"
        >
          {loading ? <Loader2 className="animate-spin" /> : <Search />}
          Look up
        </Button>

        {notFound && (
          <p className="text-sm text-destructive">
            We couldn't find a booking with that reference and phone number. Please double-check your details.
          </p>
        )}

        {result && (
          <div className="flex flex-col gap-2 rounded-lg border bg-muted/30 p-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-medium">{result.room_name}</span>
              <span className="text-muted-foreground">{result.status}</span>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-muted-foreground">
              <span>
                {result.check_in} &rarr; {result.check_out}
              </span>
              <span>{result.nights} night(s)</span>
              <span>{result.num_guests} guest(s)</span>
              <span>Payment: {result.payment_status}</span>
            </div>
            <p className="font-semibold">Total: {formatNPR(result.total_amount)}</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function PaymentOptions({ bookingId, guestPhone }: { bookingId: string; guestPhone: string }) {
  const [payingGateway, setPayingGateway] = useState<PaymentGateway | null>(null)
  const [showBankTransfer, setShowBankTransfer] = useState(false)

  async function handlePay(gateway: PaymentGateway) {
    setPayingGateway(gateway)
    try {
      const returnUrl = `${window.location.origin}/book/payment/callback`
      const result = await initiateBookingGatewayPayment({ bookingId, guestPhone, gateway, returnUrl })
      submitGatewayRedirectForm(result.redirect)
    } catch (error) {
      logClientError('PublicBookingPage.handlePay', error)
      toast.error(getErrorMessage(error, 'Could not start payment'))
      setPayingGateway(null)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-medium">Pay now, or pay in person on arrival</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => handlePay('ESEWA')} disabled={payingGateway !== null}>
          {payingGateway === 'ESEWA' ? <Loader2 className="animate-spin" /> : <Wallet />}
          Pay with eSewa
        </Button>
        <Button variant="outline" onClick={() => handlePay('KHALTI')} disabled={payingGateway !== null}>
          {payingGateway === 'KHALTI' ? <Loader2 className="animate-spin" /> : <Wallet />}
          Pay with Khalti
        </Button>
        <Button
          variant="outline"
          onClick={() => setShowBankTransfer((prev) => !prev)}
          disabled={payingGateway !== null}
        >
          <Landmark />
          Bank Transfer
        </Button>
      </div>
      {showBankTransfer && <BankTransferInstructions />}
    </div>
  )
}

function ConfirmationPanel({
  result,
  roomName,
  guestPhone,
}: {
  result: CreateBookingResult
  roomName: string
  guestPhone: string
}) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2 text-success">
          <BadgeCheck className="size-5" />
          <CardTitle>Booking confirmed</CardTitle>
        </div>
        <CardDescription>Your room at {roomName} is reserved.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col items-start gap-1.5 rounded-lg border bg-muted/30 p-4">
          <span className="text-xs text-muted-foreground">Booking reference</span>
          <code className="rounded bg-background px-3 py-1.5 text-lg font-semibold ring-1 ring-foreground/10">
            {result.booking_reference}
          </code>
        </div>

        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <div>
            <p className="text-muted-foreground">Nights</p>
            <p className="font-medium">{result.nights}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Subtotal</p>
            <p className="font-medium">{formatNPR(result.subtotal)}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Tax</p>
            <p className="font-medium">{formatNPR(result.tax_amount)}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Total</p>
            <p className="font-semibold">{formatNPR(result.total_amount)}</p>
          </div>
        </div>

        <PaymentOptions bookingId={result.booking_id} guestPhone={guestPhone} />

        <p className="rounded-lg bg-primary/10 p-3 text-sm text-foreground">
          Please save your booking reference and the phone number you used &mdash; you'll need both to look up your
          booking or pay later.
        </p>
      </CardContent>
    </Card>
  )
}

export function PublicBookingPage() {
  usePageMeta({
    title: 'Book your stay',
    description: 'Choose your room and dates and book your stay online. Pay now with eSewa or Khalti, or in person on arrival.',
  })

  const [searchParams] = useSearchParams()
  const hotelQuery = usePublicHotelInfo()
  const hotel = hotelQuery.data

  const [roomId, setRoomId] = useState<string>('')
  const [checkIn, setCheckIn] = useState('')
  const [checkOut, setCheckOut] = useState('')
  const [numGuests, setNumGuests] = useState('1')
  const [guestName, setGuestName] = useState('')
  const [guestPhone, setGuestPhone] = useState('')
  const [guestEmail, setGuestEmail] = useState('')
  const [specialRequests, setSpecialRequests] = useState('')

  const [availability, setAvailability] = useState<AvailabilityState>('idle')
  const [submitting, setSubmitting] = useState(false)
  const [bookingResult, setBookingResult] = useState<CreateBookingResult | null>(null)

  // Pre-select the room from ?room= if present, once the room list has loaded.
  useEffect(() => {
    if (roomId || !hotel) return
    const fromQuery = searchParams.get('room')
    if (fromQuery && hotel.rooms.some((r) => r.id === fromQuery)) {
      // Deliberate: seeds roomId once the async room list + URL param are both available.
      // eslint-disable-next-line react/set-state-in-effect
      setRoomId(fromQuery)
    } else if (hotel.rooms.length === 1) {
      setRoomId(hotel.rooms[0].id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hotel])

  const selectedRoom: PublicRoom | undefined = hotel?.rooms.find((r) => r.id === roomId)

  const datesValid = Boolean(checkIn && checkOut && checkOut > checkIn)

  // Debounced availability check whenever room + both valid dates are set.
  useEffect(() => {
    if (!roomId || !datesValid) {
      // Deliberate: resets availability status when the room/date selection becomes invalid.
      // eslint-disable-next-line react/set-state-in-effect
      setAvailability('idle')
      return
    }
    setAvailability('checking')
    const timer = setTimeout(() => {
      checkRoomAvailability(roomId, checkIn, checkOut)
        .then((isAvailable) => setAvailability(isAvailable ? 'available' : 'unavailable'))
        .catch((error) => {
          logClientError('PublicBookingPage.checkRoomAvailability', error)
          setAvailability('error')
        })
    }, 400)
    return () => clearTimeout(timer)
  }, [roomId, checkIn, checkOut, datesValid])

  const nights = useMemo(() => {
    if (!datesValid) return 0
    return Math.max(0, differenceInCalendarDays(new Date(checkOut), new Date(checkIn)))
  }, [checkIn, checkOut, datesValid])

  const estimatedSubtotal = selectedRoom ? nights * selectedRoom.nightly_rate : 0

  const guestsNum = Number(numGuests)
  const guestsValid = Number.isFinite(guestsNum) && guestsNum >= 1 && (!selectedRoom || guestsNum <= selectedRoom.max_guests)

  const canSubmit =
    Boolean(roomId) &&
    datesValid &&
    availability === 'available' &&
    guestsValid &&
    guestName.trim().length > 0 &&
    guestPhone.trim().length > 0 &&
    !submitting

  async function handleSubmit() {
    if (!canSubmit || !selectedRoom) return
    setSubmitting(true)
    try {
      const result = await createRoomBooking({
        roomId: selectedRoom.id,
        checkIn,
        checkOut,
        guestName: guestName.trim(),
        guestEmail: guestEmail.trim() || null,
        guestPhone: guestPhone.trim(),
        numGuests: guestsNum,
        specialRequests: specialRequests.trim() || null,
      })
      setBookingResult(result)
      toast.success('Booking confirmed')
    } catch (error) {
      logClientError('PublicBookingPage.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not create your booking'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <PublicLayout>
      <section className="mx-auto flex max-w-3xl flex-col gap-8 px-4 py-16 sm:px-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <h1 className="font-heading text-3xl font-semibold sm:text-4xl">Book your stay</h1>
          <p className="max-w-lg text-muted-foreground">
            Choose your room and dates. You can pay online with eSewa or Khalti, or in person when you arrive.
          </p>
        </div>

        {hotelQuery.isLoading && <Skeleton className="h-96 w-full rounded-xl" />}

        {hotelQuery.isError && (
          <Card>
            <CardContent className="py-8 text-center text-sm text-muted-foreground">
              Couldn't load room info right now. Please refresh the page and try again.
            </CardContent>
          </Card>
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

        {hotel && hotel.hotel_module_enabled && hotel.rooms.length === 0 && (
          <EmptyState icon={BedDouble} title="No rooms are listed yet" description="Please check back soon." />
        )}

        {hotel && hotel.hotel_module_enabled && hotel.rooms.length > 0 && !bookingResult && (
          <Card>
            <CardHeader>
              <CardTitle>Reservation details</CardTitle>
              <CardDescription>Fields marked with an asterisk (*) are required.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="room">Room *</Label>
                <Select value={roomId} onValueChange={setRoomId}>
                  <SelectTrigger id="room">
                    <SelectValue placeholder="Select a room" />
                  </SelectTrigger>
                  <SelectContent>
                    {hotel.rooms.map((room) => (
                      <SelectItem key={room.id} value={room.id}>
                        {room.name} &mdash; {formatNPR(room.nightly_rate)}/night
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="check_in">Check-in *</Label>
                  <Input
                    id="check_in"
                    type="date"
                    min={todayIso()}
                    value={checkIn}
                    onChange={(e) => {
                      setCheckIn(e.target.value)
                      if (checkOut && checkOut <= e.target.value) setCheckOut('')
                    }}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="check_out">Check-out *</Label>
                  <Input
                    id="check_out"
                    type="date"
                    min={checkIn || todayIso()}
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                    disabled={!checkIn}
                  />
                </div>
              </div>

              {checkIn && checkOut && !datesValid && (
                <p className="text-sm text-destructive">Check-out must be after check-in.</p>
              )}

              {datesValid && (
                <div className="flex items-center gap-2 text-sm">
                  <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
                  {availability === 'checking' && (
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <Loader2 className="size-3.5 animate-spin" /> Checking availability&hellip;
                    </span>
                  )}
                  {availability === 'available' && (
                    <span className="flex items-center gap-1.5 font-medium text-success">
                      <BadgeCheck className="size-4" /> Available for these dates
                    </span>
                  )}
                  {availability === 'unavailable' && (
                    <span className="flex items-center gap-1.5 font-medium text-destructive">
                      <XCircle className="size-4" /> Not available for these dates, try different dates
                    </span>
                  )}
                  {availability === 'error' && (
                    <span className="text-destructive">Couldn't check availability. Please try again.</span>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="num_guests">
                  Number of guests * {selectedRoom && <span className="text-muted-foreground">(max {selectedRoom.max_guests})</span>}
                </Label>
                <Input
                  id="num_guests"
                  type="number"
                  min={1}
                  max={selectedRoom?.max_guests}
                  value={numGuests}
                  onChange={(e) => setNumGuests(e.target.value)}
                />
                {!guestsValid && (
                  <p className="text-sm text-destructive">
                    Enter a number between 1 and {selectedRoom?.max_guests ?? 'the room limit'}.
                  </p>
                )}
              </div>

              {nights > 0 && selectedRoom && (
                <div className="rounded-lg border bg-muted/30 p-3 text-sm">
                  <p>
                    {nights} night(s) &times; {formatNPR(selectedRoom.nightly_rate)} ={' '}
                    <span className="font-semibold">{formatNPR(estimatedSubtotal)}</span>
                  </p>
                  <p className="text-muted-foreground">Estimated, final total shown after booking.</p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="guest_name">Full name *</Label>
                  <Input id="guest_name" value={guestName} onChange={(e) => setGuestName(e.target.value)} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="guest_phone">Phone number *</Label>
                  <Input id="guest_phone" value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="guest_email">Email (optional)</Label>
                <Input
                  id="guest_email"
                  type="email"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="special_requests">Special requests (optional)</Label>
                <Textarea
                  id="special_requests"
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                  placeholder="Anything we should know ahead of your stay?"
                />
              </div>

              <Button onClick={handleSubmit} disabled={!canSubmit} size="lg">
                {submitting ? <Loader2 className="animate-spin" /> : null}
                Confirm booking
              </Button>
            </CardContent>
          </Card>
        )}

        {bookingResult && selectedRoom && (
          <ConfirmationPanel result={bookingResult} roomName={selectedRoom.name} guestPhone={guestPhone.trim()} />
        )}

        <BookingLookupCard />
      </section>
    </PublicLayout>
  )
}
