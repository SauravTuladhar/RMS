import { useState } from 'react'
import type { OrderItemInput } from '@/services/orders'

export interface CartLine {
  key: string
  menuItemId: string
  name: string
  variantId: string | null
  variantName: string | null
  unitPrice: number
  quantity: number
  addonIds: string[]
  addonNames: string[]
  addonsTotal: number
  specialInstructions: string | null
}

export function useOrderCart() {
  const [lines, setLines] = useState<CartLine[]>([])

  function addLine(line: Omit<CartLine, 'key'>) {
    setLines((prev) => [...prev, { ...line, key: crypto.randomUUID() }])
  }

  function removeLine(key: string) {
    setLines((prev) => prev.filter((l) => l.key !== key))
  }

  function setQuantity(key: string, quantity: number) {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, quantity: Math.max(1, quantity) } : l)))
  }

  function clear() {
    setLines([])
  }

  const subtotal = lines.reduce((sum, l) => sum + (l.unitPrice + l.addonsTotal) * l.quantity, 0)
  const itemCount = lines.reduce((sum, l) => sum + l.quantity, 0)

  function toOrderItemInputs(): OrderItemInput[] {
    return lines.map((l) => ({
      menu_item_id: l.menuItemId,
      variant_id: l.variantId,
      quantity: l.quantity,
      addon_ids: l.addonIds,
      special_instructions: l.specialInstructions,
    }))
  }

  return { lines, addLine, removeLine, setQuantity, clear, subtotal, itemCount, toOrderItemInputs }
}
