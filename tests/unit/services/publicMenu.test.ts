import { afterEach, describe, expect, it, vi } from 'vitest'

const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: rpcMock },
}))

describe('publicMenu service', () => {
  afterEach(() => {
    rpcMock.mockReset()
  })

  it('getPublicMenu calls get_public_menu with the renamed restaurant id and returns data', async () => {
    const { getPublicMenu } = await import('@/services/publicMenu')
    const menu = { restaurant_id: 'r1', categories: [] }
    rpcMock.mockResolvedValueOnce({ data: menu, error: null })

    const result = await getPublicMenu('r1')

    expect(result).toEqual(menu)
    expect(rpcMock).toHaveBeenCalledWith('get_public_menu', { p_restaurant_id: 'r1' })
  })

  it('getPublicMenu throws the Supabase error', async () => {
    const { getPublicMenu } = await import('@/services/publicMenu')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('not found') })

    await expect(getPublicMenu('r1')).rejects.toThrow('not found')
  })
})
