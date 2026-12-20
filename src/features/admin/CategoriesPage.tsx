import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, Plus } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { ModuleDisabledNotice } from '@/components/common/ModuleDisabledNotice'
import { PageHeader } from '@/components/common/PageHeader'
import { useModuleGuard } from '@/hooks/useModuleGuard'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import {
  createCategory,
  deleteCategory,
  listCategories,
  swapCategoryOrder,
  updateCategory,
  type MenuCategory,
} from '@/services/menu'

const categorySchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  is_active: z.boolean(),
})
type CategoryFormValues = z.infer<typeof categorySchema>

function CategoryFormDialog({
  category,
  trigger,
  onSaved,
}: {
  category?: MenuCategory
  trigger: React.ReactNode
  onSaved: () => void
}) {
  const restaurantId = useRestaurantId()
  const [open, setOpen] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<CategoryFormValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: category?.name ?? '', is_active: category?.is_active ?? true },
  })
  const isActive = useWatch({ control, name: 'is_active' })

  async function onSubmit(values: CategoryFormValues) {
    try {
      if (category) {
        await updateCategory(category.id, values)
      } else {
        await createCategory({ ...values, restaurant_id: restaurantId })
      }
      toast.success(category ? 'Category updated' : 'Category created')
      setOpen(false)
      onSaved()
    } catch (error) {
      logClientError('CategoriesPage.onSubmit', error)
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{category ? 'Edit category' : 'New category'}</DialogTitle>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="name">Name</Label>
            <Input id="name" placeholder="Appetizers" {...register('name')} />
            {errors.name && <p className="text-destructive text-sm">{errors.name.message}</p>}
          </div>
          <div className="flex items-center justify-between">
            <Label htmlFor="is_active">Active</Label>
            <Switch id="is_active" checked={isActive} onCheckedChange={(v) => setValue('is_active', v)} />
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

export function AdminCategoriesPage() {
  const restaurantId = useRestaurantId()
  const restaurantModuleEnabled = useModuleGuard('restaurant')
  const queryClient = useQueryClient()

  const categoriesQuery = useQuery({
    queryKey: ['categories', restaurantId],
    queryFn: () => listCategories(restaurantId),
  })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['categories', restaurantId] })
  }

  async function handleMove(categories: MenuCategory[], index: number, direction: -1 | 1) {
    const other = categories[index + direction]
    if (!other) return
    const current = categories[index]
    try {
      await swapCategoryOrder(
        { id: current.id, display_order: current.display_order },
        { id: other.id, display_order: other.display_order },
      )
      refresh()
    } catch (error) {
      logClientError('CategoriesPage.handleMove', error)
      toast.error(getErrorMessage(error, 'Could not reorder'))
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteCategory(id)
      toast.success('Category deleted')
      refresh()
    } catch (error) {
      logClientError('CategoriesPage.handleDelete', error)
      toast.error(getErrorMessage(error, 'Could not delete category. Remove its items first.'))
    }
  }

  const categories = categoriesQuery.data ?? []

  if (!restaurantModuleEnabled) return <ModuleDisabledNotice module="restaurant" />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Categories"
        actions={
          <CategoryFormDialog
            onSaved={refresh}
            trigger={
              <Button>
                <Plus /> New category
              </Button>
            }
          />
        }
      />

      {categoriesQuery.isLoading && (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      )}

      {categoriesQuery.isError && (
        <EmptyState title="Couldn't load categories" description={(categoriesQuery.error as Error).message} />
      )}

      {categories.length === 0 && !categoriesQuery.isLoading && (
        <EmptyState title="No categories yet" description="Create a category to start building your menu." />
      )}

      {categories.length > 0 && (
        <Card>
          <CardContent className="divide-y p-0">
            {categories.map((category, index) => (
              <div key={category.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="font-medium">{category.name}</span>
                  {!category.is_active && <Badge variant="outline">Inactive</Badge>}
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={index === 0}
                    onClick={() => handleMove(categories, index, -1)}
                    type="button"
                    aria-label={`Move ${category.name} up`}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    disabled={index === categories.length - 1}
                    onClick={() => handleMove(categories, index, 1)}
                    type="button"
                    aria-label={`Move ${category.name} down`}
                  >
                    <ArrowDown />
                  </Button>
                  <CategoryFormDialog
                    category={category}
                    onSaved={refresh}
                    trigger={
                      <Button variant="outline" size="sm">
                        Edit
                      </Button>
                    }
                  />
                  <ConfirmDialog
                    trigger={
                      <Button variant="ghost" size="sm">
                        Delete
                      </Button>
                    }
                    title={`Delete ${category.name}?`}
                    description="This cannot be undone. Categories with existing menu items cannot be deleted."
                    confirmLabel="Delete"
                    variant="destructive"
                    onConfirm={() => handleDelete(category.id)}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
