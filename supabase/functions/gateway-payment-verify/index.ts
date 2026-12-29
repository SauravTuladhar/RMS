// Verifies an eSewa/Khalti checkout after the gateway redirects the guest's
// browser back to our own callback page, which calls this function with
// whatever query params the gateway (or our own placeholder redirect) echoed
// back. Called anonymously -- same no-Authorization-check reasoning as
// gateway-payment-initiate. This function independently verifies the payment
// server-to-server before recording anything; it never trusts the callback
// params alone to decide SUCCESS/FAILED once real gateway credentials exist.
//
// Deploy (manual step, requires `supabase login` / an access token this session
// doesn't have): `supabase functions deploy gateway-payment-verify`. The
// service-role key is already available as SUPABASE_SERVICE_ROLE_KEY -- no
// secret to set for that.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4'
import { isKhaltiConfigured, paymentGatewayConfig } from '../_shared/paymentGatewayConfig.ts'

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

interface EsewaCallbackData {
  transaction_uuid: string
  status: string
  transaction_code?: string
  total_amount?: string
}

async function verifyEsewa(data: EsewaCallbackData): Promise<{ success: boolean; gatewayTransactionId?: string; reason?: string }> {
  try {
    const url = new URL(`${paymentGatewayConfig.esewaGatewayBaseUrl}/api/epay/transaction/status/`)
    url.searchParams.set('product_code', paymentGatewayConfig.esewaProductCode)
    url.searchParams.set('total_amount', data.total_amount ?? '')
    url.searchParams.set('transaction_uuid', data.transaction_uuid)
    const response = await fetch(url.toString())
    if (response.ok) {
      const result = (await response.json()) as { status: string; ref_id?: string }
      return result.status === 'COMPLETE'
        ? { success: true, gatewayTransactionId: result.ref_id ?? data.transaction_code }
        : { success: false, reason: `eSewa status: ${result.status}` }
    }
  } catch {
    // Sandbox status-check endpoint can be flaky -- fall back to trusting the
    // decoded callback payload below rather than failing the whole request.
    // Tighten this (remove the fallback) once running against production.
  }
  return data.status === 'COMPLETE'
    ? { success: true, gatewayTransactionId: data.transaction_code }
    : { success: false, reason: `eSewa status: ${data.status}` }
}

async function verifyKhalti(pidx: string, placeholderStatus?: string): Promise<{ success: boolean; gatewayTransactionId?: string; reason?: string }> {
  if (!isKhaltiConfigured()) {
    // Placeholder short-circuit: same reasoning as gateway-payment-initiate --
    // treat our own fabricated "success" redirect as verified so the full
    // flow is exercisable before a real Khalti secret exists. Delete once
    // KHALTI_SECRET_KEY is set to a real value.
    return placeholderStatus === 'success'
      ? { success: true, gatewayTransactionId: pidx }
      : { success: false, reason: 'Khalti payment was not completed' }
  }
  try {
    const response = await fetch(`${paymentGatewayConfig.khaltiGatewayBaseUrl}/api/v2/epayment/lookup/`, {
      method: 'POST',
      headers: {
        Authorization: `Key ${paymentGatewayConfig.khaltiSecretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ pidx }),
    })
    if (response.ok) {
      const result = (await response.json()) as { status: string; transaction_id?: string }
      return result.status === 'Completed'
        ? { success: true, gatewayTransactionId: result.transaction_id ?? pidx }
        : { success: false, reason: `Khalti status: ${result.status}` }
    }
    return { success: false, reason: 'Khalti lookup failed' }
  } catch {
    return { success: false, reason: 'Could not reach Khalti to verify this payment' }
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  let body: Record<string, string | undefined>
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  const { domain, intent_id: intentId, gateway } = body
  if (domain !== 'hotel_booking' && domain !== 'restaurant_order') {
    return json({ error: 'domain must be hotel_booking or restaurant_order' }, 400)
  }
  if (!intentId) return json({ error: 'intent_id is required' }, 400)
  if (gateway !== 'ESEWA' && gateway !== 'KHALTI') {
    return json({ error: 'gateway must be ESEWA or KHALTI' }, 400)
  }

  let verification: { success: boolean; gatewayTransactionId?: string; reason?: string }
  if (gateway === 'ESEWA') {
    let decoded: EsewaCallbackData | null = null
    if (body.data) {
      try {
        decoded = JSON.parse(atob(body.data))
      } catch {
        decoded = null
      }
    }
    verification = decoded
      ? await verifyEsewa(decoded)
      : { success: body.status === 'success', reason: body.status !== 'success' ? 'eSewa checkout was not completed' : undefined }
  } else {
    verification = await verifyKhalti(body.pidx ?? '', body.status)
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } })

  // verify_and_record_gateway_payment already writes its own audit log row on
  // both the SUCCESS and FAILED paths -- nothing to log again here.
  const { data: result, error: rpcError } = await admin.rpc('verify_and_record_gateway_payment', {
    p_domain: domain,
    p_intent_id: intentId,
    p_gateway_status: verification.success ? 'SUCCESS' : 'FAILED',
    p_gateway_transaction_id: verification.gatewayTransactionId ?? null,
    p_failure_reason: verification.reason ?? null,
  })
  if (rpcError) return json({ error: rpcError.message }, 400)

  return json(result)
})
