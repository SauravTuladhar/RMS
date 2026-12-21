import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useSettings } from '@/hooks/useSettings'

const { getSettingsMock } = vi.hoisted(() => ({ getSettingsMock: vi.fn() }))

vi.mock('@/services/settings', () => ({ getSettings: getSettingsMock }))

function renderWithClient(restaurantId: string, enabled?: boolean) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return renderHook(() => useSettings(restaurantId, enabled), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  })
}

describe('useSettings', () => {
  afterEach(() => {
    cleanup()
    getSettingsMock.mockReset()
  })

  it('calls getSettings with the given restaurantId and returns its data', async () => {
    const row = { id: 's1', restaurant_id: 'r1', hotel_module_enabled: true, restaurant_module_enabled: true }
    getSettingsMock.mockResolvedValue(row)

    const { result } = renderWithClient('r1')

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(getSettingsMock).toHaveBeenCalledWith('r1')
    expect(result.current.data).toEqual(row)
  })

  it('calls getSettings when enabled is left at its default (true)', async () => {
    getSettingsMock.mockResolvedValue({ id: 's2', restaurant_id: 'r2' })

    renderWithClient('r2')

    await waitFor(() => expect(getSettingsMock).toHaveBeenCalledWith('r2'))
  })

  it('does not call getSettings when enabled is false', () => {
    const { result } = renderWithClient('r3', false)

    expect(getSettingsMock).not.toHaveBeenCalled()
    expect(result.current.fetchStatus).toBe('idle')
    expect(result.current.data).toBeUndefined()
  })
})
