import { afterEach, describe, expect, it, vi } from 'vitest'

const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: rpcMock },
}))

describe('customerOrdering service', () => {
  afterEach(() => {
    rpcMock.mockReset()
  })

  it('resolveTableByQr calls resolve_table_by_qr with renamed args and returns data', async () => {
    const { resolveTableByQr } = await import('@/services/customerOrdering')
    const resolved = {
      restaurant_id: 'r1',
      restaurant_name: 'Test',
      table_id: 't1',
      table_number: '5',
      capacity: 4,
      status: 'AVAILABLE',
    }
    rpcMock.mockResolvedValueOnce({ data: resolved, error: null })

    const result = await resolveTableByQr('t1', 'qr-token')

    expect(result).toEqual(resolved)
    expect(rpcMock).toHaveBeenCalledWith('resolve_table_by_qr', { p_table_id: 't1', p_qr_token: 'qr-token' })
  })

  it('resolveTableByQr throws the Supabase error', async () => {
    const { resolveTableByQr } = await import('@/services/customerOrdering')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('invalid qr') })

    await expect(resolveTableByQr('t1', 'qr-token')).rejects.toThrow('invalid qr')
  })

  it('submitCustomerOrderRequest calls submit_customer_order_request with renamed args and returns data', async () => {
    const { submitCustomerOrderRequest } = await import('@/services/customerOrdering')
    const responseData = { request_id: 'req1', request_token: 'tok1' }
    rpcMock.mockResolvedValueOnce({ data: responseData, error: null })

    const input = {
      tableId: 't1',
      qrToken: 'qr-token',
      customerName: 'Jane',
      customerCount: 2,
      customerPhone: '555-1234',
      items: [{ menu_item_id: 'mi1', quantity: 1 }] as unknown as Parameters<
        typeof submitCustomerOrderRequest
      >[0]['items'],
    }

    const result = await submitCustomerOrderRequest(input)

    expect(result).toEqual(responseData)
    expect(rpcMock).toHaveBeenCalledWith('submit_customer_order_request', {
      p_table_id: 't1',
      p_qr_token: 'qr-token',
      p_customer_name: 'Jane',
      p_customer_count: 2,
      p_items: input.items,
      p_customer_phone: '555-1234',
    })
  })

  it('submitCustomerOrderRequest throws the Supabase error', async () => {
    const { submitCustomerOrderRequest } = await import('@/services/customerOrdering')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('rejected') })

    await expect(
      submitCustomerOrderRequest({
        tableId: 't1',
        qrToken: 'qr-token',
        customerName: null,
        customerCount: null,
        customerPhone: null,
        items: [],
      }),
    ).rejects.toThrow('rejected')
  })

  it('getCustomerOrderRequestStatus calls get_customer_order_request_status with renamed args and returns data', async () => {
    const { getCustomerOrderRequestStatus } = await import('@/services/customerOrdering')
    const statusResult = {
      status: 'PENDING',
      rejection_reason: null,
      order_id: null,
      order_status: null,
    }
    rpcMock.mockResolvedValueOnce({ data: statusResult, error: null })

    const result = await getCustomerOrderRequestStatus('req1', 'tok1')

    expect(result).toEqual(statusResult)
    expect(rpcMock).toHaveBeenCalledWith('get_customer_order_request_status', {
      p_request_id: 'req1',
      p_request_token: 'tok1',
    })
  })

  it('getCustomerOrderRequestStatus throws the Supabase error', async () => {
    const { getCustomerOrderRequestStatus } = await import('@/services/customerOrdering')
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('not found') })

    await expect(getCustomerOrderRequestStatus('req1', 'tok1')).rejects.toThrow('not found')
  })
})
