import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Settings2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { ModuleDisabledNotice } from '@/components/common/ModuleDisabledNotice'
import { PageHeader } from '@/components/common/PageHeader'
import { ItemFormDialog } from '@/features/admin/ItemFormDialog'
import { ItemOptionsDialog } from '@/features/admin/ItemOptionsDialog'
import { useModuleGuard } from '@/hooks/useModuleGuard'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { archiveMenuItem, listCategories, listMenuItemsWithOptions } from '@/services/menu'

export function AdminMenuPage() {
  const restaurantId = useRestaurantId()
  const restaurantModuleEnabled = useModuleGuard('restaurant')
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

  if (!restaurantModuleEnabled) return <ModuleDisabledNotice module="restaurant" />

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
                <Card key={item.id}>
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
