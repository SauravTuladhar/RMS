import { FunctionsHttpError } from '@supabase/supabase-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryBuilder } from '../helpers/supabaseMock'

const { fromMock, functionsInvokeMock } = vi.hoisted(() => ({
  fromMock: vi.fn(),
  functionsInvokeMock: vi.fn(),
}))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: fromMock, functions: { invoke: functionsInvokeMock } },
}))

describe('staff service', () => {
  afterEach(() => {
    fromMock.mockReset()
    functionsInvokeMock.mockReset()
  })

  describe('listStaff', () => {
    it('returns staff rows on success', async () => {
      const { listStaff } = await import('@/services/staff')
      const rows = [{ id: 's1', full_name: 'Alice' }]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: rows, error: null }))

      const result = await listStaff('r1')

      expect(result).toEqual(rows)
      expect(fromMock).toHaveBeenCalledWith('profiles')
    })

    it('throws on error', async () => {
      const { listStaff } = await import('@/services/staff')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listStaff('r1')).rejects.toThrow('fail')
    })
  })

  describe('updateStaff', () => {
    it('updates the matching row', async () => {
      const { updateStaff } = await import('@/services/staff')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await updateStaff('s1', { is_active: false })

      expect(fromMock).toHaveBeenCalledWith('profiles')
      expect(builder.update).toHaveBeenCalledWith({ is_active: false })
      expect(builder.eq).toHaveBeenCalledWith('id', 's1')
    })

    it('throws on error', async () => {
      const { updateStaff } = await import('@/services/staff')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(updateStaff('s1', { is_active: false })).rejects.toThrow('fail')
    })
  })

  describe('createStaffLogin', () => {
    const input = {
      fullName: 'Jane Doe',
      email: 'jane@example.com',
      phone: null,
      role: 'SERVICE' as const,
    }

    it('returns data on success', async () => {
      const { createStaffLogin } = await import('@/services/staff')
      const data = { id: 'u1', email: 'jane@example.com', temp_password: 'abc123' }
      functionsInvokeMock.mockResolvedValueOnce({ data, error: null })

      const result = await createStaffLogin(input)

      expect(result).toEqual(data)
      expect(functionsInvokeMock).toHaveBeenCalledWith('create-staff', {
        body: { full_name: 'Jane Doe', email: 'jane@example.com', phone: null, role: 'SERVICE' },
      })
    })

    it('throws the message from the FunctionsHttpError response body', async () => {
      const { createStaffLogin } = await import('@/services/staff')
      const error = new FunctionsHttpError({ json: () => Promise.resolve({ error: 'some message' }) })
      functionsInvokeMock.mockResolvedValueOnce({ data: null, error })

      await expect(createStaffLogin(input)).rejects.toThrow('some message')
    })

    it('falls back to error.message when context.json() rejects', async () => {
      const { createStaffLogin } = await import('@/services/staff')
      const error = new FunctionsHttpError({ json: () => Promise.reject(new Error('parse failed')) })
      functionsInvokeMock.mockResolvedValueOnce({ data: null, error })

      await expect(createStaffLogin(input)).rejects.toThrow(error.message)
    })

    it('falls back to error.message when the response body has no error field', async () => {
      const { createStaffLogin } = await import('@/services/staff')
      const error = new FunctionsHttpError({ json: () => Promise.resolve({ some: 'other field' }) })
      functionsInvokeMock.mockResolvedValueOnce({ data: null, error })

      await expect(createStaffLogin(input)).rejects.toThrow(error.message)
    })

    it('rethrows a non-FunctionsHttpError as-is', async () => {
      const { createStaffLogin } = await import('@/services/staff')
      const error = new Error('network down')
      functionsInvokeMock.mockResolvedValueOnce({ data: null, error })

      await expect(createStaffLogin(input)).rejects.toBe(error)
    })

    it('throws "No response from create-staff" when there is no error but data is falsy', async () => {
      const { createStaffLogin } = await import('@/services/staff')
      functionsInvokeMock.mockResolvedValueOnce({ data: null, error: null })

      await expect(createStaffLogin(input)).rejects.toThrow('No response from create-staff')
    })
  })

  describe('resetStaffPassword', () => {
    const input = { userId: 'u1', password: 'new-password-123' }

    it('resolves on success and invokes admin-change-password with the renamed body', async () => {
      const { resetStaffPassword } = await import('@/services/staff')
      functionsInvokeMock.mockResolvedValueOnce({ data: { success: true }, error: null })

      await expect(resetStaffPassword(input)).resolves.toBeUndefined()
      expect(functionsInvokeMock).toHaveBeenCalledWith('admin-change-password', {
        body: { user_id: 'u1', password: 'new-password-123' },
      })
    })

    it('throws the message from the FunctionsHttpError response body', async () => {
      const { resetStaffPassword } = await import('@/services/staff')
      const error = new FunctionsHttpError({ json: () => Promise.resolve({ error: 'not authorized' }) })
      functionsInvokeMock.mockResolvedValueOnce({ data: null, error })

      await expect(resetStaffPassword(input)).rejects.toThrow('not authorized')
    })

    it('falls back to error.message when context.json() rejects', async () => {
      const { resetStaffPassword } = await import('@/services/staff')
      const error = new FunctionsHttpError({ json: () => Promise.reject(new Error('parse failed')) })
      functionsInvokeMock.mockResolvedValueOnce({ data: null, error })

      await expect(resetStaffPassword(input)).rejects.toThrow(error.message)
    })

    it('falls back to error.message when the response body has no error field', async () => {
      const { resetStaffPassword } = await import('@/services/staff')
      const error = new FunctionsHttpError({ json: () => Promise.resolve({ some: 'other field' }) })
      functionsInvokeMock.mockResolvedValueOnce({ data: null, error })

      await expect(resetStaffPassword(input)).rejects.toThrow(error.message)
    })

    it('rethrows a non-FunctionsHttpError as-is', async () => {
      const { resetStaffPassword } = await import('@/services/staff')
      const error = new Error('network down')
      functionsInvokeMock.mockResolvedValueOnce({ data: null, error })

      await expect(resetStaffPassword(input)).rejects.toBe(error)
    })
  })
})
