import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryBuilder } from '../helpers/supabaseMock'

const { fromMock } = vi.hoisted(() => ({ fromMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: fromMock },
}))

describe('audit service', () => {
  afterEach(() => {
    fromMock.mockReset()
  })

  it('listAuditLogs returns logs with no filters applied', async () => {
    const { listAuditLogs } = await import('@/services/audit')
    const rows = [{ id: 'a1', restaurant_id: 'r1', entity_type: 'ORDER' }]
    const builder = createQueryBuilder({ data: rows, error: null })
    fromMock.mockReturnValueOnce(builder)

    const result = await listAuditLogs('r1')

    expect(result).toEqual(rows)
    expect(fromMock).toHaveBeenCalledWith('audit_logs')
    expect(builder.eq).toHaveBeenCalledWith('restaurant_id', 'r1')
    expect(builder.gte).not.toHaveBeenCalled()
    expect(builder.lte).not.toHaveBeenCalled()
    expect(builder.eq).not.toHaveBeenCalledWith('entity_type', expect.anything())
    expect(builder.order).toHaveBeenCalledWith('created_at', { ascending: false })
    expect(builder.limit).toHaveBeenCalledWith(200)
  })

  it('listAuditLogs applies the from filter via gte', async () => {
    const { listAuditLogs } = await import('@/services/audit')
    const builder = createQueryBuilder({ data: [], error: null })
    fromMock.mockReturnValueOnce(builder)
    const from = new Date('2026-01-01T00:00:00.000Z')

    await listAuditLogs('r1', { from })

    expect(builder.gte).toHaveBeenCalledWith('created_at', from.toISOString())
    expect(builder.lte).not.toHaveBeenCalled()
  })

  it('listAuditLogs applies the to filter via lte', async () => {
    const { listAuditLogs } = await import('@/services/audit')
    const builder = createQueryBuilder({ data: [], error: null })
    fromMock.mockReturnValueOnce(builder)
    const to = new Date('2026-02-01T00:00:00.000Z')

    await listAuditLogs('r1', { to })

    expect(builder.lte).toHaveBeenCalledWith('created_at', to.toISOString())
    expect(builder.gte).not.toHaveBeenCalled()
  })

  it('listAuditLogs applies the entityType filter via eq', async () => {
    const { listAuditLogs } = await import('@/services/audit')
    const builder = createQueryBuilder({ data: [], error: null })
    fromMock.mockReturnValueOnce(builder)

    await listAuditLogs('r1', { entityType: 'ORDER' })

    expect(builder.eq).toHaveBeenCalledWith('restaurant_id', 'r1')
    expect(builder.eq).toHaveBeenCalledWith('entity_type', 'ORDER')
  })

  it('listAuditLogs throws the Supabase error', async () => {
    const { listAuditLogs } = await import('@/services/audit')
    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('denied') }))

    await expect(listAuditLogs('r1')).rejects.toThrow('denied')
  })
})
