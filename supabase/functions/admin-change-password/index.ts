// Resets another staff member's password (auth.users), for use by an ADMIN managing
// their own restaurant's staff. Must run server-side with the service-role key --
// auth.admin.updateUserById() is not reachable from the browser client, and the
// frontend must never hold that key. Mirrors supabase/functions/create-staff's
// shape: re-derive the caller's role/active status server-side rather than trusting
// anything the client sends, and never log a plaintext password anywhere.
//
// Deploy (manual step, requires `supabase login` / an access token this session doesn't
// have): `supabase functions deploy admin-change-password`. The service-role key is
// already available to every Edge Function as SUPABASE_SERVICE_ROLE_KEY -- no secret
// to set.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const MIN_PASSWORD_LENGTH = 8

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS_HEADERS })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ error: 'Missing Authorization header' }, 401)

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const admin = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } })

  const { data: callerAuth, error: callerAuthError } = await admin.auth.getUser(
    authHeader.replace('Bearer ', ''),
  )
  if (callerAuthError || !callerAuth.user) return json({ error: 'Invalid session' }, 401)

  const { data: callerProfile, error: callerProfileError } = await admin
    .from('profiles')
    .select('id, restaurant_id, role, is_active')
    .eq('id', callerAuth.user.id)
    .single()
  if (callerProfileError || !callerProfile) return json({ error: 'No profile for this account' }, 403)
  if (!callerProfile.is_active || callerProfile.role !== 'ADMIN') {
    return json({ error: 'Not authorized to reset staff passwords' }, 403)
  }

  let body: { user_id?: string; password?: string }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  const targetUserId = body.user_id?.trim()
  const password = body.password

  if (!targetUserId || typeof password !== 'string') {
    return json({ error: 'user_id and password are required' }, 400)
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` }, 400)
  }

  // Tenancy check: an ADMIN may only reset passwords for staff in their own
  // restaurant, same scoping create-staff relies on when it inserts the new
  // profile under callerProfile.restaurant_id.
  const { data: targetProfile, error: targetProfileError } = await admin
    .from('profiles')
    .select('id, restaurant_id')
    .eq('id', targetUserId)
    .single()
  if (targetProfileError || !targetProfile) return json({ error: 'Staff member not found' }, 404)
  if (targetProfile.restaurant_id !== callerProfile.restaurant_id) {
    return json({ error: 'Not authorized to reset this staff member\'s password' }, 403)
  }

  const { error: updateError } = await admin.auth.admin.updateUserById(targetUserId, { password })
  if (updateError) {
    // updateError.message is a generic Auth error string (e.g. password policy) --
    // never includes the password itself, so it's safe to relay to the client.
    return json({ error: updateError.message }, 400)
  }

  await admin.from('audit_logs').insert({
    restaurant_id: callerProfile.restaurant_id,
    actor_id: callerProfile.id,
    action: 'UPDATE',
    entity_type: 'staff',
    entity_id: targetUserId,
    metadata: { action: 'password_reset' },
  })

  return json({ success: true })
})
