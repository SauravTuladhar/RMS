import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryBuilder } from '../helpers/supabaseMock'

const { fromMock } = vi.hoisted(() => ({ fromMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: fromMock },
}))

describe('errorLogs service', () => {
  afterEach(() => {
    fromMock.mockReset()
  })

  it('listClientErrorLogs returns the logs and defaults limit to 200', async () => {
    const { listClientErrorLogs } = await import('@/services/errorLogs')
    const rows = [{ id: 'e1', restaurant_id: 'r1' }]
    const builder = createQueryBuilder({ data: rows, error: null })
    fromMock.mockReturnValueOnce(builder)

    const result = await listClientErrorLogs('r1')

    expect(result).toEqual(rows)
    expect(fromMock).toHaveBeenCalledWith('client_error_logs')
    expect(builder.eq).toHaveBeenCalledWith('restaurant_id', 'r1')
    expect(builder.order).toHaveBeenCalledWith('occurred_at', { ascending: false })
    expect(builder.limit).toHaveBeenCalledWith(200)
  })

  it('listClientErrorLogs passes through an explicit limit', async () => {
    const { listClientErrorLogs } = await import('@/services/errorLogs')
    const builder = createQueryBuilder({ data: [], error: null })
    fromMock.mockReturnValueOnce(builder)

    await listClientErrorLogs('r1', 50)

    expect(builder.limit).toHaveBeenCalledWith(50)
  })

  it('listClientErrorLogs throws the Supabase error', async () => {
    const { listClientErrorLogs } = await import('@/services/errorLogs')
    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('denied') }))

    await expect(listClientErrorLogs('r1')).rejects.toThrow('denied')
  })
})
