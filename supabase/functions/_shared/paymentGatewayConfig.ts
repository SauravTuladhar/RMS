// Single place to read eSewa/Khalti gateway credentials from Edge Function secrets.
// Once real merchant credentials exist, set them with:
//
//   supabase secrets set ESEWA_PRODUCT_CODE=...
//   supabase secrets set ESEWA_SECRET_KEY=...
//   supabase secrets set ESEWA_GATEWAY_BASE_URL=...   (switch to https://epay.esewa.com.np for production)
//   supabase secrets set KHALTI_SECRET_KEY=...
//   supabase secrets set KHALTI_GATEWAY_BASE_URL=...  (switch to https://khalti.com for production)
//
// ESEWA_PRODUCT_CODE/ESEWA_SECRET_KEY/ESEWA_GATEWAY_BASE_URL default to eSewa's own
// published rc (sandbox) test merchant credentials -- these are real, functional,
// and meant for testing (not invented), so the eSewa flow works out of the box in
// sandbox mode before a real merchant account exists. KHALTI_SECRET_KEY has no safe
// public equivalent to default to, so it stays an inert placeholder until set --
// gateway-payment-initiate/-verify short-circuit the real Khalti API call while it's
// still this placeholder, so the end-to-end flow is still exercisable.

export const paymentGatewayConfig = {
  esewaProductCode: Deno.env.get('ESEWA_PRODUCT_CODE') ?? 'EPAYTEST',
  esewaSecretKey: Deno.env.get('ESEWA_SECRET_KEY') ?? '8gBm/:&EnhH.1/q',
  esewaGatewayBaseUrl: Deno.env.get('ESEWA_GATEWAY_BASE_URL') ?? 'https://rc-epay.esewa.com.np',
  khaltiSecretKey: Deno.env.get('KHALTI_SECRET_KEY') ?? '__PLACEHOLDER_KHALTI_SECRET_KEY__',
  khaltiGatewayBaseUrl: Deno.env.get('KHALTI_GATEWAY_BASE_URL') ?? 'https://dev.khalti.com',
}

export function isKhaltiConfigured(): boolean {
  return paymentGatewayConfig.khaltiSecretKey !== '__PLACEHOLDER_KHALTI_SECRET_KEY__'
}

async function hmacSha256Base64(key: string, message: string): Promise<string> {
  const encoder = new TextEncoder()
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message))
  return btoa(String.fromCharCode(...new Uint8Array(signature)))
}

// eSewa ePay v2 form-POST field shape. Load-bearing: the field names/shape and the
// signed-field list below. Placeholder: re-verify this exact field list against
// eSewa's current merchant docs once a real merchant account exists -- this is
// their documented v2 signature shape as of this writing (total_amount,
// transaction_uuid, product_code, in that order, comma-joined key=value pairs).
export async function buildEsewaFormFields(input: {
  amount: number
  transactionUuid: string
  successUrl: string
  failureUrl: string
}): Promise<Record<string, string>> {
  const totalAmount = input.amount.toFixed(2)
  const signedFieldNames = 'total_amount,transaction_uuid,product_code'
  const message = `total_amount=${totalAmount},transaction_uuid=${input.transactionUuid},product_code=${paymentGatewayConfig.esewaProductCode}`
  const signature = await hmacSha256Base64(paymentGatewayConfig.esewaSecretKey, message)

  return {
    amount: totalAmount,
    tax_amount: '0',
    total_amount: totalAmount,
    transaction_uuid: input.transactionUuid,
    product_code: paymentGatewayConfig.esewaProductCode,
    product_service_charge: '0',
    product_delivery_charge: '0',
    success_url: input.successUrl,
    failure_url: input.failureUrl,
    signed_field_names: signedFieldNames,
    signature,
  }
}
