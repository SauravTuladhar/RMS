import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useOrderCart } from '@/features/service/useOrderCart'

function baseLine(overrides: Partial<Parameters<ReturnType<typeof useOrderCart>['addLine']>[0]> = {}) {
  return {
    menuItemId: 'item-1',
    name: 'Chicken Momo',
    variantId: null,
    variantName: null,
    unitPrice: 200,
    quantity: 1,
    addonIds: [],
    addonNames: [],
    addonsTotal: 0,
    specialInstructions: null,
    ...overrides,
  }
}

describe('useOrderCart', () => {
  it('starts empty', () => {
    const { result } = renderHook(() => useOrderCart())
    expect(result.current.lines).toHaveLength(0)
    expect(result.current.subtotal).toBe(0)
    expect(result.current.itemCount).toBe(0)
  })

  it('computes subtotal including addons and quantity', () => {
    const { result } = renderHook(() => useOrderCart())
    act(() => {
      result.current.addLine(baseLine({ unitPrice: 200, quantity: 2, addonsTotal: 50 }))
    })
    expect(result.current.subtotal).toBe((200 + 50) * 2)
    expect(result.current.itemCount).toBe(2)
  })

  it('sums subtotal across multiple lines', () => {
    const { result } = renderHook(() => useOrderCart())
    act(() => {
      result.current.addLine(baseLine({ unitPrice: 100, quantity: 1 }))
      result.current.addLine(baseLine({ unitPrice: 300, quantity: 2, addonsTotal: 20 }))
    })
    expect(result.current.subtotal).toBe(100 + (300 + 20) * 2)
    expect(result.current.itemCount).toBe(3)
  })

  it('clamps quantity to a minimum of 1', () => {
    const { result } = renderHook(() => useOrderCart())
    act(() => {
      result.current.addLine(baseLine())
    })
    const key = result.current.lines[0].key
    act(() => {
      result.current.setQuantity(key, 0)
    })
    expect(result.current.lines[0].quantity).toBe(1)
  })

  it('removes a line by key', () => {
    const { result } = renderHook(() => useOrderCart())
    act(() => {
      result.current.addLine(baseLine())
    })
    const key = result.current.lines[0].key
    act(() => {
      result.current.removeLine(key)
    })
    expect(result.current.lines).toHaveLength(0)
  })

  it('clears all lines', () => {
    const { result } = renderHook(() => useOrderCart())
    act(() => {
      result.current.addLine(baseLine())
      result.current.addLine(baseLine())
    })
    act(() => {
      result.current.clear()
    })
    expect(result.current.lines).toHaveLength(0)
    expect(result.current.subtotal).toBe(0)
  })
})
