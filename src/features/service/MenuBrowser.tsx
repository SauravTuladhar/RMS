import { useQuery } from '@tanstack/react-query'
import { Minus, Plus, Utensils } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState } from '@/components/common/EmptyState'
import { formatNPR } from '@/lib/currency'
import { cn } from '@/lib/utils'
import { listCategories, listMenuItemsWithOptions, type MenuItemWithOptions } from '@/services/menu'
import type { CartLine } from '@/features/service/useOrderCart'

function ItemConfigDialog({
  item,
  open,
  onOpenChange,
  onAddToCart,
}: {
  item: MenuItemWithOptions
  open: boolean
  onOpenChange: (open: boolean) => void
  onAddToCart: (line: Omit<CartLine, 'key'>) => void
}) {
  const availableVariants = item.variants.filter((v) => v.is_available)
  const availableAddons = item.addons.filter((a) => a.is_available)
  const [variantId, setVariantId] = useState<string | null>(
    availableVariants.find((v) => v.is_default)?.id ?? availableVariants[0]?.id ?? null,
  )
  const [addonIds, setAddonIds] = useState<string[]>([])
  const [quantity, setQuantity] = useState(1)
  const [notes, setNotes] = useState('')

  function reset() {
    setVariantId(availableVariants.find((v) => v.is_default)?.id ?? availableVariants[0]?.id ?? null)
    setAddonIds([])
    setQuantity(1)
    setNotes('')
  }

  const variant = availableVariants.find((v) => v.id === variantId) ?? null
  const unitPrice = variant ? variant.price : item.base_price
  const selectedAddons = availableAddons.filter((a) => addonIds.includes(a.id))
  const addonsTotal = selectedAddons.reduce((sum, a) => sum + a.price, 0)
  const lineTotal = (unitPrice + addonsTotal) * quantity

  function handleAdd() {
    onAddToCart({
      menuItemId: item.id,
      name: item.name,
      variantId,
      variantName: variant?.name ?? null,
      unitPrice,
      quantity,
      addonIds: selectedAddons.map((a) => a.id),
      addonNames: selectedAddons.map((a) => a.name),
      addonsTotal,
      specialInstructions: notes.trim() || null,
    })
    reset()
    onOpenChange(false)
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) reset()
        onOpenChange(next)
      }}
    >
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{item.name}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {item.description && <p className="text-muted-foreground text-sm">{item.description}</p>}

          {availableVariants.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <Label>Variant</Label>
              <div className="flex flex-col gap-1.5">
                {availableVariants.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVariantId(v.id)}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-sm ${
                      variantId === v.id ? 'border-primary bg-primary/5' : 'border-input'
                    }`}
                  >
                    <span>{v.name}</span>
                    <span className="text-muted-foreground">{formatNPR(v.price)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {availableAddons.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <Label>Add-ons</Label>
              <div className="flex flex-col gap-2">
                {availableAddons.map((a) => (
                  <label key={a.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="flex items-center gap-2">
                      <Checkbox
                        checked={addonIds.includes(a.id)}
                        onCheckedChange={(checked) =>
                          setAddonIds((prev) => (checked ? [...prev, a.id] : prev.filter((id) => id !== a.id)))
                        }
                      />
                      {a.name}
                    </span>
                    <span className="text-muted-foreground">+{formatNPR(a.price)}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="notes">Special instructions</Label>
            <Textarea id="notes" placeholder="No onions, extra spicy…" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <div className="flex items-center justify-between">
            <Label>Quantity</Label>
            <div className="flex items-center gap-3">
              <Button type="button" variant="outline" size="icon-sm" onClick={() => setQuantity((q) => Math.max(1, q - 1))} aria-label="Decrease quantity">
                <Minus />
              </Button>
              <span className="w-6 text-center">{quantity}</span>
              <Button type="button" variant="outline" size="icon-sm" onClick={() => setQuantity((q) => q + 1)} aria-label="Increase quantity">
                <Plus />
              </Button>
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" onClick={handleAdd} className="w-full">
            Add to order — {formatNPR(lineTotal)}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function MenuBrowser({
  restaurantId,
  mode,
  onAddToCart,
}: {
  restaurantId: string
  mode: 'order' | 'browse'
  onAddToCart?: (line: Omit<CartLine, 'key'>) => void
}) {
  const [activeCategory, setActiveCategory] = useState('')
  const [configItem, setConfigItem] = useState<MenuItemWithOptions | null>(null)

  const categoriesQuery = useQuery({
    queryKey: ['categories', restaurantId],
    queryFn: () => listCategories(restaurantId),
  })
  const itemsQuery = useQuery({
    queryKey: ['menuItems', restaurantId],
    queryFn: () => listMenuItemsWithOptions(restaurantId),
  })

  if (categoriesQuery.isLoading || itemsQuery.isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
    )
  }

  if (categoriesQuery.isError || itemsQuery.isError) {
    return (
      <EmptyState
        title="Couldn't load the menu"
        description={((categoriesQuery.error ?? itemsQuery.error) as Error).message}
      />
    )
  }

  const categories = (categoriesQuery.data ?? []).filter((c) => c.is_active)
  const items = itemsQuery.data ?? []
  const effectiveCategory = activeCategory && categories.some((c) => c.id === activeCategory) ? activeCategory : categories[0]?.id ?? ''
  const itemsInCategory = items.filter((i) => i.category_id === effectiveCategory)

  if (categories.length === 0) {
    return <EmptyState title="No menu available" description="Ask an admin to set up menu categories and items." />
  }

  return (
    <div className="flex flex-col gap-3">
      <Tabs value={effectiveCategory} onValueChange={setActiveCategory}>
        <TabsList className="h-auto flex-wrap">
          {categories.map((c) => (
            <TabsTrigger key={c.id} value={c.id}>
              {c.name}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={effectiveCategory}>
          {itemsInCategory.length === 0 ? (
            <EmptyState title="No items in this category" />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {itemsInCategory.map((item) => (
                <Card
                  key={item.id}
                  className={cn(
                    'overflow-hidden',
                    mode === 'order' && item.is_available && 'cursor-pointer transition-colors hover:border-primary',
                    !item.is_available && 'opacity-70',
                  )}
                  onClick={() => {
                    if (mode === 'order' && item.is_available && onAddToCart) setConfigItem(item)
                  }}
                >
                  {item.image_url ? (
                    <img src={item.image_url} alt={item.name} className="h-32 w-full object-cover" />
                  ) : (
                    <div className="flex h-32 w-full items-center justify-center bg-gradient-to-br from-primary/15 to-muted text-primary">
                      <Utensils className="size-8" />
                    </div>
                  )}
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-base">{item.name}</CardTitle>
                      {!item.is_available && <Badge variant="outline">86&apos;d</Badge>}
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-1 text-sm">
                    <p className="font-medium text-primary">{formatNPR(item.base_price)}</p>
                    {item.description && <p className="text-muted-foreground line-clamp-2">{item.description}</p>}
                    {item.is_vegetarian && <Badge variant="success">Veg</Badge>}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {configItem && (
        <ItemConfigDialog
          item={configItem}
          open={!!configItem}
          onOpenChange={(open) => !open && setConfigItem(null)}
          onAddToCart={(line) => onAddToCart?.(line)}
        />
      )}
    </div>
  )
}
