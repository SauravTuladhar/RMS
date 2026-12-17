import { vi } from 'vitest'

export type QueryResult<T = unknown> = { data: T; error: unknown }

/**
 * A chainable stand-in for a Supabase PostgREST query builder
 * (`supabase.from(table).select().eq()...`). Every filter/modifier method
 * returns the same builder so calls can be chained in any order the real
 * client supports, and the builder itself is thenable so an awaited chain
 * that never calls `.single()`/`.maybeSingle()` still resolves to `result`,
 * matching the real builder's behavior.
 */
export function createQueryBuilder<T = unknown>(result: QueryResult<T>) {
  const builder: Record<string, unknown> = {}
  const chainMethods = [
    'select',
    'insert',
    'update',
    'upsert',
    'delete',
    'eq',
    'neq',
    'in',
    'not',
    'or',
    'gte',
    'lte',
    'order',
    'limit',
  ] as const

  for (const method of chainMethods) {
    builder[method] = vi.fn(() => builder)
  }

  builder.single = vi.fn(() => Promise.resolve(result))
  builder.maybeSingle = vi.fn(() => Promise.resolve(result))
  ;(builder as { then: unknown }).then = (
    onFulfilled?: (value: QueryResult<T>) => unknown,
    onRejected?: (reason: unknown) => unknown,
  ) => Promise.resolve(result).then(onFulfilled, onRejected)

  return builder
}
