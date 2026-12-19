import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryBuilder } from '../helpers/supabaseMock'

const { fromMock, rpcMock } = vi.hoisted(() => ({ fromMock: vi.fn(), rpcMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: fromMock, rpc: rpcMock },
}))

describe('billing service', () => {
  afterEach(() => {
    fromMock.mockReset()
    rpcMock.mockReset()
  })

  describe('listBillableOrders', () => {
    it('returns [] and skips the invoices query when there are no billable orders', async () => {
      const { listBillableOrders } = await import('@/services/billing')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      const result = await listBillableOrders('r1')

      expect(result).toEqual([])
      expect(fromMock).toHaveBeenCalledTimes(1)
    })

    it('excludes orders that already have an invoice (mix of invoiced/uninvoiced)', async () => {
      const { listBillableOrders } = await import('@/services/billing')
      const orders = [
        { id: 'o1', order_status: 'BILL_REQUESTED' },
        { id: 'o2', order_status: 'SERVED' },
        { id: 'o3', order_status: 'READY' },
      ]
      const invoices = [{ order_id: 'o2' }]
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: orders, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: invoices, error: null }))

      const result = await listBillableOrders('r1')

      expect(result.map((o) => o.id)).toEqual(['o1', 'o3'])
    })

    it('returns [] when every billable order already has an invoice', async () => {
      const { listBillableOrders } = await import('@/services/billing')
      const orders = [
        { id: 'o1', order_status: 'BILL_REQUESTED' },
        { id: 'o2', order_status: 'SERVED' },
      ]
      const invoices = [{ order_id: 'o1' }, { order_id: 'o2' }]
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: orders, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: invoices, error: null }))

      const result = await listBillableOrders('r1')

      expect(result).toEqual([])
    })

    it('returns every order when none are invoiced', async () => {
      const { listBillableOrders } = await import('@/services/billing')
      const orders = [
        { id: 'o1', order_status: 'BILL_REQUESTED' },
        { id: 'o2', order_status: 'SERVED' },
      ]
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: orders, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      const result = await listBillableOrders('r1')

      expect(result).toEqual(orders)
    })

    it('propagates the orders query error', async () => {
      const { listBillableOrders } = await import('@/services/billing')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('orders failed') }))

      await expect(listBillableOrders('r1')).rejects.toThrow('orders failed')
    })

    it('propagates the invoices query error', async () => {
      const { listBillableOrders } = await import('@/services/billing')
      const orders = [{ id: 'o1', order_status: 'SERVED' }]
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: orders, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('invoices failed') }))

      await expect(listBillableOrders('r1')).rejects.toThrow('invoices failed')
    })
  })

  describe('countPendingInvoices', () => {
    it('returns 0 when there are no billable orders', async () => {
      const { countPendingInvoices } = await import('@/services/billing')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      const result = await countPendingInvoices('r1')

      expect(result).toBe(0)
    })

    it('counts only BILL_REQUESTED orders among a mix of statuses', async () => {
      const { countPendingInvoices } = await import('@/services/billing')
      const orders = [
        { id: 'o1', order_status: 'BILL_REQUESTED' },
        { id: 'o2', order_status: 'SERVED' },
        { id: 'o3', order_status: 'BILL_REQUESTED' },
        { id: 'o4', order_status: 'READY' },
      ]
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: orders, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      const result = await countPendingInvoices('r1')

      expect(result).toBe(2)
    })
  })

  describe('generateInvoice', () => {
    it('calls generate_invoice with p_order_id', async () => {
      const { generateInvoice } = await import('@/services/billing')
      rpcMock.mockResolvedValueOnce({ data: { id: 'inv1' }, error: null })

      const result = await generateInvoice('o1')

      expect(result).toEqual({ id: 'inv1' })
      expect(rpcMock).toHaveBeenCalledWith('generate_invoice', { p_order_id: 'o1' })
    })

    it('propagates the RPC error', async () => {
      const { generateInvoice } = await import('@/services/billing')
      rpcMock.mockResolvedValueOnce({ data: null, error: new Error('fail') })

      await expect(generateInvoice('o1')).rejects.toThrow('fail')
    })
  })

  describe('getInvoiceWithItems', () => {
    it('returns both the invoice and its items when both queries succeed', async () => {
      const { getInvoiceWithItems } = await import('@/services/billing')
      const invoice = { id: 'inv1', order_id: 'o1' }
      const items = [{ id: 'ii1', invoice_id: 'inv1' }]
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: invoice, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: items, error: null }))

      const result = await getInvoiceWithItems('inv1')

      expect(result).toEqual({ invoice, items })
      expect(fromMock).toHaveBeenNthCalledWith(1, 'invoices')
      expect(fromMock).toHaveBeenNthCalledWith(2, 'invoice_items')
    })

    it('propagates an error from the invoice query', async () => {
      const { getInvoiceWithItems } = await import('@/services/billing')
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('invoice failed') }))
        .mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      await expect(getInvoiceWithItems('inv1')).rejects.toThrow('invoice failed')
    })

    it('propagates an error from the items query', async () => {
      const { getInvoiceWithItems } = await import('@/services/billing')
      const invoice = { id: 'inv1', order_id: 'o1' }
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: invoice, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('items failed') }))

      await expect(getInvoiceWithItems('inv1')).rejects.toThrow('items failed')
    })
  })

  describe('getInvoiceForOrder', () => {
    it('returns the invoice row on success', async () => {
      const { getInvoiceForOrder } = await import('@/services/billing')
      const invoice = { id: 'inv1', order_id: 'o1' }
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: invoice, error: null }))

      const result = await getInvoiceForOrder('o1')

      expect(result).toEqual(invoice)
      expect(fromMock).toHaveBeenCalledWith('invoices')
    })

    it('propagates the Supabase error', async () => {
      const { getInvoiceForOrder } = await import('@/services/billing')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(getInvoiceForOrder('o1')).rejects.toThrow('fail')
    })
  })

  describe('listInvoices', () => {
    it('applies from/to filters and returns data', async () => {
      const { listInvoices } = await import('@/services/billing')
      const builder = createQueryBuilder({ data: [{ id: 'inv1' }], error: null })
      fromMock.mockReturnValueOnce(builder)
      const from = new Date('2026-01-01T00:00:00Z')
      const to = new Date('2026-01-31T00:00:00Z')

      const result = await listInvoices('r1', { from, to })

      expect(result).toEqual([{ id: 'inv1' }])
      expect(builder.gte).toHaveBeenCalledWith('created_at', from.toISOString())
      expect(builder.lte).toHaveBeenCalledWith('created_at', to.toISOString())
      expect(builder.limit).toHaveBeenCalledWith(200)
    })

    it('propagates the Supabase error', async () => {
      const { listInvoices } = await import('@/services/billing')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listInvoices('r1')).rejects.toThrow('fail')
    })
  })

  describe('listPayments', () => {
    it('returns payments for an invoice', async () => {
      const { listPayments } = await import('@/services/billing')
      const data = [{ id: 'p1', invoice_id: 'inv1' }]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data, error: null }))

      const result = await listPayments('inv1')

      expect(result).toEqual(data)
      expect(fromMock).toHaveBeenCalledWith('payments')
    })

    it('propagates the Supabase error', async () => {
      const { listPayments } = await import('@/services/billing')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listPayments('inv1')).rejects.toThrow('fail')
    })
  })

  describe('listRecentPayments', () => {
    it('applies the default limit of 10', async () => {
      const { listRecentPayments } = await import('@/services/billing')
      const builder = createQueryBuilder({ data: [], error: null })
      fromMock.mockReturnValueOnce(builder)

      await listRecentPayments('r1')

      expect(builder.limit).toHaveBeenCalledWith(10)
    })

    it('propagates the Supabase error', async () => {
      const { listRecentPayments } = await import('@/services/billing')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listRecentPayments('r1')).rejects.toThrow('fail')
    })
  })

  describe('recordPayment', () => {
    it('calls record_payment with renamed args', async () => {
      const { recordPayment } = await import('@/services/billing')
      rpcMock.mockResolvedValueOnce({ data: { id: 'p1' }, error: null })

      const result = await recordPayment({
        invoiceId: 'inv1',
        amount: 100,
        method: 'CASH',
        referenceNumber: 'REF1',
        notes: 'paid in full',
      })

      expect(result).toEqual({ id: 'p1' })
      expect(rpcMock).toHaveBeenCalledWith(
        'record_payment',
        expect.objectContaining({
          p_invoice_id: 'inv1',
          p_amount: 100,
          p_method: 'CASH',
          p_reference_number: 'REF1',
          p_notes: 'paid in full',
        }),
      )
    })

    it('defaults optional fields to null and propagates the error', async () => {
      const { recordPayment } = await import('@/services/billing')
      rpcMock.mockResolvedValueOnce({ data: null, error: new Error('fail') })

      await expect(recordPayment({ invoiceId: 'inv1', amount: 50, method: 'CARD' })).rejects.toThrow('fail')

      const [, args] = rpcMock.mock.calls[0]
      expect(args.p_reference_number).toBeNull()
      expect(args.p_notes).toBeNull()
    })
  })

  describe('listRefundsForPayments', () => {
    it('returns [] without calling Supabase when given an empty array', async () => {
      const { listRefundsForPayments } = await import('@/services/billing')

      const result = await listRefundsForPayments([])

      expect(result).toEqual([])
      expect(fromMock).not.toHaveBeenCalled()
    })

    it('fetches refunds for the given payment ids', async () => {
      const { listRefundsForPayments } = await import('@/services/billing')
      const data = [{ id: 'ref1', payment_id: 'p1' }]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data, error: null }))

      const result = await listRefundsForPayments(['p1'])

      expect(result).toEqual(data)
    })

    it('propagates the Supabase error', async () => {
      const { listRefundsForPayments } = await import('@/services/billing')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listRefundsForPayments(['p1'])).rejects.toThrow('fail')
    })
  })

  describe('processRefund', () => {
    it('calls process_refund with renamed args', async () => {
      const { processRefund } = await import('@/services/billing')
      rpcMock.mockResolvedValueOnce({ data: { id: 'ref1' }, error: null })

      const result = await processRefund('p1', 25, 'customer complaint')

      expect(result).toEqual({ id: 'ref1' })
      expect(rpcMock).toHaveBeenCalledWith('process_refund', {
        p_payment_id: 'p1',
        p_amount: 25,
        p_reason: 'customer complaint',
      })
    })

    it('propagates the RPC error', async () => {
      const { processRefund } = await import('@/services/billing')
      rpcMock.mockResolvedValueOnce({ data: null, error: new Error('fail') })

      await expect(processRefund('p1', 25, 'reason')).rejects.toThrow('fail')
    })
  })

  describe('listDiscounts', () => {
    it('returns discounts for a restaurant', async () => {
      const { listDiscounts } = await import('@/services/billing')
      const data = [{ id: 'd1', name: 'VIP' }]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data, error: null }))

      const result = await listDiscounts('r1')

      expect(result).toEqual(data)
      expect(fromMock).toHaveBeenCalledWith('discounts')
    })

    it('propagates the Supabase error', async () => {
      const { listDiscounts } = await import('@/services/billing')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listDiscounts('r1')).rejects.toThrow('fail')
    })
  })

  describe('createDiscount', () => {
    it('inserts the discount input', async () => {
      const { createDiscount } = await import('@/services/billing')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)
      const input = { restaurant_id: 'r1', name: 'VIP', type: 'PERCENTAGE' as const, value: 10 }

      await createDiscount(input)

      expect(fromMock).toHaveBeenCalledWith('discounts')
      expect(builder.insert).toHaveBeenCalledWith(input)
    })

    it('propagates the Supabase error', async () => {
      const { createDiscount } = await import('@/services/billing')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(
        createDiscount({ restaurant_id: 'r1', name: 'VIP', type: 'PERCENTAGE', value: 10 }),
      ).rejects.toThrow('fail')
    })
  })

  describe('updateDiscount', () => {
    it('updates the discount by id', async () => {
      const { updateDiscount } = await import('@/services/billing')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await updateDiscount('d1', { is_active: false })

      expect(fromMock).toHaveBeenCalledWith('discounts')
      expect(builder.update).toHaveBeenCalledWith({ is_active: false })
      expect(builder.eq).toHaveBeenCalledWith('id', 'd1')
    })

    it('propagates the Supabase error', async () => {
      const { updateDiscount } = await import('@/services/billing')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(updateDiscount('d1', { is_active: false })).rejects.toThrow('fail')
    })
  })

  describe('listTableHourlyRates', () => {
    it('returns hourly rates for a restaurant, ordered by rate', async () => {
      const { listTableHourlyRates } = await import('@/services/billing')
      const data = [{ id: 'hr1', rate: 100 }, { id: 'hr2', rate: 150 }]
      const builder = createQueryBuilder({ data, error: null })
      fromMock.mockReturnValueOnce(builder)

      const result = await listTableHourlyRates('r1')

      expect(result).toEqual(data)
      expect(fromMock).toHaveBeenCalledWith('table_hourly_rates')
      expect(builder.eq).toHaveBeenCalledWith('restaurant_id', 'r1')
      expect(builder.order).toHaveBeenCalledWith('rate')
    })

    it('propagates the Supabase error', async () => {
      const { listTableHourlyRates } = await import('@/services/billing')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listTableHourlyRates('r1')).rejects.toThrow('fail')
    })
  })

  describe('createTableHourlyRate', () => {
    it('inserts the restaurant id and rate', async () => {
      const { createTableHourlyRate } = await import('@/services/billing')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await createTableHourlyRate('r1', 150)

      expect(fromMock).toHaveBeenCalledWith('table_hourly_rates')
      expect(builder.insert).toHaveBeenCalledWith({ restaurant_id: 'r1', rate: 150 })
    })

    it('propagates the Supabase error', async () => {
      const { createTableHourlyRate } = await import('@/services/billing')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(createTableHourlyRate('r1', 150)).rejects.toThrow('fail')
    })
  })

  describe('deleteTableHourlyRate', () => {
    it('deletes the rate by id', async () => {
      const { deleteTableHourlyRate } = await import('@/services/billing')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await deleteTableHourlyRate('hr1')

      expect(fromMock).toHaveBeenCalledWith('table_hourly_rates')
      expect(builder.delete).toHaveBeenCalled()
      expect(builder.eq).toHaveBeenCalledWith('id', 'hr1')
    })

    it('propagates the Supabase error', async () => {
      const { deleteTableHourlyRate } = await import('@/services/billing')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(deleteTableHourlyRate('hr1')).rejects.toThrow('fail')
    })
  })
})
