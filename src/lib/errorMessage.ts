/**
 * supabase-js only wraps an RPC/query failure in an `Error` instance when
 * `.throwOnError()` is chained (this app never does). Otherwise `error` is a
 * plain parsed-JSON object shaped like `{ code, message, details, hint }` --
 * `error instanceof Error` is false for it, so checking that before reading
 * `.message` silently discards the real database error text.
 */
export function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) return error.message
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { message: unknown }).message
    if (typeof message === 'string' && message) return message
  }
  return fallback
}
