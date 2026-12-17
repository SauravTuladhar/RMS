import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CompleteSetupPage } from '@/features/auth/CompleteSetupPage'

const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }))

const { navigateMock } = vi.hoisted(() => ({ navigateMock: vi.fn() }))

const { toastMock } = vi.hoisted(() => ({
  toastMock: { success: vi.fn(), error: vi.fn() },
}))

const { useAuthMock } = vi.hoisted(() => ({ useAuthMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: rpcMock },
}))

vi.mock('sonner', () => ({ toast: toastMock }))

vi.mock('@/features/auth/useAuth', () => ({ useAuth: useAuthMock }))

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>()
  return {
    ...actual,
    useNavigate: () => navigateMock,
  }
})

function renderCompleteSetupPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <CompleteSetupPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function userWithMetadata(metadata: Record<string, unknown>) {
  return { id: 'user-1', user_metadata: metadata }
}

describe('CompleteSetupPage', () => {
  beforeEach(() => {
    rpcMock.mockImplementation((fn: string) => {
      if (fn === 'get_public_hotel_info') return Promise.resolve({ data: null, error: null })
      return Promise.resolve({ data: null, error: null })
    })
    useAuthMock.mockReturnValue({ user: null, signOut: vi.fn() })
  })

  afterEach(() => {
    cleanup()
    rpcMock.mockReset()
    navigateMock.mockReset()
    toastMock.success.mockReset()
    toastMock.error.mockReset()
    useAuthMock.mockReset()
  })

  it('auto-calls create_restaurant_and_admin from pending metadata with no user interaction', async () => {
    useAuthMock.mockReturnValue({
      user: userWithMetadata({
        pending_restaurant_name: 'Auto Restaurant',
        pending_full_name: 'Auto Admin',
        pending_phone: '555-1234',
        pending_signup_code: 'AUTO-CODE',
      }),
      signOut: vi.fn(),
    })

    renderCompleteSetupPage()

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith('create_restaurant_and_admin', {
        p_restaurant_name: 'Auto Restaurant',
        p_full_name: 'Auto Admin',
        p_phone: '555-1234',
        p_signup_code: 'AUTO-CODE',
      })
    })
  })

  it('falls back to the manual form when pending_signup_code is missing, and submits the typed code', async () => {
    useAuthMock.mockReturnValue({
      user: userWithMetadata({
        pending_restaurant_name: 'Manual Restaurant',
        pending_full_name: 'Manual Admin',
        pending_phone: '555-5678',
        // pending_signup_code intentionally omitted
      }),
      signOut: vi.fn(),
    })

    renderCompleteSetupPage()

    await waitFor(() => {
      expect(screen.getByLabelText('Registration code')).toBeInTheDocument()
    })
    expect(rpcMock).not.toHaveBeenCalledWith('create_restaurant_and_admin', expect.anything())

    fireEvent.change(screen.getByLabelText('Restaurant name'), { target: { value: 'Typed Restaurant' } })
    fireEvent.change(screen.getByLabelText('Registration code'), { target: { value: 'TYPED-CODE' } })
    fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Typed Admin' } })
    fireEvent.click(screen.getByRole('button', { name: /create restaurant/i }))

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith('create_restaurant_and_admin', {
        p_restaurant_name: 'Typed Restaurant',
        p_full_name: 'Typed Admin',
        p_phone: null,
        p_signup_code: 'TYPED-CODE',
      })
    })
  })
})
