import { afterEach, describe, expect, it, vi } from 'vitest'

const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: rpcMock },
}))

describe('publicBooking service', () => {
  afterEach(() => {
    rpcMock.mockReset()
  })

  it('getPublicHotelInfo calls get_public_hotel_info with no args and returns data', async () => {
    const { getPublicHotelInfo } = await import('@/services/publicBooking')
    const info = { restaurant_id: 'r1', name: 'Test Hotel', rooms: [] }
    rpcMock.mockResolvedValueOnce({ data: info, error: null })

    const result = await getPublicHotelInfo()

    expect(result).toEqual(info)
    expect(rpcMock).toHaveBeenCalledWith('get_public_hotel_info')
  })

  it('getPublicHotelInfo throws the Supabase error', async () => {
    const { getPublicHotelInfo } = await import('@/services/publicBooking')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('unavailable') })

    await expect(getPublicHotelInfo()).rejects.toThrow('unavailable')
  })

  it('checkRoomAvailability calls check_room_availability with renamed args and returns data', async () => {
    const { checkRoomAvailability } = await import('@/services/publicBooking')
    rpcMock.mockResolvedValueOnce({ data: true, error: null })

    const result = await checkRoomAvailability('room1', '2026-01-01', '2026-01-05')

    expect(result).toBe(true)
    expect(rpcMock).toHaveBeenCalledWith('check_room_availability', {
      p_room_id: 'room1',
      p_check_in: '2026-01-01',
      p_check_out: '2026-01-05',
    })
  })

  it('checkRoomAvailability throws the Supabase error', async () => {
    const { checkRoomAvailability } = await import('@/services/publicBooking')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('bad range') })

    await expect(checkRoomAvailability('room1', '2026-01-01', '2026-01-05')).rejects.toThrow('bad range')
  })

  it('createRoomBooking calls create_room_booking with renamed args and returns data', async () => {
    const { createRoomBooking } = await import('@/services/publicBooking')
    const bookingResult = {
      booking_id: 'b1',
      booking_reference: 'REF1',
      nights: 4,
      subtotal: 400,
      tax_amount: 20,
      total_amount: 420,
    }
    rpcMock.mockResolvedValueOnce({ data: bookingResult, error: null })

    const result = await createRoomBooking({
      roomId: 'room1',
      checkIn: '2026-01-01',
      checkOut: '2026-01-05',
      guestName: 'Jane Doe',
      guestEmail: 'jane@example.com',
      guestPhone: '555-1234',
      numGuests: 2,
      specialRequests: 'late checkout',
    })

    expect(result).toEqual(bookingResult)
    expect(rpcMock).toHaveBeenCalledWith('create_room_booking', {
      p_room_id: 'room1',
      p_check_in: '2026-01-01',
      p_check_out: '2026-01-05',
      p_guest_name: 'Jane Doe',
      p_guest_email: 'jane@example.com',
      p_guest_phone: '555-1234',
      p_num_guests: 2,
      p_special_requests: 'late checkout',
    })
  })

  it('createRoomBooking defaults specialRequests to null when omitted', async () => {
    const { createRoomBooking } = await import('@/services/publicBooking')
    rpcMock.mockResolvedValueOnce({
      data: { booking_id: 'b1', booking_reference: 'REF1', nights: 1, subtotal: 100, tax_amount: 5, total_amount: 105 },
      error: null,
    })

    await createRoomBooking({
      roomId: 'room1',
      checkIn: '2026-01-01',
      checkOut: '2026-01-02',
      guestName: 'Jane Doe',
      guestEmail: null,
      guestPhone: '555-1234',
      numGuests: 1,
    })

    expect(rpcMock).toHaveBeenCalledWith(
      'create_room_booking',
      expect.objectContaining({ p_special_requests: null }),
    )
  })

  it('createRoomBooking throws the Supabase error', async () => {
    const { createRoomBooking } = await import('@/services/publicBooking')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('room unavailable') })

    await expect(
      createRoomBooking({
        roomId: 'room1',
        checkIn: '2026-01-01',
        checkOut: '2026-01-05',
        guestName: 'Jane Doe',
        guestEmail: null,
        guestPhone: '555-1234',
        numGuests: 2,
      }),
    ).rejects.toThrow('room unavailable')
  })

  it('getRoomBookingStatus calls get_room_booking_status with renamed args and returns data', async () => {
    const { getRoomBookingStatus } = await import('@/services/publicBooking')
    const statusResult = {
      booking_reference: 'REF1',
      room_name: 'Suite 1',
      check_in: '2026-01-01',
      check_out: '2026-01-05',
      nights: 4,
      num_guests: 2,
      status: 'CONFIRMED',
      payment_status: 'PAID',
      total_amount: 420,
    }
    rpcMock.mockResolvedValueOnce({ data: statusResult, error: null })

    const result = await getRoomBookingStatus('REF1', '555-1234')

    expect(result).toEqual(statusResult)
    expect(rpcMock).toHaveBeenCalledWith('get_room_booking_status', {
      p_booking_reference: 'REF1',
      p_guest_phone: '555-1234',
    })
  })

  it('getRoomBookingStatus throws the Supabase error', async () => {
    const { getRoomBookingStatus } = await import('@/services/publicBooking')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('not found') })

    await expect(getRoomBookingStatus('REF1', '555-1234')).rejects.toThrow('not found')
  })
})
