import { afterEach, describe, expect, it, vi } from 'vitest'

const { rpcMock } = vi.hoisted(() => ({ rpcMock: vi.fn().mockResolvedValue({ data: null, error: null }) }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: rpcMock },
}))

describe('logClientError', () => {
  afterEach(() => {
    rpcMock.mockClear()
  })

  it('calls the log_client_error RPC with the error message and stack', async () => {
    const { logClientError } = await import('@/lib/logClientError')
    logClientError('TestContext.doThing', new Error('boom'))

    await vi.waitFor(() => expect(rpcMock).toHaveBeenCalledTimes(1))

    const [name, args] = rpcMock.mock.calls[0]
    expect(name).toBe('log_client_error')
    expect(args.p_context).toBe('TestContext.doThing')
    expect(args.p_message).toBe('boom')
    expect(args.p_stack).toContain('Error: boom')
  })

  it('stringifies non-Error values and still sends p_stack as null', async () => {
    const { logClientError } = await import('@/lib/logClientError')
    logClientError('TestContext.doThing', 'just a string')

    await vi.waitFor(() => expect(rpcMock).toHaveBeenCalledTimes(1))

    const [, args] = rpcMock.mock.calls[0]
    expect(args.p_message).toBe('just a string')
    expect(args.p_stack).toBeNull()
  })

  it('never throws, even if the RPC call rejects', async () => {
    rpcMock.mockRejectedValueOnce(new Error('network down'))
    const { logClientError } = await import('@/lib/logClientError')

    expect(() => logClientError('TestContext.doThing', new Error('boom'))).not.toThrow()
    await vi.waitFor(() => expect(rpcMock).toHaveBeenCalledTimes(1))
  })
})
