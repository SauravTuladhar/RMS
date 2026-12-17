import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryBuilder } from '../helpers/supabaseMock'

const { fromMock } = vi.hoisted(() => ({ fromMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: fromMock },
}))

describe('settings service', () => {
  afterEach(() => {
    fromMock.mockReset()
  })

  it('getSettings returns the row on success', async () => {
    const { getSettings } = await import('@/services/settings')
    const row = { id: 's1', restaurant_id: 'r1', tax_percent: 5 }
    fromMock.mockReturnValueOnce(createQueryBuilder({ data: row, error: null }))

    const result = await getSettings('r1')

    expect(result).toEqual(row)
    expect(fromMock).toHaveBeenCalledWith('restaurant_settings')
  })

  it('getSettings throws the Supabase error', async () => {
    const { getSettings } = await import('@/services/settings')
    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('not found') }))

    await expect(getSettings('r1')).rejects.toThrow('not found')
  })

  it('updateSettings resolves on success and throws on error', async () => {
    const { updateSettings } = await import('@/services/settings')

    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: null }))
    await expect(updateSettings('s1', { tax_percent: 7 })).resolves.toBeUndefined()

    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('denied') }))
    await expect(updateSettings('s1', { tax_percent: 7 })).rejects.toThrow('denied')
  })

  it('getRestaurant returns the row on success', async () => {
    const { getRestaurant } = await import('@/services/settings')
    const row = { id: 'r1', name: 'Test Restaurant' }
    fromMock.mockReturnValueOnce(createQueryBuilder({ data: row, error: null }))

    const result = await getRestaurant('r1')

    expect(result).toEqual(row)
    expect(fromMock).toHaveBeenCalledWith('restaurants')
  })

  it('updateRestaurant resolves on success and throws on error', async () => {
    const { updateRestaurant } = await import('@/services/settings')

    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: null }))
    await expect(updateRestaurant('r1', { name: 'New Name' })).resolves.toBeUndefined()

    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('denied') }))
    await expect(updateRestaurant('r1', { name: 'New Name' })).rejects.toThrow('denied')
  })
})
