import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { supabase } from '@/integrations/supabase/client'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { createMenuItem, updateMenuItem, type MenuCategory, type MenuItemWithOptions } from '@/services/menu'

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

export function ItemFormDialog({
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
    control,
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
  const formValues = useWatch({ control })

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
      logClientError('ItemFormDialog.handleImageSelected', error)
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
      logClientError('ItemFormDialog.onSubmit', error)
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
            <Select value={formValues.category_id} onValueChange={(v) => setValue('category_id', v)}>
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
            {formValues.image_url && (
              <img src={formValues.image_url} alt="" className="h-24 w-24 rounded-md border object-cover" />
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
            <Switch
              id="is_vegetarian"
              checked={formValues.is_vegetarian}
              onCheckedChange={(v) => setValue('is_vegetarian', v)}
            />
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="is_available">Available</Label>
            <Switch
              id="is_available"
              checked={formValues.is_available}
              onCheckedChange={(v) => setValue('is_available', v)}
            />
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
