import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryBuilder } from '../helpers/supabaseMock'

const { fromMock, rpcMock } = vi.hoisted(() => ({ fromMock: vi.fn(), rpcMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: fromMock, rpc: rpcMock },
}))

describe('customers service', () => {
  afterEach(() => {
    fromMock.mockReset()
    rpcMock.mockReset()
  })

  describe('getCustomerByPhone', () => {
    it('returns null without calling Supabase for an empty phone', async () => {
      const { getCustomerByPhone } = await import('@/services/customers')

      const result = await getCustomerByPhone('r1', '')

      expect(result).toBeNull()
      expect(fromMock).not.toHaveBeenCalled()
    })

    it('returns null without calling Supabase for a whitespace-only phone', async () => {
      const { getCustomerByPhone } = await import('@/services/customers')

      const result = await getCustomerByPhone('r1', '   ')

      expect(result).toBeNull()
      expect(fromMock).not.toHaveBeenCalled()
    })

    it('queries and returns the row for a real phone number', async () => {
      const { getCustomerByPhone } = await import('@/services/customers')
      const row = { id: 'cust1', phone: '5551234567', restaurant_id: 'r1' }
      const builder = createQueryBuilder({ data: row, error: null })
      fromMock.mockReturnValueOnce(builder)

      const result = await getCustomerByPhone('r1', '5551234567')

      expect(result).toEqual(row)
      expect(fromMock).toHaveBeenCalledWith('customers')
      expect(builder.eq).toHaveBeenCalledWith('restaurant_id', 'r1')
      expect(builder.eq).toHaveBeenCalledWith('phone', '5551234567')
    })

    it('trims the phone before querying', async () => {
      const { getCustomerByPhone } = await import('@/services/customers')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await getCustomerByPhone('r1', '  5551234567  ')

      expect(builder.eq).toHaveBeenCalledWith('phone', '5551234567')
    })

    it('throws on error', async () => {
      const { getCustomerByPhone } = await import('@/services/customers')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(getCustomerByPhone('r1', '5551234567')).rejects.toThrow('fail')
    })
  })

  describe('linkOrderCustomer', () => {
    it('calls the link_order_to_customer RPC and returns data', async () => {
      const { linkOrderCustomer } = await import('@/services/customers')
      rpcMock.mockResolvedValueOnce({ data: 'cust1', error: null })

      const result = await linkOrderCustomer('order1', '5551234567', 'Jane')

      expect(result).toBe('cust1')
      expect(rpcMock).toHaveBeenCalledWith('link_order_to_customer', {
        p_order_id: 'order1',
        p_customer_phone: '5551234567',
        p_customer_name: 'Jane',
      })
    })

    it('defaults name to null when omitted', async () => {
      const { linkOrderCustomer } = await import('@/services/customers')
      rpcMock.mockResolvedValueOnce({ data: 'cust1', error: null })

      await linkOrderCustomer('order1', '5551234567')

      expect(rpcMock).toHaveBeenCalledWith('link_order_to_customer', {
        p_order_id: 'order1',
        p_customer_phone: '5551234567',
        p_customer_name: null,
      })
    })

    it('throws on error', async () => {
      const { linkOrderCustomer } = await import('@/services/customers')
      rpcMock.mockResolvedValueOnce({ data: null, error: new Error('fail') })

      await expect(linkOrderCustomer('order1', '5551234567')).rejects.toThrow('fail')
    })
  })

  describe('listCustomers', () => {
    it('skips the .or() filter when no search is passed', async () => {
      const { listCustomers } = await import('@/services/customers')
      const rows = [{ id: 'c1' }]
      const builder = createQueryBuilder({ data: rows, error: null })
      fromMock.mockReturnValueOnce(builder)

      const result = await listCustomers('r1')

      expect(result).toEqual(rows)
      expect(builder.or).not.toHaveBeenCalled()
      expect(builder.eq).toHaveBeenCalledWith('restaurant_id', 'r1')
    })

    it('skips the .or() filter for an empty-string search', async () => {
      const { listCustomers } = await import('@/services/customers')
      const builder = createQueryBuilder({ data: [], error: null })
      fromMock.mockReturnValueOnce(builder)

      await listCustomers('r1', { search: '' })

      expect(builder.or).not.toHaveBeenCalled()
    })

    it('skips the .or() filter for a whitespace-only search', async () => {
      const { listCustomers } = await import('@/services/customers')
      const builder = createQueryBuilder({ data: [], error: null })
      fromMock.mockReturnValueOnce(builder)

      await listCustomers('r1', { search: '   ' })

      expect(builder.or).not.toHaveBeenCalled()
    })

    it('adds the .or() filter for a real search term', async () => {
      const { listCustomers } = await import('@/services/customers')
      const builder = createQueryBuilder({ data: [], error: null })
      fromMock.mockReturnValueOnce(builder)

      await listCustomers('r1', { search: '  Jane  ' })

      expect(builder.or).toHaveBeenCalledWith('name.ilike.%Jane%,phone.ilike.%Jane%')
    })

    it('throws on error', async () => {
      const { listCustomers } = await import('@/services/customers')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listCustomers('r1')).rejects.toThrow('fail')
    })
  })

  describe('getCustomer', () => {
    it('returns the row on success', async () => {
      const { getCustomer } = await import('@/services/customers')
      const row = { id: 'c1', name: 'Jane' }
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: row, error: null }))

      const result = await getCustomer('c1')

      expect(result).toEqual(row)
      expect(fromMock).toHaveBeenCalledWith('customers')
    })

    it('throws on error', async () => {
      const { getCustomer } = await import('@/services/customers')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(getCustomer('c1')).rejects.toThrow('fail')
    })
  })

  describe('updateCustomer', () => {
    it('updates the matching row', async () => {
      const { updateCustomer } = await import('@/services/customers')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await updateCustomer('c1', { name: 'Jane Doe', email: 'jane@example.com' })

      expect(fromMock).toHaveBeenCalledWith('customers')
      expect(builder.update).toHaveBeenCalledWith({ name: 'Jane Doe', email: 'jane@example.com' })
      expect(builder.eq).toHaveBeenCalledWith('id', 'c1')
    })

    it('throws on error', async () => {
      const { updateCustomer } = await import('@/services/customers')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(updateCustomer('c1', { name: 'Jane' })).rejects.toThrow('fail')
    })
  })
})
