import './env'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Missing ${name} -- set it in .env or export it before running the E2E suite.`)
  return value
}

export function newAnonClient(): SupabaseClient {
  const url = requireEnv('VITE_SUPABASE_URL')
  const anonKey = requireEnv('VITE_SUPABASE_ANON_KEY')
  return createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
}

export async function signIn(email: string, password: string) {
  const client = newAnonClient()
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error) throw new Error(`Sign-in failed for ${email}: ${error.message}`)
  return { client, userId: data.user.id }
}
