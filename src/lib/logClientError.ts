import { supabase } from '@/integrations/supabase/client'
import type { Json } from '@/integrations/supabase/types'

/**
 * Best-effort error logging to the client_error_logs table. Never throws --
 * a logging call failing must not mask or replace the original error.
 */
export function logClientError(context: string, error: unknown, extra?: Record<string, Json>) {
  const message = error instanceof Error ? error.message : String(error)
  const stack = error instanceof Error ? error.stack : undefined

  void (async () => {
    try {
      const { error: rpcError } = await supabase.rpc('log_client_error', {
        p_context: context,
        p_message: message,
        p_stack: stack ?? null,
        p_url: typeof window !== 'undefined' ? window.location.href : null,
        p_user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
        p_extra: extra ?? null,
      })
      if (rpcError) console.error('logClientError failed:', rpcError)
    } catch {
      // Swallow -- logging must never throw.
    }
  })()
}
