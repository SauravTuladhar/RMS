// Creates a new staff login (auth.users + profiles row) for the caller's restaurant.
// Must run server-side with the service-role key -- auth.admin.createUser() is not
// reachable from the browser client, and the frontend must never hold that key.
//
// Deploy (manual step, requires `supabase login` / an access token this session doesn't
// have): `supabase functions deploy create-staff`. The service-role key is already
// available to every Edge Function as SUPABASE_SERVICE_ROLE_KEY -- no secret to set.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const CREATABLE_ROLES = ['ADMIN', 'SERVICE', 'RESTRODESK', 'CHEF', 'HOTELDESK']

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

function generateTempPassword() {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return 'Rms-' + Array.from(bytes, (b) => b.toString(36)).join('').slice(0, 14)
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
    return json({ error: 'Not authorized to create staff' }, 403)
  }

  let body: { email?: string; full_name?: string; role?: string; phone?: string | null }
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Invalid JSON body' }, 400)
  }

  const email = body.email?.trim().toLowerCase()
  const fullName = body.full_name?.trim()
  const role = body.role
  const phone = body.phone?.trim() || null

  if (!email || !fullName || !role) {
    return json({ error: 'email, full_name, and role are required' }, 400)
  }
  if (!CREATABLE_ROLES.includes(role)) {
    return json({ error: `role must be one of ${CREATABLE_ROLES.join(', ')}` }, 400)
  }

  if (role !== 'ADMIN') {
    const { data: settings, error: settingsError } = await admin
      .from('restaurant_settings')
      .select('hotel_module_enabled, restaurant_module_enabled')
      .eq('restaurant_id', callerProfile.restaurant_id)
      .single()
    if (settingsError || !settings) return json({ error: 'Could not load restaurant settings' }, 400)
    if (role === 'HOTELDESK' && !settings.hotel_module_enabled) {
      return json({ error: 'Hotel features are disabled for this restaurant' }, 400)
    }
    if (role !== 'HOTELDESK' && !settings.restaurant_module_enabled) {
      return json({ error: 'Restaurant features are disabled for this restaurant' }, 400)
    }
  }

  const tempPassword = generateTempPassword()

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password: tempPassword,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  })
  if (createError || !created.user) {
    return json({ error: createError?.message ?? 'Could not create the login' }, 400)
  }

  const { error: profileError } = await admin.from('profiles').insert({
    id: created.user.id,
    restaurant_id: callerProfile.restaurant_id,
    full_name: fullName,
    email,
    phone,
    role,
  })
  if (profileError) {
    await admin.auth.admin.deleteUser(created.user.id)
    return json({ error: profileError.message }, 400)
  }

  await admin.from('audit_logs').insert({
    restaurant_id: callerProfile.restaurant_id,
    actor_id: callerProfile.id,
    action: 'CREATE',
    entity_type: 'staff',
    entity_id: created.user.id,
    metadata: { email, role },
  })

  return json({ id: created.user.id, email, temp_password: tempPassword })
})
