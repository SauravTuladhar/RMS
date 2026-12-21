import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useModuleGuard } from '@/hooks/useModuleGuard'

const { useRestaurantIdMock } = vi.hoisted(() => ({ useRestaurantIdMock: vi.fn() }))
const { useSettingsMock } = vi.hoisted(() => ({ useSettingsMock: vi.fn() }))

vi.mock('@/hooks/useRestaurantId', () => ({ useRestaurantId: useRestaurantIdMock }))
vi.mock('@/hooks/useSettings', () => ({ useSettings: useSettingsMock }))

describe('useModuleGuard', () => {
  afterEach(() => {
    useRestaurantIdMock.mockReset()
    useSettingsMock.mockReset()
  })

  it('queries settings for the current restaurant', () => {
    useRestaurantIdMock.mockReturnValue('r1')
    useSettingsMock.mockReturnValue({ data: { hotel_module_enabled: true, restaurant_module_enabled: true } })

    renderHook(() => useModuleGuard('hotel'))

    expect(useSettingsMock).toHaveBeenCalledWith('r1')
  })

  it('returns hotel_module_enabled for module="hotel"', () => {
    useRestaurantIdMock.mockReturnValue('r1')
    useSettingsMock.mockReturnValue({ data: { hotel_module_enabled: false, restaurant_module_enabled: true } })

    const { result } = renderHook(() => useModuleGuard('hotel'))

    expect(result.current).toBe(false)
  })

  it('returns restaurant_module_enabled for module="restaurant"', () => {
    useRestaurantIdMock.mockReturnValue('r1')
    useSettingsMock.mockReturnValue({ data: { hotel_module_enabled: true, restaurant_module_enabled: false } })

    const { result } = renderHook(() => useModuleGuard('restaurant'))

    expect(result.current).toBe(false)
  })

  it('returns true when the relevant flag is true', () => {
    useRestaurantIdMock.mockReturnValue('r1')
    useSettingsMock.mockReturnValue({ data: { hotel_module_enabled: true, restaurant_module_enabled: true } })

    const { result } = renderHook(() => useModuleGuard('hotel'))

    expect(result.current).toBe(true)
  })

  it('fails open (true) while settings are still loading (data undefined)', () => {
    useRestaurantIdMock.mockReturnValue('r1')
    useSettingsMock.mockReturnValue({ data: undefined, isLoading: true })

    const { result } = renderHook(() => useModuleGuard('hotel'))

    expect(result.current).toBe(true)
  })

  it('defaults to true when settings data is undefined even once loading has finished', () => {
    useRestaurantIdMock.mockReturnValue('r1')
    useSettingsMock.mockReturnValue({ data: undefined, isLoading: false })

    const { result } = renderHook(() => useModuleGuard('restaurant'))

    expect(result.current).toBe(true)
  })
})
