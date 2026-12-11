import { describe, expect, it } from 'vitest'
import { formatNPR } from '@/lib/currency'

describe('formatNPR', () => {
  it('formats a positive amount with two decimal places', () => {
    expect(formatNPR(1234.5)).toBe('NPR 1,234.50')
  })

  it('treats null and undefined as zero', () => {
    expect(formatNPR(null)).toBe('NPR 0.00')
    expect(formatNPR(undefined)).toBe('NPR 0.00')
  })

  it('formats zero', () => {
    expect(formatNPR(0)).toBe('NPR 0.00')
  })
})
