import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryBuilder } from '../helpers/supabaseMock'

const { fromMock } = vi.hoisted(() => ({ fromMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: fromMock },
}))

describe('expenses service', () => {
  afterEach(() => {
    fromMock.mockReset()
  })

  describe('listExpenses', () => {
    it('applies gte/lte with YYYY-MM-DD strings when a range is passed', async () => {
      const { listExpenses } = await import('@/services/expenses')
      const builder = createQueryBuilder({ data: [], error: null })
      fromMock.mockReturnValueOnce(builder)

      const from = new Date('2026-01-05T15:30:00Z')
      const to = new Date('2026-02-10T08:00:00Z')
      await listExpenses('r1', { from, to })

      expect(builder.gte).toHaveBeenCalledWith('expense_date', '2026-01-05')
      expect(builder.lte).toHaveBeenCalledWith('expense_date', '2026-02-10')
    })

    it('never calls gte/lte when no range is passed', async () => {
      const { listExpenses } = await import('@/services/expenses')
      const builder = createQueryBuilder({ data: [], error: null })
      fromMock.mockReturnValueOnce(builder)

      await listExpenses('r1')

      expect(builder.gte).not.toHaveBeenCalled()
      expect(builder.lte).not.toHaveBeenCalled()
    })

    it('returns rows on success', async () => {
      const { listExpenses } = await import('@/services/expenses')
      const rows = [{ id: 'e1', expense_date: '2026-01-01' }]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: rows, error: null }))

      const result = await listExpenses('r1')

      expect(result).toEqual(rows)
      expect(fromMock).toHaveBeenCalledWith('expenses')
    })

    it('throws on error', async () => {
      const { listExpenses } = await import('@/services/expenses')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listExpenses('r1')).rejects.toThrow('fail')
    })
  })

  describe('createExpense', () => {
    it('inserts into expenses', async () => {
      const { createExpense } = await import('@/services/expenses')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      const input = { restaurant_id: 'r1', amount: 50, expense_date: '2026-01-01' } as never
      await createExpense(input)

      expect(fromMock).toHaveBeenCalledWith('expenses')
      expect(builder.insert).toHaveBeenCalledWith(input)
    })

    it('throws on error', async () => {
      const { createExpense } = await import('@/services/expenses')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(createExpense({ restaurant_id: 'r1', amount: 50 } as never)).rejects.toThrow('fail')
    })
  })

  describe('updateExpense', () => {
    it('updates the matching row', async () => {
      const { updateExpense } = await import('@/services/expenses')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await updateExpense('e1', { amount: 75 })

      expect(fromMock).toHaveBeenCalledWith('expenses')
      expect(builder.update).toHaveBeenCalledWith({ amount: 75 })
      expect(builder.eq).toHaveBeenCalledWith('id', 'e1')
    })

    it('throws on error', async () => {
      const { updateExpense } = await import('@/services/expenses')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(updateExpense('e1', { amount: 75 })).rejects.toThrow('fail')
    })
  })

  describe('deleteExpense', () => {
    it('deletes the matching row', async () => {
      const { deleteExpense } = await import('@/services/expenses')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await deleteExpense('e1')

      expect(fromMock).toHaveBeenCalledWith('expenses')
      expect(builder.delete).toHaveBeenCalled()
      expect(builder.eq).toHaveBeenCalledWith('id', 'e1')
    })

    it('throws on error', async () => {
      const { deleteExpense } = await import('@/services/expenses')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(deleteExpense('e1')).rejects.toThrow('fail')
    })
  })

  describe('getRevenueTotal', () => {
    const range = { from: new Date('2026-01-01'), to: new Date('2026-01-31') }

    it('returns 0 for an empty orders array', async () => {
      const { getRevenueTotal } = await import('@/services/expenses')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      const result = await getRevenueTotal('r1', range)

      expect(result).toBe(0)
    })

    it('returns the total for a single order', async () => {
      const { getRevenueTotal } = await import('@/services/expenses')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: [{ total_amount: 42.5 }], error: null }))

      const result = await getRevenueTotal('r1', range)

      expect(result).toBe(42.5)
    })

    it('sums multiple orders with decimal amounts correctly', async () => {
      const { getRevenueTotal } = await import('@/services/expenses')
      const orders = [{ total_amount: 10.1 }, { total_amount: 20.25 }, { total_amount: 5.05 }]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: orders, error: null }))

      const result = await getRevenueTotal('r1', range)

      expect(result).toBeCloseTo(35.4)
    })

    it('throws on error', async () => {
      const { getRevenueTotal } = await import('@/services/expenses')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(getRevenueTotal('r1', range)).rejects.toThrow('fail')
    })
  })
})
