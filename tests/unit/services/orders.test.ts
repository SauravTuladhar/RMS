import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryBuilder } from '../helpers/supabaseMock'

const { fromMock, rpcMock } = vi.hoisted(() => ({ fromMock: vi.fn(), rpcMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: fromMock, rpc: rpcMock },
}))

describe('orders service', () => {
  afterEach(() => {
    fromMock.mockReset()
    rpcMock.mockReset()
  })

  describe('createOrder', () => {
    it('calls create_order_with_items with renamed p_ args', async () => {
      const { createOrder } = await import('@/services/orders')
      rpcMock.mockResolvedValueOnce({ data: { id: 'o1' }, error: null })

      const result = await createOrder({
        tableId: 't1',
        customerName: 'Alice',
        customerCount: 2,
        orderType: 'DINE_IN',
        items: [{ menu_item_id: 'm1', variant_id: null, quantity: 1, addon_ids: [], special_instructions: null }],
        notes: 'extra spicy',
      })

      expect(result).toEqual({ id: 'o1' })
      expect(rpcMock).toHaveBeenCalledWith(
        'create_order_with_items',
        expect.objectContaining({
          p_table_id: 't1',
          p_customer_name: 'Alice',
          p_customer_count: 2,
          p_order_type: 'DINE_IN',
          p_notes: 'extra spicy',
        }),
      )
      const [, args] = rpcMock.mock.calls[0]
      expect(args.p_items).toHaveLength(1)
      expect(typeof args.p_idempotency_key).toBe('string')
    })

    it('defaults notes to null and propagates the error', async () => {
      const { createOrder } = await import('@/services/orders')
      rpcMock.mockResolvedValueOnce({ data: null, error: new Error('rpc failed') })

      await expect(
        createOrder({
          tableId: null,
          customerName: null,
          customerCount: null,
          orderType: 'TAKEAWAY',
          items: [],
        }),
      ).rejects.toThrow('rpc failed')

      const [, args] = rpcMock.mock.calls[0]
      expect(args.p_notes).toBeNull()
    })
  })

  describe('addOrderBatch', () => {
    it('calls add_order_batch with the order id and items', async () => {
      const { addOrderBatch } = await import('@/services/orders')
      rpcMock.mockResolvedValueOnce({ data: { id: 'b1' }, error: null })

      const items = [{ menu_item_id: 'm1', variant_id: null, quantity: 2, addon_ids: [], special_instructions: null }]
      const result = await addOrderBatch('o1', items)

      expect(result).toEqual({ id: 'b1' })
      expect(rpcMock).toHaveBeenCalledWith(
        'add_order_batch',
        expect.objectContaining({ p_order_id: 'o1', p_items: items }),
      )
    })

    it('propagates the RPC error', async () => {
      const { addOrderBatch } = await import('@/services/orders')
      rpcMock.mockResolvedValueOnce({ data: null, error: new Error('batch failed') })

      await expect(addOrderBatch('o1', [])).rejects.toThrow('batch failed')
    })
  })

  describe('updateOrderItemStatus', () => {
    it('calls update_order_item_status with renamed args', async () => {
      const { updateOrderItemStatus } = await import('@/services/orders')
      rpcMock.mockResolvedValueOnce({ data: null, error: null })

      await updateOrderItemStatus('oi1', 'READY')

      expect(rpcMock).toHaveBeenCalledWith('update_order_item_status', {
        p_order_item_id: 'oi1',
        p_new_status: 'READY',
      })
    })

    it('propagates the RPC error', async () => {
      const { updateOrderItemStatus } = await import('@/services/orders')
      rpcMock.mockResolvedValueOnce({ data: null, error: new Error('denied') })

      await expect(updateOrderItemStatus('oi1', 'READY')).rejects.toThrow('denied')
    })
  })

  describe('requestBill', () => {
    it('calls request_bill with p_order_id', async () => {
      const { requestBill } = await import('@/services/orders')
      rpcMock.mockResolvedValueOnce({ data: null, error: null })

      await requestBill('o1')

      expect(rpcMock).toHaveBeenCalledWith('request_bill', { p_order_id: 'o1' })
    })

    it('propagates the RPC error', async () => {
      const { requestBill } = await import('@/services/orders')
      rpcMock.mockResolvedValueOnce({ data: null, error: new Error('fail') })

      await expect(requestBill('o1')).rejects.toThrow('fail')
    })
  })

  describe('applyDiscount', () => {
    it('calls apply_order_discount with renamed args', async () => {
      const { applyDiscount } = await import('@/services/orders')
      rpcMock.mockResolvedValueOnce({ data: null, error: null })

      await applyDiscount('o1', 'd1')

      expect(rpcMock).toHaveBeenCalledWith('apply_order_discount', { p_order_id: 'o1', p_discount_id: 'd1' })
    })

    it('propagates the RPC error', async () => {
      const { applyDiscount } = await import('@/services/orders')
      rpcMock.mockResolvedValueOnce({ data: null, error: new Error('fail') })

      await expect(applyDiscount('o1', null)).rejects.toThrow('fail')
    })
  })

  describe('applyTableHourlyCharge', () => {
    it('calls apply_table_hourly_charge with renamed args', async () => {
      const { applyTableHourlyCharge } = await import('@/services/orders')
      rpcMock.mockResolvedValueOnce({ data: null, error: null })

      await applyTableHourlyCharge('o1', 150)

      expect(rpcMock).toHaveBeenCalledWith('apply_table_hourly_charge', {
        p_order_id: 'o1',
        p_hourly_rate: 150,
      })
    })

    it('propagates the RPC error', async () => {
      const { applyTableHourlyCharge } = await import('@/services/orders')
      rpcMock.mockResolvedValueOnce({ data: null, error: new Error('fail') })

      await expect(applyTableHourlyCharge('o1', 150)).rejects.toThrow('fail')
    })
  })

  describe('removeTableHourlyCharge', () => {
    it('calls remove_table_hourly_charge with p_order_id', async () => {
      const { removeTableHourlyCharge } = await import('@/services/orders')
      rpcMock.mockResolvedValueOnce({ data: null, error: null })

      await removeTableHourlyCharge('o1')

      expect(rpcMock).toHaveBeenCalledWith('remove_table_hourly_charge', { p_order_id: 'o1' })
    })

    it('propagates the RPC error', async () => {
      const { removeTableHourlyCharge } = await import('@/services/orders')
      rpcMock.mockResolvedValueOnce({ data: null, error: new Error('fail') })

      await expect(removeTableHourlyCharge('o1')).rejects.toThrow('fail')
    })
  })

  describe('cancelOrder', () => {
    it('updates order_status, cancellation_reason, and closed_at', async () => {
      const { cancelOrder } = await import('@/services/orders')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await cancelOrder('o1', 'customer left')

      expect(fromMock).toHaveBeenCalledWith('orders')
      expect(builder.update).toHaveBeenCalledWith(
        expect.objectContaining({ order_status: 'CANCELLED', cancellation_reason: 'customer left' }),
      )
      expect(builder.eq).toHaveBeenCalledWith('id', 'o1')
    })

    it('propagates the Supabase error', async () => {
      const { cancelOrder } = await import('@/services/orders')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('update failed') }))

      await expect(cancelOrder('o1', 'reason')).rejects.toThrow('update failed')
    })
  })

  describe('getOrderWithItems (attachItems via single order)', () => {
    it('joins items to the order and returns items: [] when there are none', async () => {
      const { getOrderWithItems } = await import('@/services/orders')
      const order = { id: 'o1', restaurant_id: 'r1' }
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: order, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      const result = await getOrderWithItems('o1')

      expect(result).toEqual({ id: 'o1', restaurant_id: 'r1', items: [] })
    })

    it('attaches only items belonging to the fetched order', async () => {
      const { getOrderWithItems } = await import('@/services/orders')
      const order = { id: 'o1', restaurant_id: 'r1' }
      const items = [
        { id: 'i1', order_id: 'o1' },
        { id: 'i2', order_id: 'o-other' },
      ]
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: order, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: items, error: null }))

      const result = await getOrderWithItems('o1')

      expect(result.items).toEqual([{ id: 'i1', order_id: 'o1' }])
    })

    it('propagates the error fetching the order', async () => {
      const { getOrderWithItems } = await import('@/services/orders')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('not found') }))

      await expect(getOrderWithItems('o1')).rejects.toThrow('not found')
    })
  })

  describe('listActiveOrdersForWaiter', () => {
    it('joins items per order correctly across multiple orders', async () => {
      const { listActiveOrdersForWaiter } = await import('@/services/orders')
      const orders = [
        { id: 'o1', restaurant_id: 'r1', waiter_id: 'w1' },
        { id: 'o2', restaurant_id: 'r1', waiter_id: 'w1' },
      ]
      const items = [
        { id: 'i1', order_id: 'o1' },
        { id: 'i2', order_id: 'o2' },
        { id: 'i3', order_id: 'o2' },
      ]
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: orders, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: items, error: null }))

      const result = await listActiveOrdersForWaiter('r1', 'w1')

      expect(result).toHaveLength(2)
      expect(result[0].items).toEqual([{ id: 'i1', order_id: 'o1' }])
      expect(result[1].items).toEqual([{ id: 'i2', order_id: 'o2' }, { id: 'i3', order_id: 'o2' }])
    })

    it('returns [] and does not attempt to attach items when there are no orders', async () => {
      const { listActiveOrdersForWaiter } = await import('@/services/orders')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      const result = await listActiveOrdersForWaiter('r1', 'w1')

      expect(result).toEqual([])
      expect(fromMock).toHaveBeenCalledTimes(1)
    })
  })

  describe('listOrderForTable', () => {
    it('returns null and does not issue the items query when there is no active order', async () => {
      const { listOrderForTable } = await import('@/services/orders')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: null }))

      const result = await listOrderForTable('t1')

      expect(result).toBeNull()
      expect(fromMock).toHaveBeenCalledTimes(1)
    })

    it('returns the order with its items attached when an active order exists', async () => {
      const { listOrderForTable } = await import('@/services/orders')
      const order = { id: 'o1', table_id: 't1' }
      const items = [{ id: 'i1', order_id: 'o1' }]
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: order, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: items, error: null }))

      const result = await listOrderForTable('t1')

      expect(result).toEqual({ id: 'o1', table_id: 't1', items })
    })

    it('propagates the Supabase error', async () => {
      const { listOrderForTable } = await import('@/services/orders')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listOrderForTable('t1')).rejects.toThrow('fail')
    })
  })

  describe('listKitchenOrders / listCompletedKitchenOrders', () => {
    it('listKitchenOrders attaches items per order and gives items: [] for orders with none', async () => {
      const { listKitchenOrders } = await import('@/services/orders')
      const orders = [{ id: 'o1' }, { id: 'o2' }]
      const items = [{ id: 'i1', order_id: 'o1' }]
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: orders, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: items, error: null }))

      const result = await listKitchenOrders('r1')

      expect(result[0].items).toEqual([{ id: 'i1', order_id: 'o1' }])
      expect(result[1].items).toEqual([])
    })

    it('listCompletedKitchenOrders returns [] without the items query when there are no orders', async () => {
      const { listCompletedKitchenOrders } = await import('@/services/orders')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      const result = await listCompletedKitchenOrders('r1')

      expect(result).toEqual([])
      expect(fromMock).toHaveBeenCalledTimes(1)
    })
  })

  describe('listOrdersForAdmin', () => {
    it('applies the status filter alone', async () => {
      const { listOrdersForAdmin } = await import('@/services/orders')
      const builder = createQueryBuilder({ data: [{ id: 'o1' }], error: null })
      fromMock.mockReturnValueOnce(builder)

      await listOrdersForAdmin('r1', { status: 'COMPLETED' })

      expect(builder.eq).toHaveBeenCalledWith('order_status', 'COMPLETED')
      expect(builder.gte).not.toHaveBeenCalled()
      expect(builder.lte).not.toHaveBeenCalled()
    })

    it('applies the search filter alone via ilike', async () => {
      const { listOrdersForAdmin } = await import('@/services/orders')
      const builder = createQueryBuilder({ data: [], error: null })
      builder.ilike = vi.fn(() => builder)
      fromMock.mockReturnValueOnce(builder)

      await listOrdersForAdmin('r1', { search: 'ORD-1' })

      expect(builder.ilike).toHaveBeenCalledWith('order_number', '%ORD-1%')
    })

    it('combines orderType, from, and to filters', async () => {
      const { listOrdersForAdmin } = await import('@/services/orders')
      const builder = createQueryBuilder({ data: [], error: null })
      fromMock.mockReturnValueOnce(builder)
      const from = new Date('2026-01-01T00:00:00Z')
      const to = new Date('2026-01-31T00:00:00Z')

      await listOrdersForAdmin('r1', { orderType: 'DINE_IN', from, to })

      expect(builder.eq).toHaveBeenCalledWith('order_type', 'DINE_IN')
      expect(builder.gte).toHaveBeenCalledWith('created_at', from.toISOString())
      expect(builder.lte).toHaveBeenCalledWith('created_at', to.toISOString())
      expect(builder.limit).toHaveBeenCalledWith(200)
    })

    it('propagates the Supabase error', async () => {
      const { listOrdersForAdmin } = await import('@/services/orders')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listOrdersForAdmin('r1')).rejects.toThrow('fail')
    })
  })

  describe('listActiveOrdersForTables', () => {
    it('returns [] without calling Supabase when given an empty array', async () => {
      const { listActiveOrdersForTables } = await import('@/services/orders')

      const result = await listActiveOrdersForTables([])

      expect(result).toEqual([])
      expect(fromMock).not.toHaveBeenCalled()
    })

    it('fetches active orders for the given table ids', async () => {
      const { listActiveOrdersForTables } = await import('@/services/orders')
      const data = [{ id: 'o1', table_id: 't1' }]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data, error: null }))

      const result = await listActiveOrdersForTables(['t1', 't2'])

      expect(result).toEqual(data)
    })

    it('propagates the Supabase error', async () => {
      const { listActiveOrdersForTables } = await import('@/services/orders')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listActiveOrdersForTables(['t1'])).rejects.toThrow('fail')
    })
  })

  describe('listHeldOrders', () => {
    it('returns held orders on success', async () => {
      const { listHeldOrders } = await import('@/services/orders')
      const data = [{ id: 'o1', held_until: '2026-01-01T00:00:00Z' }]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data, error: null }))

      const result = await listHeldOrders('r1')

      expect(result).toEqual(data)
    })

    it('propagates the Supabase error', async () => {
      const { listHeldOrders } = await import('@/services/orders')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listHeldOrders('r1')).rejects.toThrow('fail')
    })
  })

  describe('listOrderStatusHistory', () => {
    it('returns history rows on success', async () => {
      const { listOrderStatusHistory } = await import('@/services/orders')
      const data = [{ id: 'h1', order_id: 'o1' }]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data, error: null }))

      const result = await listOrderStatusHistory('o1')

      expect(result).toEqual(data)
    })

    it('propagates the Supabase error', async () => {
      const { listOrderStatusHistory } = await import('@/services/orders')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listOrderStatusHistory('o1')).rejects.toThrow('fail')
    })
  })

  describe('listOrderItemStatusHistory', () => {
    it('returns [] without calling Supabase when given an empty array', async () => {
      const { listOrderItemStatusHistory } = await import('@/services/orders')

      const result = await listOrderItemStatusHistory([])

      expect(result).toEqual([])
      expect(fromMock).not.toHaveBeenCalled()
    })

    it('fetches history rows for the given order item ids', async () => {
      const { listOrderItemStatusHistory } = await import('@/services/orders')
      const data = [{ id: 'h1', order_item_id: 'oi1' }]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data, error: null }))

      const result = await listOrderItemStatusHistory(['oi1'])

      expect(result).toEqual(data)
    })

    it('propagates the Supabase error', async () => {
      const { listOrderItemStatusHistory } = await import('@/services/orders')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listOrderItemStatusHistory(['oi1'])).rejects.toThrow('fail')
    })
  })
})
