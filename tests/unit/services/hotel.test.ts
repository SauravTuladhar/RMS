import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryBuilder } from '../helpers/supabaseMock'

const { fromMock, rpcMock } = vi.hoisted(() => ({ fromMock: vi.fn(), rpcMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: fromMock, rpc: rpcMock },
}))

describe('hotel service', () => {
  afterEach(() => {
    fromMock.mockReset()
    rpcMock.mockReset()
  })

  it('listRooms returns rooms ordered by sort_order then name', async () => {
    const { listRooms } = await import('@/services/hotel')
    const rows = [{ id: 'room1', restaurant_id: 'r1', name: 'Suite 1' }]
    const builder = createQueryBuilder({ data: rows, error: null })
    fromMock.mockReturnValueOnce(builder)

    const result = await listRooms('r1')

    expect(result).toEqual(rows)
    expect(fromMock).toHaveBeenCalledWith('rooms')
    expect(builder.eq).toHaveBeenCalledWith('restaurant_id', 'r1')
    expect(builder.order).toHaveBeenCalledWith('sort_order')
    expect(builder.order).toHaveBeenCalledWith('name')
  })

  it('listRooms throws the Supabase error', async () => {
    const { listRooms } = await import('@/services/hotel')
    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('denied') }))

    await expect(listRooms('r1')).rejects.toThrow('denied')
  })

  it('upsertRoom upserts the input and returns the row', async () => {
    const { upsertRoom } = await import('@/services/hotel')
    const row = { id: 'room1', restaurant_id: 'r1', name: 'Suite 1' }
    const builder = createQueryBuilder({ data: row, error: null })
    fromMock.mockReturnValueOnce(builder)
    const input = { restaurant_id: 'r1', name: 'Suite 1' }

    const result = await upsertRoom(input as never)

    expect(result).toEqual(row)
    expect(fromMock).toHaveBeenCalledWith('rooms')
    expect(builder.upsert).toHaveBeenCalledWith(input)
  })

  it('upsertRoom throws the Supabase error', async () => {
    const { upsertRoom } = await import('@/services/hotel')
    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('conflict') }))

    await expect(upsertRoom({} as never)).rejects.toThrow('conflict')
  })

  it('archiveRoom sets is_active false and resolves void', async () => {
    const { archiveRoom } = await import('@/services/hotel')
    const builder = createQueryBuilder({ data: null, error: null })
    fromMock.mockReturnValueOnce(builder)

    await expect(archiveRoom('room1')).resolves.toBeUndefined()
    expect(builder.update).toHaveBeenCalledWith({ is_active: false })
    expect(builder.eq).toHaveBeenCalledWith('id', 'room1')
  })

  it('archiveRoom throws the Supabase error', async () => {
    const { archiveRoom } = await import('@/services/hotel')
    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('denied') }))

    await expect(archiveRoom('room1')).rejects.toThrow('denied')
  })

  it('listBookings returns bookings with no status filter applied', async () => {
    const { listBookings } = await import('@/services/hotel')
    const rows = [{ id: 'b1', restaurant_id: 'r1', status: 'CONFIRMED' }]
    const builder = createQueryBuilder({ data: rows, error: null })
    fromMock.mockReturnValueOnce(builder)

    const result = await listBookings('r1')

    expect(result).toEqual(rows)
    expect(fromMock).toHaveBeenCalledWith('room_bookings')
    expect(builder.eq).toHaveBeenCalledWith('restaurant_id', 'r1')
    expect(builder.eq).not.toHaveBeenCalledWith('status', expect.anything())
    expect(builder.order).toHaveBeenCalledWith('check_in', { ascending: false })
    expect(builder.limit).toHaveBeenCalledWith(200)
  })

  it('listBookings applies the status filter when provided', async () => {
    const { listBookings } = await import('@/services/hotel')
    const builder = createQueryBuilder({ data: [], error: null })
    fromMock.mockReturnValueOnce(builder)

    await listBookings('r1', { status: 'CONFIRMED' })

    expect(builder.eq).toHaveBeenCalledWith('restaurant_id', 'r1')
    expect(builder.eq).toHaveBeenCalledWith('status', 'CONFIRMED')
  })

  it('listBookings throws the Supabase error', async () => {
    const { listBookings } = await import('@/services/hotel')
    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('denied') }))

    await expect(listBookings('r1')).rejects.toThrow('denied')
  })

  it('listPaymentsForBooking returns payments for the booking', async () => {
    const { listPaymentsForBooking } = await import('@/services/hotel')
    const rows = [{ id: 'pay1', booking_id: 'b1' }]
    const builder = createQueryBuilder({ data: rows, error: null })
    fromMock.mockReturnValueOnce(builder)

    const result = await listPaymentsForBooking('b1')

    expect(result).toEqual(rows)
    expect(fromMock).toHaveBeenCalledWith('room_booking_payments')
    expect(builder.eq).toHaveBeenCalledWith('booking_id', 'b1')
    expect(builder.order).toHaveBeenCalledWith('paid_at')
  })

  it('listPaymentsForBooking throws the Supabase error', async () => {
    const { listPaymentsForBooking } = await import('@/services/hotel')
    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('denied') }))

    await expect(listPaymentsForBooking('b1')).rejects.toThrow('denied')
  })

  it('confirmBooking calls confirm_room_booking with the renamed booking id and resolves void', async () => {
    const { confirmBooking } = await import('@/services/hotel')
    rpcMock.mockResolvedValueOnce({ data: null, error: null })

    await expect(confirmBooking('b1')).resolves.toBeUndefined()
    expect(rpcMock).toHaveBeenCalledWith('confirm_room_booking', { p_booking_id: 'b1' })
  })

  it('confirmBooking throws the Supabase error', async () => {
    const { confirmBooking } = await import('@/services/hotel')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('invalid state') })

    await expect(confirmBooking('b1')).rejects.toThrow('invalid state')
  })

  it('cancelBooking calls cancel_room_booking with the reason when provided', async () => {
    const { cancelBooking } = await import('@/services/hotel')
    rpcMock.mockResolvedValueOnce({ data: null, error: null })

    await expect(cancelBooking('b1', 'guest request')).resolves.toBeUndefined()
    expect(rpcMock).toHaveBeenCalledWith('cancel_room_booking', { p_booking_id: 'b1', p_reason: 'guest request' })
  })

  it('cancelBooking defaults the reason to null when omitted', async () => {
    const { cancelBooking } = await import('@/services/hotel')
    rpcMock.mockResolvedValueOnce({ data: null, error: null })

    await cancelBooking('b1')

    expect(rpcMock).toHaveBeenCalledWith('cancel_room_booking', { p_booking_id: 'b1', p_reason: null })
  })

  it('cancelBooking throws the Supabase error', async () => {
    const { cancelBooking } = await import('@/services/hotel')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('invalid state') })

    await expect(cancelBooking('b1', 'guest request')).rejects.toThrow('invalid state')
  })

  it('checkInBooking calls check_in_room_booking with the renamed booking id and resolves void', async () => {
    const { checkInBooking } = await import('@/services/hotel')
    rpcMock.mockResolvedValueOnce({ data: null, error: null })

    await expect(checkInBooking('b1')).resolves.toBeUndefined()
    expect(rpcMock).toHaveBeenCalledWith('check_in_room_booking', { p_booking_id: 'b1' })
  })

  it('checkInBooking throws the Supabase error', async () => {
    const { checkInBooking } = await import('@/services/hotel')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('invalid state') })

    await expect(checkInBooking('b1')).rejects.toThrow('invalid state')
  })

  it('checkOutBooking calls check_out_room_booking with the renamed booking id and resolves void', async () => {
    const { checkOutBooking } = await import('@/services/hotel')
    rpcMock.mockResolvedValueOnce({ data: null, error: null })

    await expect(checkOutBooking('b1')).resolves.toBeUndefined()
    expect(rpcMock).toHaveBeenCalledWith('check_out_room_booking', { p_booking_id: 'b1' })
  })

  it('checkOutBooking throws the Supabase error', async () => {
    const { checkOutBooking } = await import('@/services/hotel')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('invalid state') })

    await expect(checkOutBooking('b1')).rejects.toThrow('invalid state')
  })

  it('recordBookingPayment calls record_room_booking_payment with renamed args, defaults, and a generated idempotency key', async () => {
    const { recordBookingPayment } = await import('@/services/hotel')
    vi.spyOn(crypto, 'randomUUID').mockReturnValue('11111111-1111-1111-1111-111111111111')
    rpcMock.mockResolvedValueOnce({ data: { id: 'pay1' }, error: null })

    const result = await recordBookingPayment({
      bookingId: 'b1',
      amount: 100,
      method: 'CASH',
    } as never)

    expect(result).toEqual({ id: 'pay1' })
    expect(rpcMock).toHaveBeenCalledWith('record_room_booking_payment', {
      p_booking_id: 'b1',
      p_amount: 100,
      p_method: 'CASH',
      p_reference_number: null,
      p_notes: null,
      p_idempotency_key: '11111111-1111-1111-1111-111111111111',
    })

    vi.restoreAllMocks()
  })

  it('recordBookingPayment passes through optional reference number and notes', async () => {
    const { recordBookingPayment } = await import('@/services/hotel')
    vi.spyOn(crypto, 'randomUUID').mockReturnValue('22222222-2222-2222-2222-222222222222')
    rpcMock.mockResolvedValueOnce({ data: { id: 'pay2' }, error: null })

    await recordBookingPayment({
      bookingId: 'b1',
      amount: 50,
      method: 'CARD',
      referenceNumber: 'REF-9',
      notes: 'partial payment',
    } as never)

    expect(rpcMock).toHaveBeenCalledWith('record_room_booking_payment', {
      p_booking_id: 'b1',
      p_amount: 50,
      p_method: 'CARD',
      p_reference_number: 'REF-9',
      p_notes: 'partial payment',
      p_idempotency_key: '22222222-2222-2222-2222-222222222222',
    })

    vi.restoreAllMocks()
  })

  it('recordBookingPayment throws the Supabase error', async () => {
    const { recordBookingPayment } = await import('@/services/hotel')
    vi.spyOn(crypto, 'randomUUID').mockReturnValue('33333333-3333-3333-3333-333333333333')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('payment failed') })

    await expect(
      recordBookingPayment({ bookingId: 'b1', amount: 100, method: 'CASH' } as never),
    ).rejects.toThrow('payment failed')

    vi.restoreAllMocks()
  })
})
