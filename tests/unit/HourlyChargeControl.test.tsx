import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HourlyChargeControl } from '@/components/common/HourlyChargeControl'

const { listTableHourlyRatesMock } = vi.hoisted(() => ({ listTableHourlyRatesMock: vi.fn() }))
const { applyTableHourlyChargeMock } = vi.hoisted(() => ({ applyTableHourlyChargeMock: vi.fn() }))
const { useRestaurantIdMock } = vi.hoisted(() => ({ useRestaurantIdMock: vi.fn() }))
const { toastMock } = vi.hoisted(() => ({ toastMock: { success: vi.fn(), error: vi.fn() } }))

vi.mock('@/services/billing', () => ({ listTableHourlyRates: listTableHourlyRatesMock }))
vi.mock('@/services/orders', () => ({ applyTableHourlyCharge: applyTableHourlyChargeMock }))
vi.mock('@/hooks/useRestaurantId', () => ({ useRestaurantId: useRestaurantIdMock }))
vi.mock('sonner', () => ({ toast: toastMock }))
vi.mock('@/lib/logClientError', () => ({ logClientError: vi.fn() }))

function renderControl(props: Partial<{ orderId: string; occupiedAt: string; onDone: () => void }> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const onDone = props.onDone ?? vi.fn()
  const utils = render(
    <QueryClientProvider client={queryClient}>
      <HourlyChargeControl
        orderId={props.orderId ?? 'o1'}
        occupiedAt={props.occupiedAt ?? new Date(Date.now() - 2 * 3_600_000).toISOString()}
        onDone={onDone}
      />
    </QueryClientProvider>,
  )
  return { ...utils, onDone }
}

describe('HourlyChargeControl', () => {
  afterEach(() => {
    cleanup()
    listTableHourlyRatesMock.mockReset()
    applyTableHourlyChargeMock.mockReset()
    useRestaurantIdMock.mockReset()
    toastMock.success.mockReset()
    toastMock.error.mockReset()
  })

  it('shows a "no hourly rates configured" message when there are no presets', async () => {
    useRestaurantIdMock.mockReturnValue('r1')
    listTableHourlyRatesMock.mockResolvedValue([])

    renderControl()

    await waitFor(() => {
      expect(screen.getByText(/no hourly rates configured yet/i)).toBeInTheDocument()
    })
    expect(screen.queryByRole('button', { name: /apply hourly charge/i })).not.toBeInTheDocument()
  })

  it('applies the selected preset rate and calls onDone', async () => {
    useRestaurantIdMock.mockReturnValue('r1')
    listTableHourlyRatesMock.mockResolvedValue([{ id: 'hr1', rate: 150 }])
    applyTableHourlyChargeMock.mockResolvedValue(undefined)

    const { onDone } = renderControl({ orderId: 'o1' })

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /apply hourly charge/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('combobox'))
    fireEvent.click(await screen.findByRole('option', { name: /150/ }))
    fireEvent.click(screen.getByRole('button', { name: /apply hourly charge/i }))

    await waitFor(() => {
      expect(applyTableHourlyChargeMock).toHaveBeenCalledWith('o1', 150)
    })
    expect(toastMock.success).toHaveBeenCalled()
    expect(onDone).toHaveBeenCalled()
  })

  it('shows an error toast and does not call onDone when no rate is chosen', async () => {
    useRestaurantIdMock.mockReturnValue('r1')
    listTableHourlyRatesMock.mockResolvedValue([{ id: 'hr1', rate: 150 }])

    const { onDone } = renderControl()

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /apply hourly charge/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: /apply hourly charge/i }))

    await waitFor(() => {
      expect(toastMock.error).toHaveBeenCalledWith('Choose an hourly rate')
    })
    expect(applyTableHourlyChargeMock).not.toHaveBeenCalled()
    expect(onDone).not.toHaveBeenCalled()
  })

  it('shows an error toast when the RPC call fails', async () => {
    useRestaurantIdMock.mockReturnValue('r1')
    listTableHourlyRatesMock.mockResolvedValue([{ id: 'hr1', rate: 150 }])
    applyTableHourlyChargeMock.mockRejectedValue(new Error('rate rejected'))

    const { onDone } = renderControl()

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /apply hourly charge/i })).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('combobox'))
    fireEvent.click(await screen.findByRole('option', { name: /150/ }))
    fireEvent.click(screen.getByRole('button', { name: /apply hourly charge/i }))

    await waitFor(() => {
      expect(toastMock.error).toHaveBeenCalledWith('rate rejected')
    })
    expect(onDone).not.toHaveBeenCalled()
  })
})
