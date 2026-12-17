import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SignupPage } from '@/features/auth/SignupPage'

const { signUpMock, rpcMock } = vi.hoisted(() => ({
  signUpMock: vi.fn(),
  rpcMock: vi.fn(),
}))

const { navigateMock } = vi.hoisted(() => ({ navigateMock: vi.fn() }))

const { toastMock } = vi.hoisted(() => ({
  toastMock: { success: vi.fn(), error: vi.fn() },
}))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: { signUp: signUpMock },
    rpc: rpcMock,
  },
}))

vi.mock('sonner', () => ({ toast: toastMock }))

vi.mock('react-router-dom', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router-dom')>()
  return {
    ...actual,
    useNavigate: () => navigateMock,
  }
})

function renderSignupPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <SignupPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function fillValidFields({ code }: { code?: string } = {}) {
  fireEvent.change(screen.getByLabelText('Restaurant name'), { target: { value: 'Test Restaurant' } })
  if (code !== undefined) {
    fireEvent.change(screen.getByLabelText('Registration code'), { target: { value: code } })
  }
  fireEvent.change(screen.getByLabelText('Your name'), { target: { value: 'Jane Doe' } })
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'jane@example.com' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password123' } })
  fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'password123' } })
}

function submit() {
  fireEvent.click(screen.getByRole('button', { name: /create restaurant/i }))
}

describe('SignupPage', () => {
  beforeEach(() => {
    rpcMock.mockImplementation((fn: string) => {
      if (fn === 'get_public_hotel_info') return Promise.resolve({ data: null, error: null })
      return Promise.resolve({ data: null, error: null })
    })
  })

  afterEach(() => {
    cleanup()
    signUpMock.mockReset()
    rpcMock.mockReset()
    navigateMock.mockReset()
    toastMock.success.mockReset()
    toastMock.error.mockReset()
  })

  it('shows "Code is required" and does not call signUp when the code field is left empty', async () => {
    renderSignupPage()

    fillValidFields()
    submit()

    await waitFor(() => {
      expect(screen.getByText('Code is required')).toBeInTheDocument()
    })
    expect(signUpMock).not.toHaveBeenCalled()
  })

  it('calls supabase.auth.signUp with the typed registration code', async () => {
    signUpMock.mockResolvedValueOnce({ data: { session: null, user: {} }, error: null })
    renderSignupPage()

    fillValidFields({ code: 'REG-CODE-1' })
    submit()

    await waitFor(() => {
      expect(signUpMock).toHaveBeenCalledTimes(1)
    })
    expect(signUpMock).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'jane@example.com',
        password: 'password123',
        options: expect.objectContaining({
          data: expect.objectContaining({ pending_signup_code: 'REG-CODE-1' }),
        }),
      }),
    )
  })

  it('calls create_restaurant_and_admin with the typed registration code when signUp returns a session', async () => {
    signUpMock.mockResolvedValueOnce({
      data: { session: { access_token: 'token' }, user: {} },
      error: null,
    })
    renderSignupPage()

    fillValidFields({ code: 'REG-CODE-2' })
    submit()

    await waitFor(() => {
      expect(rpcMock).toHaveBeenCalledWith(
        'create_restaurant_and_admin',
        expect.objectContaining({ p_signup_code: 'REG-CODE-2' }),
      )
    })
  })
})
