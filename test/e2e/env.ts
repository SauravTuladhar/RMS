import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

// Node doesn't auto-load .env; the app's own VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
// live there, and the suite needs them too. Loaded once, values already present in
// process.env (e.g. exported in the shell) win.
function loadDotEnv(path: string) {
  if (!existsSync(path)) return
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    let value = trimmed.slice(eq + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = value
  }
}

loadDotEnv(resolve(import.meta.dirname, '../../.env'))
loadDotEnv(resolve(import.meta.dirname, '../../.env.e2e'))
