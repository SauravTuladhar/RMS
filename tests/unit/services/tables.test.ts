import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryBuilder } from '../helpers/supabaseMock'

const { fromMock, rpcMock } = vi.hoisted(() => ({ fromMock: vi.fn(), rpcMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: fromMock, rpc: rpcMock },
}))

describe('tables service', () => {
  afterEach(() => {
    fromMock.mockReset()
    rpcMock.mockReset()
  })

  it('listTables returns active tables for the restaurant', async () => {
    const { listTables } = await import('@/services/tables')
    const rows = [{ id: 't1', restaurant_id: 'r1', is_archived: false, table_number: '1' }]
    const builder = createQueryBuilder({ data: rows, error: null })
    fromMock.mockReturnValueOnce(builder)

    const result = await listTables('r1')

    expect(result).toEqual(rows)
    expect(fromMock).toHaveBeenCalledWith('restaurant_tables')
    expect(builder.eq).toHaveBeenCalledWith('restaurant_id', 'r1')
    expect(builder.eq).toHaveBeenCalledWith('is_archived', false)
    expect(builder.order).toHaveBeenCalledWith('table_number')
  })

  it('listTables throws the Supabase error', async () => {
    const { listTables } = await import('@/services/tables')
    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('denied') }))

    await expect(listTables('r1')).rejects.toThrow('denied')
  })

  it('createTable inserts the input and resolves void', async () => {
    const { createTable } = await import('@/services/tables')
    const builder = createQueryBuilder({ data: null, error: null })
    fromMock.mockReturnValueOnce(builder)
    const input = { restaurant_id: 'r1', table_number: '7', capacity: 4 }

    await expect(createTable(input as never)).resolves.toBeUndefined()
    expect(builder.insert).toHaveBeenCalledWith(input)
  })

  it('createTable throws the Supabase error', async () => {
    const { createTable } = await import('@/services/tables')
    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('conflict') }))

    await expect(createTable({} as never)).rejects.toThrow('conflict')
  })

  it('updateTable updates the matching row and resolves void', async () => {
    const { updateTable } = await import('@/services/tables')
    const builder = createQueryBuilder({ data: null, error: null })
    fromMock.mockReturnValueOnce(builder)

    await expect(updateTable('t1', { capacity: 6 })).resolves.toBeUndefined()
    expect(builder.update).toHaveBeenCalledWith({ capacity: 6 })
    expect(builder.eq).toHaveBeenCalledWith('id', 't1')
  })

  it('updateTable throws the Supabase error', async () => {
    const { updateTable } = await import('@/services/tables')
    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('denied') }))

    await expect(updateTable('t1', { capacity: 6 })).rejects.toThrow('denied')
  })

  it('archiveTable sets is_archived true and resolves void', async () => {
    const { archiveTable } = await import('@/services/tables')
    const builder = createQueryBuilder({ data: null, error: null })
    fromMock.mockReturnValueOnce(builder)

    await expect(archiveTable('t1')).resolves.toBeUndefined()
    expect(builder.update).toHaveBeenCalledWith({ is_archived: true })
    expect(builder.eq).toHaveBeenCalledWith('id', 't1')
  })

  it('archiveTable throws the Supabase error', async () => {
    const { archiveTable } = await import('@/services/tables')
    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('denied') }))

    await expect(archiveTable('t1')).rejects.toThrow('denied')
  })

  it('transferOrderTable calls transfer_order_table with renamed args and resolves void', async () => {
    const { transferOrderTable } = await import('@/services/tables')
    rpcMock.mockResolvedValueOnce({ data: null, error: null })

    await expect(transferOrderTable('o1', 't2', 3)).resolves.toBeUndefined()
    expect(rpcMock).toHaveBeenCalledWith('transfer_order_table', {
      p_order_id: 'o1',
      p_to_table_id: 't2',
      p_customer_count: 3,
    })
  })

  it('transferOrderTable throws the Supabase error', async () => {
    const { transferOrderTable } = await import('@/services/tables')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('occupied') })

    await expect(transferOrderTable('o1', 't2', 3)).rejects.toThrow('occupied')
  })

  it('closeTable calls close_table with the renamed table id and resolves void', async () => {
    const { closeTable } = await import('@/services/tables')
    rpcMock.mockResolvedValueOnce({ data: null, error: null })

    await expect(closeTable('t1')).resolves.toBeUndefined()
    expect(rpcMock).toHaveBeenCalledWith('close_table', { p_table_id: 't1' })
  })

  it('closeTable throws the Supabase error', async () => {
    const { closeTable } = await import('@/services/tables')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('has orders') })

    await expect(closeTable('t1')).rejects.toThrow('has orders')
  })

  it('holdOrder calls hold_order_and_release_table with renamed args and resolves void', async () => {
    const { holdOrder } = await import('@/services/tables')
    rpcMock.mockResolvedValueOnce({ data: null, error: null })

    await expect(holdOrder('o1', 30, 'customer stepped out')).resolves.toBeUndefined()
    expect(rpcMock).toHaveBeenCalledWith('hold_order_and_release_table', {
      p_order_id: 'o1',
      p_minutes: 30,
      p_note: 'customer stepped out',
    })
  })

  it('holdOrder throws the Supabase error', async () => {
    const { holdOrder } = await import('@/services/tables')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('invalid order') })

    await expect(holdOrder('o1', 30, null)).rejects.toThrow('invalid order')
  })

  it('resumeHeldOrder calls resume_held_order with renamed args and resolves void', async () => {
    const { resumeHeldOrder } = await import('@/services/tables')
    rpcMock.mockResolvedValueOnce({ data: null, error: null })

    await expect(resumeHeldOrder('o1', 't3', 2)).resolves.toBeUndefined()
    expect(rpcMock).toHaveBeenCalledWith('resume_held_order', {
      p_order_id: 'o1',
      p_table_id: 't3',
      p_customer_count: 2,
    })
  })

  it('resumeHeldOrder throws the Supabase error', async () => {
    const { resumeHeldOrder } = await import('@/services/tables')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('not held') })

    await expect(resumeHeldOrder('o1', 't3', 2)).rejects.toThrow('not held')
  })

  it('forceCloseOrder calls force_close_order with renamed args and resolves void', async () => {
    const { forceCloseOrder } = await import('@/services/tables')
    rpcMock.mockResolvedValueOnce({ data: null, error: null })

    await expect(forceCloseOrder('o1', 'kitchen error')).resolves.toBeUndefined()
    expect(rpcMock).toHaveBeenCalledWith('force_close_order', { p_order_id: 'o1', p_reason: 'kitchen error' })
  })

  it('forceCloseOrder throws the Supabase error', async () => {
    const { forceCloseOrder } = await import('@/services/tables')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('cannot close') })

    await expect(forceCloseOrder('o1', 'kitchen error')).rejects.toThrow('cannot close')
  })

  it('mergeTables calls merge_tables with renamed args and resolves void', async () => {
    const { mergeTables } = await import('@/services/tables')
    rpcMock.mockResolvedValueOnce({ data: null, error: null })

    await expect(mergeTables('o1', 'o2')).resolves.toBeUndefined()
    expect(rpcMock).toHaveBeenCalledWith('merge_tables', {
      p_primary_order_id: 'o1',
      p_secondary_order_id: 'o2',
    })
  })

  it('mergeTables throws the Supabase error', async () => {
    const { mergeTables } = await import('@/services/tables')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('mismatched tables') })

    await expect(mergeTables('o1', 'o2')).rejects.toThrow('mismatched tables')
  })

  it('regenerateTableQr calls regenerate_table_qr_token and returns data', async () => {
    const { regenerateTableQr } = await import('@/services/tables')
    rpcMock.mockResolvedValueOnce({ data: 'new-qr-token', error: null })

    const result = await regenerateTableQr('t1')

    expect(result).toBe('new-qr-token')
    expect(rpcMock).toHaveBeenCalledWith('regenerate_table_qr_token', { p_table_id: 't1' })
  })

  it('regenerateTableQr throws the Supabase error', async () => {
    const { regenerateTableQr } = await import('@/services/tables')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('denied') })

    await expect(regenerateTableQr('t1')).rejects.toThrow('denied')
  })
})
