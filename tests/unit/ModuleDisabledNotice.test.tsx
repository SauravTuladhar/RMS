import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { ModuleDisabledNotice } from '@/components/common/ModuleDisabledNotice'

describe('ModuleDisabledNotice', () => {
  afterEach(() => {
    cleanup()
  })

  it('renders hotel-specific copy for module="hotel"', () => {
    render(<ModuleDisabledNotice module="hotel" />)

    expect(screen.getByText('Hotel features are turned off')).toBeInTheDocument()
  })

  it('renders restaurant-specific copy for module="restaurant"', () => {
    render(<ModuleDisabledNotice module="restaurant" />)

    expect(screen.getByText('Restaurant features are turned off')).toBeInTheDocument()
  })

  it('always shows the same guidance description regardless of module', () => {
    const { rerender } = render(<ModuleDisabledNotice module="hotel" />)
    expect(
      screen.getByText("This feature isn't available for your restaurant. Ask your admin to enable it in Settings."),
    ).toBeInTheDocument()

    rerender(<ModuleDisabledNotice module="restaurant" />)
    expect(
      screen.getByText("This feature isn't available for your restaurant. Ask your admin to enable it in Settings."),
    ).toBeInTheDocument()
  })
})
