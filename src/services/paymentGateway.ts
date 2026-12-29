import { FunctionsHttpError } from '@supabase/supabase-js'
import { supabase } from '@/integrations/supabase/client'

export type PaymentDomain = 'hotel_booking' | 'restaurant_order'
export type PaymentGateway = 'ESEWA' | 'KHALTI'

export interface GatewayRedirect {
  method: 'GET' | 'POST'
  url: string
  fields?: Record<string, string>
}

export interface InitiateGatewayPaymentResult {
  intent_id: string
  merchant_txn_id: string
  gateway: PaymentGateway
  amount: number
  redirect: GatewayRedirect
}

export interface VerifyGatewayPaymentResult {
  success: boolean
  payment_id?: string
  reason?: string
}

async function invokeOrThrow<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(name, { body })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const responseBody = await error.context.json().catch(() => null)
      throw new Error(responseBody?.error ?? error.message)
    }
    throw error
  }
  if (!data) throw new Error(`No response from ${name}`)
  return data
}

export async function initiateGatewayPayment(input: {
  domain: PaymentDomain
  bookingId?: string
  orderId?: string
  ownershipKey: string
  gateway: PaymentGateway
  returnUrl: string
}): Promise<InitiateGatewayPaymentResult> {
  return invokeOrThrow('gateway-payment-initiate', {
    domain: input.domain,
    booking_id: input.bookingId ?? null,
    order_id: input.orderId ?? null,
    ownership_key: input.ownershipKey,
    gateway: input.gateway,
    return_url: input.returnUrl,
  })
}

export async function verifyGatewayPayment(input: {
  domain: PaymentDomain
  intentId: string
  gateway: PaymentGateway
  rawParams: Record<string, string>
}): Promise<VerifyGatewayPaymentResult> {
  return invokeOrThrow('gateway-payment-verify', {
    domain: input.domain,
    intent_id: input.intentId,
    gateway: input.gateway,
    ...input.rawParams,
  })
}

// Submits a hidden form with the given fields to the gateway's checkout URL
// (eSewa's ePay flow is a browser form-POST, not a plain redirect).
export function submitGatewayRedirectForm(redirect: GatewayRedirect) {
  if (redirect.method === 'GET' || !redirect.fields) {
    window.location.href = redirect.url
    return
  }
  const form = document.createElement('form')
  form.method = 'POST'
  form.action = redirect.url
  for (const [key, value] of Object.entries(redirect.fields)) {
    const input = document.createElement('input')
    input.type = 'hidden'
    input.name = key
    input.value = value
    form.appendChild(input)
  }
  document.body.appendChild(form)
  form.submit()
}
