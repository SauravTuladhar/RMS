import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryBuilder } from '../helpers/supabaseMock'
import type { DateRange } from '@/lib/dateRanges'

const { fromMock } = vi.hoisted(() => ({ fromMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: fromMock },
}))

const range: DateRange = { from: new Date('2026-01-01T00:00:00.000Z'), to: new Date('2026-01-31T23:59:59.999Z') }

describe('reports service', () => {
  afterEach(() => {
    fromMock.mockReset()
  })

  describe('getSalesReport', () => {
    it('returns all-zero totals for an empty dataset', async () => {
      const { getSalesReport } = await import('@/services/reports')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      const result = await getSalesReport('r1', range)

      expect(result).toEqual({
        grossSales: 0,
        discounts: 0,
        serviceCharges: 0,
        taxCollected: 0,
        netSales: 0,
        orderCount: 0,
        dailyBreakdown: [],
      })
    })

    it('aggregates totals and groups by day, sorted ascending', async () => {
      const { getSalesReport } = await import('@/services/reports')
      const data = [
        { created_at: '2026-01-02T10:00:00Z', subtotal: 100, discount_amount: 10, service_charge: 5, tax_amount: 8, total_amount: 103 },
        { created_at: '2026-01-01T09:00:00Z', subtotal: 50, discount_amount: 0, service_charge: 2, tax_amount: 4, total_amount: 56 },
        { created_at: '2026-01-02T15:00:00Z', subtotal: 20, discount_amount: 0, service_charge: 1, tax_amount: 2, total_amount: 23 },
      ]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data, error: null }))

      const result = await getSalesReport('r1', range)

      expect(result.grossSales).toBe(170)
      expect(result.discounts).toBe(10)
      expect(result.serviceCharges).toBe(8)
      expect(result.taxCollected).toBe(14)
      expect(result.netSales).toBe(182)
      expect(result.orderCount).toBe(3)
      expect(result.dailyBreakdown).toEqual([
        { date: '2026-01-01', total: 56 },
        { date: '2026-01-02', total: 126 },
      ])
    })

    it('throws the Supabase error', async () => {
      const { getSalesReport } = await import('@/services/reports')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('boom') }))

      await expect(getSalesReport('r1', range)).rejects.toThrow('boom')
    })
  })

  describe('getOrdersReport', () => {
    it('returns zero/null stats for an empty dataset and skips the items query', async () => {
      const { getOrdersReport } = await import('@/services/reports')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      const result = await getOrdersReport('r1', range)

      expect(result).toEqual({
        totalOrders: 0,
        completedOrders: 0,
        cancelledOrders: 0,
        avgOrderValue: 0,
        avgPrepMinutes: null,
      })
      expect(fromMock).toHaveBeenCalledTimes(1)
    })

    it('computes avgOrderValue from completed orders only, and avgPrepMinutes from matched history', async () => {
      const { getOrdersReport } = await import('@/services/reports')
      const orders = [
        { id: 'o1', order_status: 'COMPLETED', total_amount: 100, created_at: '2026-01-01T00:00:00Z' },
        { id: 'o2', order_status: 'COMPLETED', total_amount: 200, created_at: '2026-01-02T00:00:00Z' },
        { id: 'o3', order_status: 'CANCELLED', total_amount: 50, created_at: '2026-01-03T00:00:00Z' },
      ]
      const items = [
        { id: 'i1', created_at: '2026-01-01T00:00:00.000Z' },
        { id: 'i2', created_at: '2026-01-02T00:00:00.000Z' },
        { id: 'i3', created_at: '2026-01-03T00:00:00.000Z' }, // no matching history row
      ]
      const history = [
        { order_item_id: 'i1', changed_at: '2026-01-01T00:10:00.000Z', new_status: 'READY' },
        { order_item_id: 'i2', changed_at: '2026-01-02T00:05:00.000Z', new_status: 'READY' },
        { order_item_id: 'i-missing', changed_at: '2026-01-02T00:05:00.000Z', new_status: 'READY' }, // no matching item
      ]
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: orders, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: items, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: history, error: null }))

      const result = await getOrdersReport('r1', range)

      expect(result.totalOrders).toBe(3)
      expect(result.completedOrders).toBe(2)
      expect(result.cancelledOrders).toBe(1)
      expect(result.avgOrderValue).toBe(150)
      // durations: i1 -> 10 min, i2 -> 5 min; i-missing dropped (no item), i3 dropped (no history)
      expect(result.avgPrepMinutes).toBe(7.5)
      expect(fromMock).toHaveBeenCalledTimes(3)
    })

    it('returns avgPrepMinutes null when there are items but no usable duration data', async () => {
      const { getOrdersReport } = await import('@/services/reports')
      const orders = [{ id: 'o1', order_status: 'COMPLETED', total_amount: 100, created_at: '2026-01-01T00:00:00Z' }]
      const items = [{ id: 'i1', created_at: '2026-01-01T00:00:00.000Z' }]
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: orders, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: items, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      const result = await getOrdersReport('r1', range)

      expect(result.avgPrepMinutes).toBeNull()
    })

    it('propagates an error from the history query', async () => {
      const { getOrdersReport } = await import('@/services/reports')
      const orders = [{ id: 'o1', order_status: 'COMPLETED', total_amount: 100, created_at: '2026-01-01T00:00:00Z' }]
      const items = [{ id: 'i1', created_at: '2026-01-01T00:00:00.000Z' }]
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: orders, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: items, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('history failed') }))

      await expect(getOrdersReport('r1', range)).rejects.toThrow('history failed')
    })
  })

  describe('getProductReport', () => {
    it('returns an empty items list and skips the items query when there are no completed orders', async () => {
      const { getProductReport } = await import('@/services/reports')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      const result = await getProductReport('r1', range)

      expect(result).toEqual({ items: [] })
      expect(fromMock).toHaveBeenCalledTimes(1)
    })

    it('aggregates quantity/revenue by item name including addons, sorted by revenue desc', async () => {
      const { getProductReport } = await import('@/services/reports')
      const orders = [{ id: 'o1' }, { id: 'o2' }]
      const items = [
        { item_name: 'Burger', quantity: 2, unit_price: 10, addons: [{ price: 1 }] }, // 22
        { item_name: 'Burger', quantity: 1, unit_price: 10, addons: [] }, // 10 -> total 32
        { item_name: 'Fries', quantity: 5, unit_price: 3, addons: [] }, // 15
      ]
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: orders, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: items, error: null }))

      const result = await getProductReport('r1', range)

      expect(result.items).toEqual([
        { name: 'Burger', quantity: 3, revenue: 32 },
        { name: 'Fries', quantity: 5, revenue: 15 },
      ])
    })
  })

  describe('getStaffReport', () => {
    it('returns an empty waiters list for an empty dataset and skips the profiles query', async () => {
      const { getStaffReport } = await import('@/services/reports')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      const result = await getStaffReport('r1', range)

      expect(result).toEqual({ waiters: [] })
      expect(fromMock).toHaveBeenCalledTimes(1)
    })

    it('falls back to Unknown when a waiter_id has no matching profile, and sorts by sales desc', async () => {
      const { getStaffReport } = await import('@/services/reports')
      const orders = [
        { waiter_id: 'w1', total_amount: 100 },
        { waiter_id: 'w1', total_amount: 50 },
        { waiter_id: 'w2', total_amount: 300 },
        { waiter_id: null, total_amount: 999 }, // ignored, no waiter_id
      ]
      const profiles = [{ id: 'w1', full_name: 'Alice' }] // w2 missing
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: orders, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: profiles, error: null }))

      const result = await getStaffReport('r1', range)

      expect(result.waiters).toEqual([
        { waiterId: 'w2', name: 'Unknown', orders: 1, sales: 300 },
        { waiterId: 'w1', name: 'Alice', orders: 2, sales: 150 },
      ])
      expect(fromMock).toHaveBeenCalledTimes(2)
    })
  })

  describe('getPaymentReport', () => {
    it('returns an empty byMethod list for an empty dataset', async () => {
      const { getPaymentReport } = await import('@/services/reports')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      const result = await getPaymentReport('r1', range)

      expect(result).toEqual({ byMethod: [] })
    })

    it('aggregates amounts by method', async () => {
      const { getPaymentReport } = await import('@/services/reports')
      const data = [
        { method: 'CASH', amount: 10 },
        { method: 'CARD', amount: 20 },
        { method: 'CASH', amount: 5 },
      ]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data, error: null }))

      const result = await getPaymentReport('r1', range)

      expect(result.byMethod).toEqual(
        expect.arrayContaining([
          { method: 'CASH', total: 15 },
          { method: 'CARD', total: 20 },
        ]),
      )
      expect(result.byMethod).toHaveLength(2)
    })
  })

  describe('getHotelReport', () => {
    it('returns all-zero totals for an empty dataset and skips the rooms query', async () => {
      const { getHotelReport } = await import('@/services/reports')
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: [], error: null })) // bookings
        .mockReturnValueOnce(createQueryBuilder({ data: [], error: null })) // payments

      const result = await getHotelReport('r1', range)

      expect(result.totalBookings).toBe(0)
      expect(result.totalRevenue).toBe(0)
      expect(result.totalNights).toBe(0)
      expect(result.avgBookingValue).toBe(0)
      expect(result.byRoom).toEqual([])
      expect(result.byPaymentMethod).toEqual([])
      expect(result.dailyBreakdown).toEqual([])
      // bookings query + payments query only, rooms query skipped
      expect(fromMock).toHaveBeenCalledTimes(2)
    })

    it('aggregates bookings by room (falling back to Unknown) and payments by method', async () => {
      const { getHotelReport } = await import('@/services/reports')
      const bookings = [
        { room_id: 'rm1', nights: 2, total_amount: 200, check_in: '2026-01-05' },
        { room_id: 'rm1', nights: 1, total_amount: 100, check_in: '2026-01-05' },
        { room_id: 'rm2', nights: 3, total_amount: 500, check_in: '2026-01-06' },
      ]
      const rooms = [{ id: 'rm1', name: 'Room 101' }] // rm2 missing
      const payments = [
        { method: 'CASH', amount: 50 },
        { method: 'CARD', amount: 150 },
      ]
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: bookings, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: rooms, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: payments, error: null }))

      const result = await getHotelReport('r1', range)

      expect(result.totalBookings).toBe(3)
      expect(result.totalRevenue).toBe(800)
      expect(result.totalNights).toBe(6)
      expect(result.avgBookingValue).toBeCloseTo(266.6667, 3)
      expect(result.byRoom).toEqual([
        { roomId: 'rm2', name: 'Unknown', bookings: 1, revenue: 500 },
        { roomId: 'rm1', name: 'Room 101', bookings: 2, revenue: 300 },
      ])
      expect(result.byPaymentMethod).toEqual(
        expect.arrayContaining([
          { method: 'CASH', total: 50 },
          { method: 'CARD', total: 150 },
        ]),
      )
      expect(result.dailyBreakdown).toEqual([
        { date: '2026-01-05', total: 300 },
        { date: '2026-01-06', total: 500 },
      ])
    })
  })

  describe('getCustomerReport', () => {
    it('returns zeros for an empty dataset', async () => {
      const { getCustomerReport } = await import('@/services/reports')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      const result = await getCustomerReport('r1', range)

      expect(result).toEqual({
        totalCustomers: 0,
        repeatCustomers: 0,
        repeatRate: 0,
        newCustomersInRange: 0,
        topCustomers: [],
      })
    })

    it('counts visit_count === 1 as not repeat and === 2 as repeat, and sorts topCustomers by spend desc', async () => {
      const { getCustomerReport } = await import('@/services/reports')
      const customers = [
        { id: 'c1', name: 'One Visit', phone: '1', visit_count: 1, total_spent: 1000, first_seen_at: '2025-06-01T00:00:00Z', last_visit_at: '2025-06-01T00:00:00Z' },
        { id: 'c2', name: 'Two Visits', phone: '2', visit_count: 2, total_spent: 50, first_seen_at: '2026-01-10T00:00:00Z', last_visit_at: '2026-01-10T00:00:00Z' },
        { id: 'c3', name: 'Many Visits', phone: '3', visit_count: 5, total_spent: 500, first_seen_at: '2025-01-01T00:00:00Z', last_visit_at: '2026-01-15T00:00:00Z' },
      ]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: customers, error: null }))

      const result = await getCustomerReport('r1', range)

      expect(result.totalCustomers).toBe(3)
      expect(result.repeatCustomers).toBe(2) // c2, c3 — not c1
      expect(result.repeatRate).toBeCloseTo(2 / 3, 5)
      expect(result.newCustomersInRange).toBe(1) // only c2's first_seen_at falls in range
      expect(result.topCustomers.map((c) => c.id)).toEqual(['c1', 'c3', 'c2'])
    })
  })
})
