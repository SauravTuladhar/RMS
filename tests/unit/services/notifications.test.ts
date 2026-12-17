import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryBuilder } from '../helpers/supabaseMock'

const { fromMock } = vi.hoisted(() => ({ fromMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: fromMock },
}))

describe('notifications service', () => {
  afterEach(() => {
    fromMock.mockReset()
  })

  it('listNotifications returns notifications for the restaurant/user/role', async () => {
    const { listNotifications } = await import('@/services/notifications')
    const rows = [{ id: 'n1', restaurant_id: 'r1', recipient_role: 'ADMIN' }]
    const builder = createQueryBuilder({ data: rows, error: null })
    fromMock.mockReturnValueOnce(builder)

    const result = await listNotifications('r1', 'u1', 'ADMIN')

    expect(result).toEqual(rows)
    expect(fromMock).toHaveBeenCalledWith('notifications')
    expect(builder.eq).toHaveBeenCalledWith('restaurant_id', 'r1')
    expect(builder.or).toHaveBeenCalledWith('recipient_id.eq.u1,recipient_role.eq.ADMIN')
    expect(builder.order).toHaveBeenCalledWith('created_at', { ascending: false })
    expect(builder.limit).toHaveBeenCalledWith(50)
  })

  it('listNotifications throws the Supabase error', async () => {
    const { listNotifications } = await import('@/services/notifications')
    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('denied') }))

    await expect(listNotifications('r1', 'u1', 'ADMIN')).rejects.toThrow('denied')
  })

  it('markNotificationRead resolves void on success', async () => {
    const { markNotificationRead } = await import('@/services/notifications')
    const builder = createQueryBuilder({ data: null, error: null })
    fromMock.mockReturnValueOnce(builder)

    await expect(markNotificationRead('n1')).resolves.toBeUndefined()
    expect(builder.update).toHaveBeenCalledWith({ is_read: true })
    expect(builder.eq).toHaveBeenCalledWith('id', 'n1')
  })

  it('markNotificationRead throws the Supabase error', async () => {
    const { markNotificationRead } = await import('@/services/notifications')
    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('denied') }))

    await expect(markNotificationRead('n1')).rejects.toThrow('denied')
  })
})
