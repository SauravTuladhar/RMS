import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ModuleDisabledNotice } from '@/components/common/ModuleDisabledNotice'
import { PageHeader } from '@/components/common/PageHeader'
import { IngredientsTab } from '@/features/admin/IngredientsTab'
import { PurchasesTab } from '@/features/admin/PurchasesTab'
import { RecipesTab } from '@/features/admin/RecipesTab'
import { SuppliersTab } from '@/features/admin/SuppliersTab'
import { useModuleGuard } from '@/hooks/useModuleGuard'

export function AdminInventoryPage() {
  const restaurantModuleEnabled = useModuleGuard('restaurant')

  if (!restaurantModuleEnabled) return <ModuleDisabledNotice module="restaurant" />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Inventory" />
      <Tabs defaultValue="ingredients">
        <TabsList>
          <TabsTrigger value="ingredients">Ingredients</TabsTrigger>
          <TabsTrigger value="suppliers">Suppliers</TabsTrigger>
          <TabsTrigger value="purchases">Purchases</TabsTrigger>
          <TabsTrigger value="recipes">Recipes</TabsTrigger>
        </TabsList>
        <TabsContent value="ingredients">
          <IngredientsTab />
        </TabsContent>
        <TabsContent value="suppliers">
          <SuppliersTab />
        </TabsContent>
        <TabsContent value="purchases">
          <PurchasesTab />
        </TabsContent>
        <TabsContent value="recipes">
          <RecipesTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}
