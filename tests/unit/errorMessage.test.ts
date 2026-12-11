import { describe, expect, it } from 'vitest'
import { getErrorMessage } from '@/lib/errorMessage'

describe('getErrorMessage', () => {
  it('reads .message off a real Error instance', () => {
    expect(getErrorMessage(new Error('boom'), 'fallback')).toBe('boom')
  })

  it('reads .message off a plain PostgREST-shaped error object', () => {
    const pgError = { code: '42501', message: 'Cannot transition item from NEW to READY as CHEF', details: '', hint: '' }
    expect(getErrorMessage(pgError, 'fallback')).toBe('Cannot transition item from NEW to READY as CHEF')
  })

  it('falls back when there is no usable message', () => {
    expect(getErrorMessage(null, 'fallback')).toBe('fallback')
    expect(getErrorMessage(undefined, 'fallback')).toBe('fallback')
    expect(getErrorMessage('just a string', 'fallback')).toBe('fallback')
    expect(getErrorMessage({ message: '' }, 'fallback')).toBe('fallback')
    expect(getErrorMessage({ message: 123 }, 'fallback')).toBe('fallback')
  })
})
