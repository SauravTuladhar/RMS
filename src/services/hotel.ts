import { supabase } from '@/integrations/supabase/client'
import type { Database } from '@/integrations/supabase/types'

export type Room = Database['public']['Tables']['rooms']['Row']
type RoomInsert = Database['public']['Tables']['rooms']['Insert']
export type RoomBooking = Database['public']['Tables']['room_bookings']['Row']
export type RoomBookingPayment = Database['public']['Tables']['room_booking_payments']['Row']

export async function listRooms(restaurantId: string) {
  const { data, error } = await supabase
    .from('rooms')
    .select('*')
    .eq('restaurant_id', restaurantId)
    .order('sort_order')
    .order('name')
  if (error) throw error
  return data
}

export async function upsertRoom(input: RoomInsert) {
  const { data, error } = await supabase.from('rooms').upsert(input).select('*').single()
  if (error) throw error
  return data
}

export async function archiveRoom(id: string) {
  const { error } = await supabase.from('rooms').update({ is_active: false }).eq('id', id)
  if (error) throw error
}

export async function listBookings(restaurantId: string, filters: { status?: RoomBooking['status'] } = {}) {
  let query = supabase.from('room_bookings').select('*').eq('restaurant_id', restaurantId)
  if (filters.status) query = query.eq('status', filters.status)
  const { data, error } = await query.order('check_in', { ascending: false }).limit(200)
  if (error) throw error
  return data
}

export async function listPaymentsForBooking(bookingId: string) {
  const { data, error } = await supabase
    .from('room_booking_payments')
    .select('*')
    .eq('booking_id', bookingId)
    .order('paid_at')
  if (error) throw error
  return data
}

export async function confirmBooking(bookingId: string) {
  const { error } = await supabase.rpc('confirm_room_booking', { p_booking_id: bookingId })
  if (error) throw error
}

export async function cancelBooking(bookingId: string, reason?: string | null) {
  const { error } = await supabase.rpc('cancel_room_booking', { p_booking_id: bookingId, p_reason: reason ?? null })
  if (error) throw error
}

export async function checkInBooking(bookingId: string) {
  const { error } = await supabase.rpc('check_in_room_booking', { p_booking_id: bookingId })
  if (error) throw error
}

export async function checkOutBooking(bookingId: string) {
  const { error } = await supabase.rpc('check_out_room_booking', { p_booking_id: bookingId })
  if (error) throw error
}

export async function recordBookingPayment(input: {
  bookingId: string
  amount: number
  method: RoomBookingPayment['method']
  referenceNumber?: string | null
  notes?: string | null
}) {
  const { data, error } = await supabase.rpc('record_room_booking_payment', {
    p_booking_id: input.bookingId,
    p_amount: input.amount,
    p_method: input.method,
    p_reference_number: input.referenceNumber ?? null,
    p_notes: input.notes ?? null,
    p_idempotency_key: crypto.randomUUID(),
  })
  if (error) throw error
  return data
}
