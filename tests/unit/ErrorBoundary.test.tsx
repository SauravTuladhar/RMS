import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErrorBoundary } from '@/components/common/ErrorBoundary'

const { logClientErrorMock } = vi.hoisted(() => ({ logClientErrorMock: vi.fn() }))

vi.mock('@/lib/logClientError', () => ({
  logClientError: logClientErrorMock,
}))

function Bomb(): never {
  throw new Error('kaboom')
}

describe('ErrorBoundary', () => {
  afterEach(() => {
    logClientErrorMock.mockClear()
  })

  it('renders children normally when nothing throws', () => {
    render(
      <ErrorBoundary>
        <div>All good</div>
      </ErrorBoundary>,
    )
    expect(screen.getByText('All good')).toBeInTheDocument()
  })

  it('renders a fallback and logs the error when a child throws', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    )

    expect(screen.getByText('Something went wrong')).toBeInTheDocument()
    expect(logClientErrorMock).toHaveBeenCalledTimes(1)
    expect(logClientErrorMock.mock.calls[0][0]).toBe('error_boundary')
    expect(logClientErrorMock.mock.calls[0][1]).toBeInstanceOf(Error)

    consoleErrorSpy.mockRestore()
  })
})
