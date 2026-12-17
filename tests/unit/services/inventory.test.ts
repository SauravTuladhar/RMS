import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryBuilder } from '../helpers/supabaseMock'

const { fromMock, rpcMock } = vi.hoisted(() => ({ fromMock: vi.fn(), rpcMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: fromMock, rpc: rpcMock },
}))

describe('inventory service', () => {
  afterEach(() => {
    fromMock.mockReset()
    rpcMock.mockReset()
  })

  describe('listIngredients', () => {
    it('returns ingredients on success', async () => {
      const { listIngredients } = await import('@/services/inventory')
      const rows = [{ id: 'i1', name: 'Flour' }]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: rows, error: null }))

      const result = await listIngredients('r1')

      expect(result).toEqual(rows)
      expect(fromMock).toHaveBeenCalledWith('inventory_ingredients')
    })

    it('throws on error', async () => {
      const { listIngredients } = await import('@/services/inventory')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listIngredients('r1')).rejects.toThrow('fail')
    })
  })

  describe('createIngredient', () => {
    it('inserts into inventory_ingredients', async () => {
      const { createIngredient } = await import('@/services/inventory')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      const input = { restaurant_id: 'r1', name: 'Flour', unit: 'kg' } as never
      await createIngredient(input)

      expect(fromMock).toHaveBeenCalledWith('inventory_ingredients')
      expect(builder.insert).toHaveBeenCalledWith(input)
    })

    it('throws on error', async () => {
      const { createIngredient } = await import('@/services/inventory')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(createIngredient({ restaurant_id: 'r1', name: 'Flour' } as never)).rejects.toThrow('fail')
    })
  })

  describe('updateIngredient', () => {
    it('updates the matching row', async () => {
      const { updateIngredient } = await import('@/services/inventory')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await updateIngredient('i1', { name: 'Sugar' })

      expect(fromMock).toHaveBeenCalledWith('inventory_ingredients')
      expect(builder.update).toHaveBeenCalledWith({ name: 'Sugar' })
      expect(builder.eq).toHaveBeenCalledWith('id', 'i1')
    })

    it('throws on error', async () => {
      const { updateIngredient } = await import('@/services/inventory')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(updateIngredient('i1', { name: 'Sugar' })).rejects.toThrow('fail')
    })
  })

  describe('listSuppliers', () => {
    it('returns suppliers on success', async () => {
      const { listSuppliers } = await import('@/services/inventory')
      const rows = [{ id: 'sup1', name: 'Acme' }]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: rows, error: null }))

      const result = await listSuppliers('r1')

      expect(result).toEqual(rows)
      expect(fromMock).toHaveBeenCalledWith('suppliers')
    })

    it('throws on error', async () => {
      const { listSuppliers } = await import('@/services/inventory')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listSuppliers('r1')).rejects.toThrow('fail')
    })
  })

  describe('createSupplier', () => {
    it('inserts into suppliers', async () => {
      const { createSupplier } = await import('@/services/inventory')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      const input = { restaurant_id: 'r1', name: 'Acme' } as never
      await createSupplier(input)

      expect(fromMock).toHaveBeenCalledWith('suppliers')
      expect(builder.insert).toHaveBeenCalledWith(input)
    })

    it('throws on error', async () => {
      const { createSupplier } = await import('@/services/inventory')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(createSupplier({ restaurant_id: 'r1', name: 'Acme' } as never)).rejects.toThrow('fail')
    })
  })

  describe('updateSupplier', () => {
    it('updates the matching row', async () => {
      const { updateSupplier } = await import('@/services/inventory')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await updateSupplier('sup1', { name: 'Acme Co' })

      expect(fromMock).toHaveBeenCalledWith('suppliers')
      expect(builder.update).toHaveBeenCalledWith({ name: 'Acme Co' })
      expect(builder.eq).toHaveBeenCalledWith('id', 'sup1')
    })

    it('throws on error', async () => {
      const { updateSupplier } = await import('@/services/inventory')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(updateSupplier('sup1', { name: 'Acme Co' })).rejects.toThrow('fail')
    })
  })

  describe('listPurchases', () => {
    it('returns purchases on success', async () => {
      const { listPurchases } = await import('@/services/inventory')
      const rows = [{ id: 'p1', purchase_date: '2026-01-01' }]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: rows, error: null }))

      const result = await listPurchases('r1')

      expect(result).toEqual(rows)
      expect(fromMock).toHaveBeenCalledWith('purchases')
    })

    it('throws on error', async () => {
      const { listPurchases } = await import('@/services/inventory')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listPurchases('r1')).rejects.toThrow('fail')
    })
  })

  describe('recordPurchase', () => {
    it('calls the record_purchase RPC with renamed p_ args', async () => {
      const { recordPurchase } = await import('@/services/inventory')
      rpcMock.mockResolvedValueOnce({ data: null, error: null })

      const input = {
        ingredientId: 'ing1',
        supplierId: 'sup1',
        quantity: 10,
        unitCost: 2.5,
        purchaseDate: '2026-01-01',
        invoiceReference: 'INV-1',
      }
      await recordPurchase(input)

      expect(rpcMock).toHaveBeenCalledWith('record_purchase', {
        p_ingredient_id: 'ing1',
        p_supplier_id: 'sup1',
        p_quantity: 10,
        p_unit_cost: 2.5,
        p_purchase_date: '2026-01-01',
        p_invoice_reference: 'INV-1',
      })
    })

    it('throws on error', async () => {
      const { recordPurchase } = await import('@/services/inventory')
      rpcMock.mockResolvedValueOnce({ data: null, error: new Error('fail') })

      await expect(
        recordPurchase({
          ingredientId: 'ing1',
          supplierId: null,
          quantity: 10,
          unitCost: 2.5,
          purchaseDate: '2026-01-01',
          invoiceReference: null,
        }),
      ).rejects.toThrow('fail')
    })
  })

  describe('listRecipesForItem', () => {
    it('returns recipes on success', async () => {
      const { listRecipesForItem } = await import('@/services/inventory')
      const rows = [{ id: 'r1', menu_item_id: 'item1' }]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: rows, error: null }))

      const result = await listRecipesForItem('item1')

      expect(result).toEqual(rows)
      expect(fromMock).toHaveBeenCalledWith('recipes')
    })

    it('throws on error', async () => {
      const { listRecipesForItem } = await import('@/services/inventory')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(listRecipesForItem('item1')).rejects.toThrow('fail')
    })
  })

  describe('upsertRecipe', () => {
    const input = { menu_item_id: 'item1', ingredient_id: 'ing1', quantity_required: 3 } as never

    it('updates only when an existing recipe row is found', async () => {
      const { upsertRecipe } = await import('@/services/inventory')
      const findBuilder = createQueryBuilder({ data: { id: 'rec1' }, error: null })
      const updateBuilder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(findBuilder).mockReturnValueOnce(updateBuilder)

      await upsertRecipe(input)

      expect(fromMock).toHaveBeenCalledTimes(2)
      expect(updateBuilder.update).toHaveBeenCalledWith({ quantity_required: 3 })
      expect(updateBuilder.eq).toHaveBeenCalledWith('id', 'rec1')
      expect(updateBuilder.insert).not.toHaveBeenCalled()
    })

    it('inserts when no existing recipe row is found', async () => {
      const { upsertRecipe } = await import('@/services/inventory')
      const findBuilder = createQueryBuilder({ data: null, error: null })
      const insertBuilder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(findBuilder).mockReturnValueOnce(insertBuilder)

      await upsertRecipe(input)

      expect(fromMock).toHaveBeenCalledTimes(2)
      expect(insertBuilder.insert).toHaveBeenCalledWith(input)
      expect(insertBuilder.update).not.toHaveBeenCalled()
    })

    it('throws when the lookup errors, without attempting either write', async () => {
      const { upsertRecipe } = await import('@/services/inventory')
      const findBuilder = createQueryBuilder({ data: null, error: new Error('lookup failed') })
      fromMock.mockReturnValueOnce(findBuilder)

      await expect(upsertRecipe(input)).rejects.toThrow('lookup failed')
      expect(fromMock).toHaveBeenCalledTimes(1)
    })
  })

  describe('deleteRecipe', () => {
    it('deletes the matching row', async () => {
      const { deleteRecipe } = await import('@/services/inventory')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await deleteRecipe('rec1')

      expect(fromMock).toHaveBeenCalledWith('recipes')
      expect(builder.delete).toHaveBeenCalled()
      expect(builder.eq).toHaveBeenCalledWith('id', 'rec1')
    })

    it('throws on error', async () => {
      const { deleteRecipe } = await import('@/services/inventory')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(deleteRecipe('rec1')).rejects.toThrow('fail')
    })
  })
})
