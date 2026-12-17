import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryBuilder } from '../helpers/supabaseMock'

const { fromMock, rpcMock } = vi.hoisted(() => ({ fromMock: vi.fn(), rpcMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: fromMock, rpc: rpcMock },
}))

describe('customerRequests service', () => {
  afterEach(() => {
    fromMock.mockReset()
    rpcMock.mockReset()
  })

  it('listPendingCustomerRequests returns pending requests for the restaurant', async () => {
    const { listPendingCustomerRequests } = await import('@/services/customerRequests')
    const rows = [{ id: 'req1', restaurant_id: 'r1', status: 'PENDING', items: [] }]
    const builder = createQueryBuilder({ data: rows, error: null })
    fromMock.mockReturnValueOnce(builder)

    const result = await listPendingCustomerRequests('r1')

    expect(result).toEqual(rows)
    expect(fromMock).toHaveBeenCalledWith('customer_order_requests')
    expect(builder.eq).toHaveBeenCalledWith('restaurant_id', 'r1')
    expect(builder.eq).toHaveBeenCalledWith('status', 'PENDING')
    expect(builder.order).toHaveBeenCalledWith('created_at')
  })

  it('listPendingCustomerRequests throws the Supabase error', async () => {
    const { listPendingCustomerRequests } = await import('@/services/customerRequests')
    fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('denied') }))

    await expect(listPendingCustomerRequests('r1')).rejects.toThrow('denied')
  })

  it('approveCustomerOrderRequest calls approve_customer_order_request and returns data', async () => {
    const { approveCustomerOrderRequest } = await import('@/services/customerRequests')
    rpcMock.mockResolvedValueOnce({ data: { order_id: 'o1' }, error: null })

    const result = await approveCustomerOrderRequest('req1')

    expect(result).toEqual({ order_id: 'o1' })
    expect(rpcMock).toHaveBeenCalledWith('approve_customer_order_request', { p_request_id: 'req1' })
  })

  it('approveCustomerOrderRequest throws the Supabase error', async () => {
    const { approveCustomerOrderRequest } = await import('@/services/customerRequests')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('already processed') })

    await expect(approveCustomerOrderRequest('req1')).rejects.toThrow('already processed')
  })

  it('rejectCustomerOrderRequest calls reject_customer_order_request with the reason and resolves void', async () => {
    const { rejectCustomerOrderRequest } = await import('@/services/customerRequests')
    rpcMock.mockResolvedValueOnce({ data: null, error: null })

    await expect(rejectCustomerOrderRequest('req1', 'out of stock')).resolves.toBeUndefined()
    expect(rpcMock).toHaveBeenCalledWith('reject_customer_order_request', {
      p_request_id: 'req1',
      p_reason: 'out of stock',
    })
  })

  it('rejectCustomerOrderRequest throws the Supabase error', async () => {
    const { rejectCustomerOrderRequest } = await import('@/services/customerRequests')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('already processed') })

    await expect(rejectCustomerOrderRequest('req1', 'out of stock')).rejects.toThrow('already processed')
  })
})
