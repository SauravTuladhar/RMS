import { afterEach, describe, expect, it, vi } from 'vitest'
import { createQueryBuilder } from '../helpers/supabaseMock'

const { fromMock } = vi.hoisted(() => ({ fromMock: vi.fn() }))

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: fromMock },
}))

describe('menu service', () => {
  afterEach(() => {
    fromMock.mockReset()
  })

  describe('listCategories', () => {
    it('returns categories on success', async () => {
      const { listCategories } = await import('@/services/menu')
      const rows = [{ id: 'c1', display_order: 1 }]
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: rows, error: null }))

      const result = await listCategories('r1')

      expect(result).toEqual(rows)
      expect(fromMock).toHaveBeenCalledWith('menu_categories')
    })

    it('throws on error', async () => {
      const { listCategories } = await import('@/services/menu')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('nope') }))

      await expect(listCategories('r1')).rejects.toThrow('nope')
    })
  })

  describe('createCategory', () => {
    it('inserts into menu_categories', async () => {
      const { createCategory } = await import('@/services/menu')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      const input = { restaurant_id: 'r1', name: 'Starters', display_order: 0 } as never
      await createCategory(input)

      expect(fromMock).toHaveBeenCalledWith('menu_categories')
      expect(builder.insert).toHaveBeenCalledWith(input)
    })

    it('throws on error', async () => {
      const { createCategory } = await import('@/services/menu')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(createCategory({ restaurant_id: 'r1', name: 'x' } as never)).rejects.toThrow('fail')
    })
  })

  describe('updateCategory', () => {
    it('updates the matching row', async () => {
      const { updateCategory } = await import('@/services/menu')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await updateCategory('c1', { name: 'New' })

      expect(fromMock).toHaveBeenCalledWith('menu_categories')
      expect(builder.update).toHaveBeenCalledWith({ name: 'New' })
      expect(builder.eq).toHaveBeenCalledWith('id', 'c1')
    })

    it('throws on error', async () => {
      const { updateCategory } = await import('@/services/menu')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(updateCategory('c1', { name: 'New' })).rejects.toThrow('fail')
    })
  })

  describe('deleteCategory', () => {
    it('deletes the matching row', async () => {
      const { deleteCategory } = await import('@/services/menu')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await deleteCategory('c1')

      expect(fromMock).toHaveBeenCalledWith('menu_categories')
      expect(builder.delete).toHaveBeenCalled()
      expect(builder.eq).toHaveBeenCalledWith('id', 'c1')
    })

    it('throws on error', async () => {
      const { deleteCategory } = await import('@/services/menu')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(deleteCategory('c1')).rejects.toThrow('fail')
    })
  })

  describe('swapCategoryOrder', () => {
    it('swaps display_order between the two categories', async () => {
      const { swapCategoryOrder } = await import('@/services/menu')
      const builderA = createQueryBuilder({ data: null, error: null })
      const builderB = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builderA).mockReturnValueOnce(builderB)

      const a = { id: 'a1', display_order: 1 }
      const b = { id: 'b1', display_order: 2 }
      await swapCategoryOrder(a, b)

      expect(fromMock).toHaveBeenNthCalledWith(1, 'menu_categories')
      expect(builderA.update).toHaveBeenCalledWith({ display_order: 2 })
      expect(builderA.eq).toHaveBeenCalledWith('id', 'a1')

      expect(fromMock).toHaveBeenNthCalledWith(2, 'menu_categories')
      expect(builderB.update).toHaveBeenCalledWith({ display_order: 1 })
      expect(builderB.eq).toHaveBeenCalledWith('id', 'b1')
    })

    it('throws before the second update when the first update errors', async () => {
      const { swapCategoryOrder } = await import('@/services/menu')
      const builderA = createQueryBuilder({ data: null, error: new Error('first failed') })
      const builderB = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builderA).mockReturnValueOnce(builderB)

      const a = { id: 'a1', display_order: 1 }
      const b = { id: 'b1', display_order: 2 }
      await expect(swapCategoryOrder(a, b)).rejects.toThrow('first failed')

      expect(fromMock).toHaveBeenCalledTimes(1)
      expect(builderB.update).not.toHaveBeenCalled()
    })
  })

  describe('listMenuItemsWithOptions', () => {
    it('returns [] without querying variants/addons when there are no items', async () => {
      const { listMenuItemsWithOptions } = await import('@/services/menu')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      const result = await listMenuItemsWithOptions('r1')

      expect(result).toEqual([])
      expect(fromMock).toHaveBeenCalledTimes(1)
      expect(fromMock).toHaveBeenCalledWith('menu_items')
    })

    it('throws when the items query errors', async () => {
      const { listMenuItemsWithOptions } = await import('@/services/menu')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('items failed') }))

      await expect(listMenuItemsWithOptions('r1')).rejects.toThrow('items failed')
      expect(fromMock).toHaveBeenCalledTimes(1)
    })

    it('joins variants/addons to the matching item only, defaulting to [] when none match', async () => {
      const { listMenuItemsWithOptions } = await import('@/services/menu')
      const items = [
        { id: 'item1', name: 'Pizza' },
        { id: 'item2', name: 'Salad' },
      ]
      const variants = [
        { id: 'v1', menu_item_id: 'item1', display_order: 0 },
        { id: 'v2', menu_item_id: 'item1', display_order: 1 },
      ]
      const addons = [{ id: 'ad1', menu_item_id: 'item2', display_order: 0 }]

      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: items, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: variants, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: addons, error: null }))

      const result = await listMenuItemsWithOptions('r1')

      expect(fromMock).toHaveBeenCalledTimes(3)
      expect(fromMock).toHaveBeenNthCalledWith(1, 'menu_items')
      expect(fromMock).toHaveBeenNthCalledWith(2, 'menu_item_variants')
      expect(fromMock).toHaveBeenNthCalledWith(3, 'menu_item_addons')

      expect(result).toHaveLength(2)
      expect(result[0].variants).toEqual(variants)
      expect(result[0].addons).toEqual([])
      expect(result[1].variants).toEqual([])
      expect(result[1].addons).toEqual(addons)
    })

    it('throws when the variants query errors', async () => {
      const { listMenuItemsWithOptions } = await import('@/services/menu')
      const items = [{ id: 'item1', name: 'Pizza' }]
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: items, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('variants failed') }))
        .mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      await expect(listMenuItemsWithOptions('r1')).rejects.toThrow('variants failed')
    })

    it('throws when the addons query errors', async () => {
      const { listMenuItemsWithOptions } = await import('@/services/menu')
      const items = [{ id: 'item1', name: 'Pizza' }]
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: items, error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('addons failed') }))

      await expect(listMenuItemsWithOptions('r1')).rejects.toThrow('addons failed')
    })
  })

  describe('createMenuItem', () => {
    it('inserts and returns the new id', async () => {
      const { createMenuItem } = await import('@/services/menu')
      const builder = createQueryBuilder({ data: { id: 'new-id' }, error: null })
      fromMock.mockReturnValueOnce(builder)

      const input = { restaurant_id: 'r1', name: 'Pizza', price: 10 } as never
      const result = await createMenuItem(input)

      expect(result).toBe('new-id')
      expect(fromMock).toHaveBeenCalledWith('menu_items')
      expect(builder.insert).toHaveBeenCalledWith(input)
    })

    it('throws on error', async () => {
      const { createMenuItem } = await import('@/services/menu')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(createMenuItem({ restaurant_id: 'r1', name: 'x' } as never)).rejects.toThrow('fail')
    })
  })

  describe('updateMenuItem', () => {
    it('updates the matching row', async () => {
      const { updateMenuItem } = await import('@/services/menu')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await updateMenuItem('item1', { name: 'New name' })

      expect(fromMock).toHaveBeenCalledWith('menu_items')
      expect(builder.update).toHaveBeenCalledWith({ name: 'New name' })
      expect(builder.eq).toHaveBeenCalledWith('id', 'item1')
    })

    it('throws on error', async () => {
      const { updateMenuItem } = await import('@/services/menu')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(updateMenuItem('item1', { name: 'New name' })).rejects.toThrow('fail')
    })
  })

  describe('archiveMenuItem', () => {
    it('sets is_archived true', async () => {
      const { archiveMenuItem } = await import('@/services/menu')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await archiveMenuItem('item1')

      expect(fromMock).toHaveBeenCalledWith('menu_items')
      expect(builder.update).toHaveBeenCalledWith({ is_archived: true })
      expect(builder.eq).toHaveBeenCalledWith('id', 'item1')
    })

    it('throws on error', async () => {
      const { archiveMenuItem } = await import('@/services/menu')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(archiveMenuItem('item1')).rejects.toThrow('fail')
    })
  })

  describe('createVariant', () => {
    it('inserts into menu_item_variants', async () => {
      const { createVariant } = await import('@/services/menu')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      const input = { menu_item_id: 'item1', name: 'Large', price: 5 } as never
      await createVariant(input)

      expect(fromMock).toHaveBeenCalledWith('menu_item_variants')
      expect(builder.insert).toHaveBeenCalledWith(input)
    })

    it('throws on error', async () => {
      const { createVariant } = await import('@/services/menu')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(createVariant({ menu_item_id: 'item1', name: 'Large' } as never)).rejects.toThrow('fail')
    })
  })

  describe('updateVariant', () => {
    it('updates the matching row', async () => {
      const { updateVariant } = await import('@/services/menu')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await updateVariant('v1', { price: 6 })

      expect(fromMock).toHaveBeenCalledWith('menu_item_variants')
      expect(builder.update).toHaveBeenCalledWith({ price: 6 })
      expect(builder.eq).toHaveBeenCalledWith('id', 'v1')
    })

    it('throws on error', async () => {
      const { updateVariant } = await import('@/services/menu')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(updateVariant('v1', { price: 6 })).rejects.toThrow('fail')
    })
  })

  describe('deleteVariant', () => {
    it('deletes the matching row', async () => {
      const { deleteVariant } = await import('@/services/menu')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await deleteVariant('v1')

      expect(fromMock).toHaveBeenCalledWith('menu_item_variants')
      expect(builder.delete).toHaveBeenCalled()
      expect(builder.eq).toHaveBeenCalledWith('id', 'v1')
    })

    it('throws on error', async () => {
      const { deleteVariant } = await import('@/services/menu')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(deleteVariant('v1')).rejects.toThrow('fail')
    })
  })

  describe('createAddon', () => {
    it('inserts into menu_item_addons', async () => {
      const { createAddon } = await import('@/services/menu')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      const input = { menu_item_id: 'item1', name: 'Extra cheese', price: 2 } as never
      await createAddon(input)

      expect(fromMock).toHaveBeenCalledWith('menu_item_addons')
      expect(builder.insert).toHaveBeenCalledWith(input)
    })

    it('throws on error', async () => {
      const { createAddon } = await import('@/services/menu')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(createAddon({ menu_item_id: 'item1', name: 'x' } as never)).rejects.toThrow('fail')
    })
  })

  describe('updateAddon', () => {
    it('updates the matching row', async () => {
      const { updateAddon } = await import('@/services/menu')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await updateAddon('ad1', { price: 3 })

      expect(fromMock).toHaveBeenCalledWith('menu_item_addons')
      expect(builder.update).toHaveBeenCalledWith({ price: 3 })
      expect(builder.eq).toHaveBeenCalledWith('id', 'ad1')
    })

    it('throws on error', async () => {
      const { updateAddon } = await import('@/services/menu')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(updateAddon('ad1', { price: 3 })).rejects.toThrow('fail')
    })
  })

  describe('deleteAddon', () => {
    it('deletes the matching row', async () => {
      const { deleteAddon } = await import('@/services/menu')
      const builder = createQueryBuilder({ data: null, error: null })
      fromMock.mockReturnValueOnce(builder)

      await deleteAddon('ad1')

      expect(fromMock).toHaveBeenCalledWith('menu_item_addons')
      expect(builder.delete).toHaveBeenCalled()
      expect(builder.eq).toHaveBeenCalledWith('id', 'ad1')
    })

    it('throws on error', async () => {
      const { deleteAddon } = await import('@/services/menu')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('fail') }))

      await expect(deleteAddon('ad1')).rejects.toThrow('fail')
    })
  })

  describe('getMenuItemAndVariantNames', () => {
    it('returns a lookup keyed by id for both items and variants', async () => {
      const { getMenuItemAndVariantNames } = await import('@/services/menu')
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: [{ id: 'i1', name: 'Momo' }], error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: [{ id: 'v1', name: 'Large' }], error: null }))

      const result = await getMenuItemAndVariantNames(['i1'], ['v1'])

      expect(fromMock).toHaveBeenNthCalledWith(1, 'menu_items')
      expect(fromMock).toHaveBeenNthCalledWith(2, 'menu_item_variants')
      expect(result.get('i1')).toBe('Momo')
      expect(result.get('v1')).toBe('Large')
    })

    it('skips querying a table whose id list is empty', async () => {
      const { getMenuItemAndVariantNames } = await import('@/services/menu')
      fromMock.mockReturnValueOnce(createQueryBuilder({ data: [{ id: 'i1', name: 'Momo' }], error: null }))

      const result = await getMenuItemAndVariantNames(['i1'], [])

      expect(fromMock).toHaveBeenCalledTimes(1)
      expect(fromMock).toHaveBeenCalledWith('menu_items')
      expect(result.get('i1')).toBe('Momo')
    })

    it('throws when the items query errors', async () => {
      const { getMenuItemAndVariantNames } = await import('@/services/menu')
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('items failed') }))
        .mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))

      await expect(getMenuItemAndVariantNames(['i1'], ['v1'])).rejects.toThrow('items failed')
    })

    it('throws when the variants query errors', async () => {
      const { getMenuItemAndVariantNames } = await import('@/services/menu')
      fromMock
        .mockReturnValueOnce(createQueryBuilder({ data: [], error: null }))
        .mockReturnValueOnce(createQueryBuilder({ data: null, error: new Error('variants failed') }))

      await expect(getMenuItemAndVariantNames(['i1'], ['v1'])).rejects.toThrow('variants failed')
    })
  })
})
