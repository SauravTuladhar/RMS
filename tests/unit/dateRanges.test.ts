import { endOfDay, startOfDay, subDays } from 'date-fns'
import { describe, expect, it } from 'vitest'
import { resolveDateRange } from '@/lib/dateRanges'

describe('resolveDateRange', () => {
  it('resolves "today" to the start and end of the current day', () => {
    const { from, to } = resolveDateRange('today')
    const now = new Date()
    expect(from).toEqual(startOfDay(now))
    expect(to).toEqual(endOfDay(now))
  })

  it('resolves "yesterday" to the start and end of the previous day', () => {
    const { from, to } = resolveDateRange('yesterday')
    const yesterday = subDays(new Date(), 1)
    expect(from).toEqual(startOfDay(yesterday))
    expect(to).toEqual(endOfDay(yesterday))
  })

  it('resolves "last7" to a 7-day window ending today', () => {
    const { from, to } = resolveDateRange('last7')
    expect(from).toEqual(startOfDay(subDays(new Date(), 6)))
    expect(to).toEqual(endOfDay(new Date()))
  })

  it('resolves "custom" using the provided from/to strings', () => {
    const { from, to } = resolveDateRange('custom', { from: '2026-01-01', to: '2026-01-05' })
    expect(from).toEqual(startOfDay(new Date('2026-01-01')))
    expect(to).toEqual(endOfDay(new Date('2026-01-05')))
  })

  it('falls back to today when "custom" has no range provided', () => {
    const { from, to } = resolveDateRange('custom')
    const now = new Date()
    expect(from).toEqual(startOfDay(now))
    expect(to).toEqual(endOfDay(now))
  })
})
