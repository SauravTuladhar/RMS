import { supabase } from '@/integrations/supabase/client'
import type { RoomType } from '@/integrations/supabase/types'
import {
  initiateGatewayPayment,
  verifyGatewayPayment,
  type InitiateGatewayPaymentResult,
  type PaymentGateway,
  type VerifyGatewayPaymentResult,
} from '@/services/paymentGateway'

export interface PublicRoom {
  id: string
  name: string
  room_type: RoomType
  description: string | null
  max_guests: number
  nightly_rate: number
  image_url: string | null
}

export interface PublicHotelInfo {
  restaurant_id: string
  name: string
  address: string | null
  phone: string | null
  email: string | null
  logo_url: string | null
  hours_text: string | null
  rooms: PublicRoom[]
  hotel_module_enabled: boolean
  restaurant_module_enabled: boolean
}

export interface CreateBookingResult {
  booking_id: string
  booking_reference: string
  nights: number
  subtotal: number
  tax_amount: number
  total_amount: number
}

export interface BookingStatusResult {
  booking_reference: string
  room_name: string
  check_in: string
  check_out: string
  nights: number
  num_guests: number
  status: string
  payment_status: string
  total_amount: number
}

export async function getPublicHotelInfo(): Promise<PublicHotelInfo> {
  const { data, error } = await supabase.rpc('get_public_hotel_info')
  if (error) throw error
  return data as unknown as PublicHotelInfo
}

export async function checkRoomAvailability(roomId: string, checkIn: string, checkOut: string): Promise<boolean> {
  const { data, error } = await supabase.rpc('check_room_availability', {
    p_room_id: roomId,
    p_check_in: checkIn,
    p_check_out: checkOut,
  })
  if (error) throw error
  return data as unknown as boolean
}

export async function createRoomBooking(input: {
  roomId: string
  checkIn: string
  checkOut: string
  guestName: string
  guestEmail: string | null
  guestPhone: string
  numGuests: number
  specialRequests?: string | null
}): Promise<CreateBookingResult> {
  const { data, error } = await supabase.rpc('create_room_booking', {
    p_room_id: input.roomId,
    p_check_in: input.checkIn,
    p_check_out: input.checkOut,
    p_guest_name: input.guestName,
    p_guest_email: input.guestEmail,
    p_guest_phone: input.guestPhone,
    p_num_guests: input.numGuests,
    p_special_requests: input.specialRequests ?? null,
  })
  if (error) throw error
  return data as unknown as CreateBookingResult
}

export async function getRoomBookingStatus(bookingReference: string, guestPhone: string): Promise<BookingStatusResult> {
  const { data, error } = await supabase.rpc('get_room_booking_status', {
    p_booking_reference: bookingReference,
    p_guest_phone: guestPhone,
  })
  if (error) throw error
  return data as unknown as BookingStatusResult
}

export async function initiateBookingGatewayPayment(input: {
  bookingId: string
  guestPhone: string
  gateway: PaymentGateway
  returnUrl: string
}): Promise<InitiateGatewayPaymentResult> {
  return initiateGatewayPayment({
    domain: 'hotel_booking',
    bookingId: input.bookingId,
    ownershipKey: input.guestPhone,
    gateway: input.gateway,
    returnUrl: input.returnUrl,
  })
}

export async function verifyBookingGatewayPayment(input: {
  intentId: string
  gateway: PaymentGateway
  rawParams: Record<string, string>
}): Promise<VerifyGatewayPaymentResult> {
  return verifyGatewayPayment({
    domain: 'hotel_booking',
    intentId: input.intentId,
    gateway: input.gateway,
    rawParams: input.rawParams,
  })
}
