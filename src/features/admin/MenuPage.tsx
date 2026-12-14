import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Settings2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { supabase } from '@/integrations/supabase/client'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import {
  archiveMenuItem,
  createAddon,
  createMenuItem,
  createVariant,
  deleteAddon,
  deleteVariant,
  listCategories,
  listMenuItemsWithOptions,
  updateAddon,
  updateMenuItem,
  updateVariant,
  type MenuCategory,
  type MenuItemWithOptions,
} from '@/services/menu'

const itemSchema = z.object({
  category_id: z.string().min(1, 'Category is required'),
  name: z.string().trim().min(1, 'Name is required'),
  description: z.string().trim().optional(),
  image_url: z.string().trim().optional(),
  base_price: z.coerce.number().min(0, 'Must be 0 or more'),
  preparation_time_minutes: z.coerce.number().int().min(0).optional(),
  is_vegetarian: z.boolean(),
  is_available: z.boolean(),
})
type ItemFormInput = z.input<typeof itemSchema>
type ItemFormValues = z.output<typeof itemSchema>

function ItemFormDialog({
  categories,
  defaultCategoryId,
  item,
  trigger,
  onSaved,
}: {
  categories: MenuCategory[]
  defaultCategoryId: string
  item?: MenuItemWithOptions
  trigger: React.ReactNode
  onSaved: () => void
}) {
  const restaurantId = useRestaurantId()
  const [open, setOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ItemFormInput, unknown, ItemFormValues>({
    resolver: zodResolver(itemSchema),
    defaultValues: {
      category_id: item?.category_id ?? defaultCategoryId,
      name: item?.name ?? '',
      description: item?.description ?? '',
      image_url: item?.image_url ?? '',
      base_price: item?.base_price ?? 0,
      preparation_time_minutes: item?.preparation_time_minutes ?? undefined,
      is_vegetarian: item?.is_vegetarian ?? false,
      is_available: item?.is_available ?? true,
    },
  })

  async function handleImageSelected(file: File | undefined) {
    if (!file) return
    setUploading(true)
    try {
      const ext = file.name.split('.').pop() || 'jpg'
      const path = `${restaurantId}/${item?.id ?? crypto.randomUUID()}/${crypto.randomUUID()}.${ext}`
      const { error: uploadError } = await supabase.storage.from('menu-images').upload(path, file, { upsert: true })
      if (uploadError) throw uploadError
      const { data } = supabase.storage.from('menu-images').getPublicUrl(path)
      setValue('image_url', data.publicUrl)
    } catch (error) {
      logClientError('MenuPage.handleImageSelected', error)
      toast.error(getErrorMessage(error, 'Could not upload image'))
    } finally {
      setUploading(false)
    }
  }

  async function onSubmit(values: ItemFormValues) {
    try {
      const patch = {
        category_id: values.category_id,
        name: values.name,
        description: values.description || null,
        image_url: values.image_url || null,
        base_price: values.base_price,
        preparation_time_minutes: values.preparation_time_minutes ?? null,
        is_vegetarian: values.is_vegetarian,
        is_available: values.is_available,
      }
      if (item) {
        await updateMenuItem(item.id, patch)
      } else {
        await createMenuItem({ ...patch, restaurant_id: restaurantId })
      }
      toast.success(item ? 'Item updated' : 'Item created')
      setOpen(false)
      onSaved()
    } catch (error) {
      logClientError('MenuPage.onSubmit', error)
      toast.error(getErrorMessage(error, 'Something went wrong'))
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) reset()
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{item ? 'Edit item' : 'New item'}</DialogTitle>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="flex flex-col gap-1.5">
            <Label>Category</Label>
            <Select value={watch('category_id')} onValueChange={(v) => setValue('category_id', v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {errors.category_id && <p className="text-destructive text-sm">{errors.category_id.message}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="name">Name</Label>
            <Input id="name" placeholder="Chicken Momo" {...register('name')} />
            {errors.name && <p className="text-destructive text-sm">{errors.name.message}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="description">Description</Label>
            <Textarea id="description" placeholder="Steamed dumplings with chicken filling" {...register('description')} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="image_file">Photo (optional)</Label>
            {watch('image_url') && (
              <img src={watch('image_url')} alt="" className="h-24 w-24 rounded-md border object-cover" />
            )}
            <Input
              id="image_file"
              type="file"
              accept="image/*"
              disabled={uploading}
              onChange={(e) => handleImageSelected(e.target.files?.[0])}
            />
            {uploading && <p className="text-muted-foreground text-sm">Uploading…</p>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="base_price">Base price</Label>
              <Input id="base_price" type="number" min={0} step="0.01" {...register('base_price')} />
              {errors.base_price && <p className="text-destructive text-sm">{errors.base_price.message}</p>}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="preparation_time_minutes">Prep time (min)</Label>
              <Input id="preparation_time_minutes" type="number" min={0} {...register('preparation_time_minutes')} />
            </div>
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="is_vegetarian">Vegetarian</Label>
            <Switch id="is_vegetarian" checked={watch('is_vegetarian')} onCheckedChange={(v) => setValue('is_vegetarian', v)} />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="is_available">Available</Label>
            <Switch id="is_available" checked={watch('is_available')} onCheckedChange={(v) => setValue('is_available', v)} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function OptionRow({
  name,
  price,
  isAvailable,
  isDefault,
  onSave,
  onDelete,
  onToggleAvailable,
}: {
  name: string
  price: number
  isAvailable: boolean
  isDefault?: boolean
  onSave: (name: string, price: number) => Promise<void>
  onDelete: () => Promise<void>
  onToggleAvailable: (value: boolean) => Promise<void>
}) {
  const [localName, setLocalName] = useState(name)
  const [localPrice, setLocalPrice] = useState(String(price))
  const [saving, setSaving] = useState(false)

  async function commit() {
    const parsed = Number(localPrice)
    if (localName.trim() === name && parsed === price) return
    setSaving(true)
    try {
      await onSave(localName.trim(), Number.isFinite(parsed) ? parsed : price)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex items-center gap-2">
      <Input value={localName} onChange={(e) => setLocalName(e.target.value)} onBlur={commit} className="flex-1" disabled={saving} />
      <Input
        type="number"
        step="0.01"
        value={localPrice}
        onChange={(e) => setLocalPrice(e.target.value)}
        onBlur={commit}
        className="w-24"
        disabled={saving}
      />
      <Switch checked={isAvailable} onCheckedChange={onToggleAvailable} />
      {isDefault && <Badge variant="secondary">Default</Badge>}
      <ConfirmDialog
        trigger={
          <Button variant="ghost" size="sm" type="button">
            Delete
          </Button>
        }
        title={`Delete "${name}"?`}
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={onDelete}
      />
    </div>
  )
}

function ItemOptionsDialog({ item, trigger, onSaved }: { item: MenuItemWithOptions; trigger: React.ReactNode; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [newVariantName, setNewVariantName] = useState('')
  const [newVariantPrice, setNewVariantPrice] = useState('')
  const [newAddonName, setNewAddonName] = useState('')
  const [newAddonPrice, setNewAddonPrice] = useState('')

  async function refreshAndNotify() {
    onSaved()
  }

  async function handleAddVariant() {
    if (!newVariantName.trim()) return
    try {
      await createVariant({
        menu_item_id: item.id,
        name: newVariantName.trim(),
        price: Number(newVariantPrice) || 0,
        is_default: item.variants.length === 0,
      })
      setNewVariantName('')
      setNewVariantPrice('')
      await refreshAndNotify()
    } catch (error) {
      logClientError('MenuPage.handleAddVariant', error)
      toast.error(getErrorMessage(error, 'Could not add variant'))
    }
  }

  async function handleAddAddon() {
    if (!newAddonName.trim()) return
    try {
      await createAddon({ menu_item_id: item.id, name: newAddonName.trim(), price: Number(newAddonPrice) || 0 })
      setNewAddonName('')
      setNewAddonPrice('')
      await refreshAndNotify()
    } catch (error) {
      logClientError('MenuPage.handleAddAddon', error)
      toast.error(getErrorMessage(error, 'Could not add add-on'))
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Variants &amp; add-ons — {item.name}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label>Variants</Label>
            {item.variants.map((v) => (
              <OptionRow
                key={v.id}
                name={v.name}
                price={v.price}
                isAvailable={v.is_available}
                isDefault={v.is_default}
                onSave={async (name, price) => {
                  await updateVariant(v.id, { name, price })
                  await refreshAndNotify()
                }}
                onDelete={async () => {
                  await deleteVariant(v.id)
                  await refreshAndNotify()
                }}
                onToggleAvailable={async (value) => {
                  await updateVariant(v.id, { is_available: value })
                  await refreshAndNotify()
                }}
              />
            ))}
            <div className="flex items-center gap-2">
              <Input placeholder="e.g. Large" value={newVariantName} onChange={(e) => setNewVariantName(e.target.value)} className="flex-1" />
              <Input
                placeholder="Price"
                type="number"
                step="0.01"
                value={newVariantPrice}
                onChange={(e) => setNewVariantPrice(e.target.value)}
                className="w-24"
              />
              <Button type="button" size="sm" variant="outline" onClick={handleAddVariant}>
                Add
              </Button>
            </div>
          </div>

          <Separator />

          <div className="flex flex-col gap-2">
            <Label>Add-ons</Label>
            {item.addons.map((a) => (
              <OptionRow
                key={a.id}
                name={a.name}
                price={a.price}
                isAvailable={a.is_available}
                onSave={async (name, price) => {
                  await updateAddon(a.id, { name, price })
                  await refreshAndNotify()
                }}
                onDelete={async () => {
                  await deleteAddon(a.id)
                  await refreshAndNotify()
                }}
                onToggleAvailable={async (value) => {
                  await updateAddon(a.id, { is_available: value })
                  await refreshAndNotify()
                }}
              />
            ))}
            <div className="flex items-center gap-2">
              <Input placeholder="e.g. Extra chutney" value={newAddonName} onChange={(e) => setNewAddonName(e.target.value)} className="flex-1" />
              <Input
                placeholder="Price"
                type="number"
                step="0.01"
                value={newAddonPrice}
                onChange={(e) => setNewAddonPrice(e.target.value)}
                className="w-24"
              />
              <Button type="button" size="sm" variant="outline" onClick={handleAddAddon}>
                Add
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export function AdminMenuPage() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const [activeCategory, setActiveCategory] = useState<string>('')

  const categoriesQuery = useQuery({
    queryKey: ['categories', restaurantId],
    queryFn: () => listCategories(restaurantId),
  })
  const itemsQuery = useQuery({
    queryKey: ['menuItems', restaurantId],
    queryFn: () => listMenuItemsWithOptions(restaurantId),
  })

  const categories = categoriesQuery.data ?? []
  const effectiveCategory = activeCategory && categories.some((c) => c.id === activeCategory) ? activeCategory : categories[0]?.id ?? ''

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['menuItems', restaurantId] })
  }

  async function handleArchive(id: string) {
    try {
      await archiveMenuItem(id)
      toast.success('Item archived')
      refresh()
    } catch (error) {
      logClientError('MenuPage.handleArchive', error)
      toast.error(getErrorMessage(error, 'Could not archive item'))
    }
  }

  if (categoriesQuery.isLoading || itemsQuery.isLoading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-40" />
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

  if (categories.length === 0) {
    return <EmptyState title="No categories yet" description="Create a category first, then add menu items to it." />
  }

  const items = itemsQuery.data ?? []
  const itemsInCategory = items.filter((i) => i.category_id === effectiveCategory)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Menu"
        actions={
          <ItemFormDialog
            categories={categories}
            defaultCategoryId={effectiveCategory}
            onSaved={refresh}
            trigger={
              <Button>
                <Plus /> New item
              </Button>
            }
          />
        }
      />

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
            <EmptyState title="No items in this category" description="Add your first item above." />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {itemsInCategory.map((item) => (
                <Card key={item.id} className="shadow-soft-hover">
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle className="text-base">{item.name}</CardTitle>
                      {!item.is_available && <Badge variant="outline">Unavailable</Badge>}
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-2 text-sm">
                    {item.image_url && (
                      <img src={item.image_url} alt={item.name} className="h-32 w-full rounded-md object-cover" />
                    )}
                    <p className="font-medium">{formatNPR(item.base_price)}</p>
                    {item.description && <p className="text-muted-foreground line-clamp-2">{item.description}</p>}
                    <div className="flex flex-wrap gap-1">
                      {item.is_vegetarian && <Badge variant="success">Veg</Badge>}
                      {item.variants.length > 0 && <Badge variant="secondary">{item.variants.length} variants</Badge>}
                      {item.addons.length > 0 && <Badge variant="secondary">{item.addons.length} add-ons</Badge>}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-2">
                      <ItemFormDialog
                        categories={categories}
                        defaultCategoryId={effectiveCategory}
                        item={item}
                        onSaved={refresh}
                        trigger={
                          <Button variant="outline" size="sm">
                            Edit
                          </Button>
                        }
                      />
                      <ItemOptionsDialog
                        item={item}
                        onSaved={refresh}
                        trigger={
                          <Button variant="outline" size="sm">
                            <Settings2 /> Options
                          </Button>
                        }
                      />
                      <ConfirmDialog
                        trigger={
                          <Button variant="ghost" size="sm">
                            Archive
                          </Button>
                        }
                        title={`Archive ${item.name}?`}
                        description="Archived items are hidden from the menu and service ordering screen."
                        confirmLabel="Archive"
                        variant="destructive"
                        onConfirm={() => handleArchive(item.id)}
                      />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
