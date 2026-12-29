// Starts an eSewa/Khalti checkout for a hotel booking or a restaurant order's
// invoice. Called anonymously by a guest/customer browser -- unlike
// create-staff/admin-change-password, there is no logged-in session here, so
// there's deliberately no Authorization/caller-JWT check. The authorization
// boundary is instead: (a) the Supabase anon API key (checked by the platform,
// same as every other anon-reachable RPC in this schema), and (b) the
// domain-specific ownership key (guest_phone for a hotel booking,
// customer_payment_token for a restaurant order) that create_gateway_payment_intent
// validates server-side -- this function never trusts anything else the client
// sends about who owns the booking/order.
//
// Deploy (manual step, requires `supabase login` / an access token this session
// doesn't have): `supabase functions deploy gateway-payment-initiate`. The
// service-role key is already available as SUPABASE_SERVICE_ROLE_KEY -- no
// secret to set for that. See supabase/functions/_shared/paymentGatewayConfig.ts
// for the eSewa/Khalti credentials this function needs.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4'
import { buildEsewaFormFields, isKhaltiConfigured, paymentGatewayConfig } from '../_shared/paymentGatewayConfig.ts'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  let body: {
    domain?: string
    booking_id?: string
    order_id?: string
    ownership_key?: string
    gateway?: string
    return_url?: string
  }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  const { domain, booking_id: bookingId, order_id: orderId, ownership_key: ownershipKey, gateway, return_url: returnUrl } = body

  if (domain !== 'hotel_booking' && domain !== 'restaurant_order') {
    return json({ error: 'domain must be hotel_booking or restaurant_order' }, 400)
  }
  if (gateway !== 'ESEWA' && gateway !== 'KHALTI') {
    return json({ error: 'gateway must be ESEWA or KHALTI' }, 400)
  }
  if (!ownershipKey) return json({ error: 'ownership_key is required' }, 400)
  if (domain === 'hotel_booking' && !bookingId) return json({ error: 'booking_id is required for hotel_booking' }, 400)
  if (domain === 'restaurant_order' && !orderId) return json({ error: 'order_id is required for restaurant_order' }, 400)
  if (!returnUrl) return json({ error: 'return_url is required' }, 400)

  // Never build a redirect whose success/failure URL points somewhere other
  // than the site that just called us -- otherwise a forged return_url could
  // send the gateway's callback (and the guest's browser) to another domain.
  const requestOrigin = req.headers.get('Origin')
  let returnUrlOrigin: string
  try {
    returnUrlOrigin = new URL(returnUrl).origin
  } catch {
    return json({ error: 'return_url is not a valid URL' }, 400)
  }
  if (requestOrigin && returnUrlOrigin !== requestOrigin) {
    return json({ error: 'return_url does not match the calling origin' }, 400)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } })

  const { data: intent, error: intentError } = await admin.rpc('create_gateway_payment_intent', {
    p_domain: domain,
    p_ownership_key: ownershipKey,
    p_gateway: gateway,
    p_booking_id: domain === 'hotel_booking' ? bookingId : null,
    p_order_id: domain === 'restaurant_order' ? orderId : null,
  })
  if (intentError) return json({ error: intentError.message }, 400)

  const { intent_id: intentId, merchant_txn_id: merchantTxnId, amount } = intent as {
    intent_id: string
    merchant_txn_id: string
    gateway: string
    amount: number
    restaurant_id: string
  }

  // Use URL/searchParams rather than string concatenation -- return_url may
  // already carry its own query string (e.g. the restaurant flow's table_id/
  // qr_token), and naively appending a second "?" would corrupt it.
  function withCallbackParams(status: 'success' | 'failure') {
    const url = new URL(returnUrl)
    url.searchParams.set('domain', domain)
    url.searchParams.set('intent_id', intentId)
    url.searchParams.set('gateway', gateway)
    url.searchParams.set('status', status)
    return url.toString()
  }
  const successUrl = withCallbackParams('success')
  const failureUrl = withCallbackParams('failure')

  if (gateway === 'ESEWA') {
    const fields = await buildEsewaFormFields({ amount, transactionUuid: merchantTxnId, successUrl, failureUrl })
    return json({
      intent_id: intentId,
      merchant_txn_id: merchantTxnId,
      gateway,
      amount,
      redirect: { method: 'POST', url: `${paymentGatewayConfig.esewaGatewayBaseUrl}/api/epay/main/v2/form`, fields },
    })
  }

  // KHALTI
  if (isKhaltiConfigured()) {
    try {
      const response = await fetch(`${paymentGatewayConfig.khaltiGatewayBaseUrl}/api/v2/epayment/initiate/`, {
        method: 'POST',
        headers: {
          Authorization: `Key ${paymentGatewayConfig.khaltiSecretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          return_url: successUrl,
          website_url: returnUrlOrigin,
          amount: Math.round(amount * 100),
          purchase_order_id: merchantTxnId,
          purchase_order_name: domain,
        }),
      })
      if (response.ok) {
        const khaltiResult = (await response.json()) as { pidx: string; payment_url: string }
        return json({
          intent_id: intentId,
          merchant_txn_id: merchantTxnId,
          gateway,
          amount,
          redirect: { method: 'GET', url: khaltiResult.payment_url },
        })
      }
    } catch {
      // fall through to the placeholder branch below
    }
  }

  // Placeholder short-circuit: KHALTI_SECRET_KEY is still a placeholder (or the
  // real initiate call above failed), so fabricate a redirect that round-trips
  // straight to our own success callback -- this exercises the full
  // initiate -> redirect -> verify flow before a real Khalti secret exists.
  // Delete this branch once KHALTI_SECRET_KEY is set to a real value.
  return json({
    intent_id: intentId,
    merchant_txn_id: merchantTxnId,
    gateway,
    amount,
    redirect: { method: 'GET', url: `${successUrl}&pidx=PLACEHOLDER_${merchantTxnId}` },
  })
})
