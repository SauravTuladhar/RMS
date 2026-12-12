import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import {
  createIngredient,
  createSupplier,
  deleteRecipe,
  listIngredients,
  listPurchases,
  listRecipesForItem,
  listSuppliers,
  recordPurchase,
  updateIngredient,
  updateSupplier,
  upsertRecipe,
  type Ingredient,
  type Supplier,
} from '@/services/inventory'
import { listMenuItemsWithOptions } from '@/services/menu'

function IngredientFormDialog({ ingredient, trigger, onSaved }: { ingredient?: Ingredient; trigger: React.ReactNode; onSaved: () => void }) {
  const restaurantId = useRestaurantId()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(ingredient?.name ?? '')
  const [unit, setUnit] = useState(ingredient?.unit ?? '')
  const [currentStock, setCurrentStock] = useState(String(ingredient?.current_stock ?? 0))
  const [lowStockThreshold, setLowStockThreshold] = useState(ingredient?.low_stock_threshold != null ? String(ingredient.low_stock_threshold) : '')
  const [isActive, setIsActive] = useState(ingredient?.is_active ?? true)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (!name.trim() || !unit.trim()) {
      toast.error('Name and unit are required')
      return
    }
    setSubmitting(true)
    try {
      const patch = {
        name: name.trim(),
        unit: unit.trim(),
        current_stock: Number(currentStock) || 0,
        low_stock_threshold: lowStockThreshold ? Number(lowStockThreshold) : null,
        is_active: isActive,
      }
      if (ingredient) {
        await updateIngredient(ingredient.id, patch)
      } else {
        await createIngredient({ ...patch, restaurant_id: restaurantId })
      }
      toast.success(ingredient ? 'Ingredient updated' : 'Ingredient created')
      setOpen(false)
      onSaved()
    } catch (error) {
      logClientError('InventoryPage.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Something went wrong'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{ingredient ? 'Edit ingredient' : 'New ingredient'}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5">
              <Label>Unit</Label>
              <Input placeholder="kg, pcs, L…" value={unit} onChange={(e) => setUnit(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Current stock</Label>
              <Input type="number" step="0.01" value={currentStock} onChange={(e) => setCurrentStock(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Low stock threshold (optional)</Label>
            <Input type="number" step="0.01" value={lowStockThreshold} onChange={(e) => setLowStockThreshold(e.target.value)} />
          </div>
          <div className="flex items-center justify-between">
            <Label>Active</Label>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Saving…' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function IngredientsTab() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const ingredientsQuery = useQuery({ queryKey: ['ingredients', restaurantId], queryFn: () => listIngredients(restaurantId) })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['ingredients', restaurantId] })
  }

  if (ingredientsQuery.isLoading) return <Skeleton className="h-40" />
  const ingredients = ingredientsQuery.data ?? []

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <IngredientFormDialog onSaved={refresh} trigger={<Button size="sm">New ingredient</Button>} />
      </div>
      {ingredients.length === 0 ? (
        <EmptyState title="No ingredients yet" />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {ingredients.map((ing) => {
              const low = ing.low_stock_threshold != null && ing.current_stock <= ing.low_stock_threshold
              return (
                <div key={ing.id} className="flex items-center justify-between gap-4 px-4 py-3">
                  <div className="flex flex-col">
                    <span className="font-medium">{ing.name}</span>
                    <span className="text-muted-foreground text-xs">
                      {ing.current_stock} {ing.unit} in stock
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {low && <Badge variant="destructive">Low stock</Badge>}
                    {!ing.is_active && <Badge variant="outline">Inactive</Badge>}
                    <IngredientFormDialog ingredient={ing} onSaved={refresh} trigger={<Button variant="outline" size="sm">Edit</Button>} />
                  </div>
                </div>
              )
            })}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function SupplierFormDialog({ supplier, trigger, onSaved }: { supplier?: Supplier; trigger: React.ReactNode; onSaved: () => void }) {
  const restaurantId = useRestaurantId()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(supplier?.name ?? '')
  const [contactPerson, setContactPerson] = useState(supplier?.contact_person ?? '')
  const [phone, setPhone] = useState(supplier?.phone ?? '')
  const [email, setEmail] = useState(supplier?.email ?? '')
  const [address, setAddress] = useState(supplier?.address ?? '')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (!name.trim()) {
      toast.error('Name is required')
      return
    }
    setSubmitting(true)
    try {
      const patch = {
        name: name.trim(),
        contact_person: contactPerson.trim() || null,
        phone: phone.trim() || null,
        email: email.trim() || null,
        address: address.trim() || null,
      }
      if (supplier) {
        await updateSupplier(supplier.id, patch)
      } else {
        await createSupplier({ ...patch, restaurant_id: restaurantId })
      }
      toast.success(supplier ? 'Supplier updated' : 'Supplier created')
      setOpen(false)
      onSaved()
    } catch (error) {
      logClientError('InventoryPage.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Something went wrong'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{supplier ? 'Edit supplier' : 'New supplier'}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label>Name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Contact person</Label>
            <Input value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5">
              <Label>Phone</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Email</Label>
              <Input value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Address</Label>
            <Input value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Saving…' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function SuppliersTab() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const suppliersQuery = useQuery({ queryKey: ['suppliers', restaurantId], queryFn: () => listSuppliers(restaurantId) })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['suppliers', restaurantId] })
  }

  if (suppliersQuery.isLoading) return <Skeleton className="h-40" />
  const suppliers = suppliersQuery.data ?? []

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <SupplierFormDialog onSaved={refresh} trigger={<Button size="sm">New supplier</Button>} />
      </div>
      {suppliers.length === 0 ? (
        <EmptyState title="No suppliers yet" />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {suppliers.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="flex flex-col">
                  <span className="font-medium">{s.name}</span>
                  <span className="text-muted-foreground text-xs">{s.contact_person ?? '—'} {s.phone ? `· ${s.phone}` : ''}</span>
                </div>
                <SupplierFormDialog supplier={s} onSaved={refresh} trigger={<Button variant="outline" size="sm">Edit</Button>} />
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function RecordPurchaseDialog({ ingredients, suppliers, onSaved }: { ingredients: Ingredient[]; suppliers: Supplier[]; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const [ingredientId, setIngredientId] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [quantity, setQuantity] = useState('')
  const [unitCost, setUnitCost] = useState('')
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [invoiceReference, setInvoiceReference] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    const ingredient = ingredients.find((i) => i.id === ingredientId)
    if (!ingredient || !quantity || !unitCost) {
      toast.error('Ingredient, quantity, and unit cost are required')
      return
    }
    setSubmitting(true)
    try {
      await recordPurchase({
        ingredientId,
        supplierId: supplierId || null,
        quantity: Number(quantity),
        unitCost: Number(unitCost),
        purchaseDate,
        invoiceReference: invoiceReference.trim() || null,
      })
      toast.success('Purchase recorded')
      setOpen(false)
      setQuantity('')
      setUnitCost('')
      setInvoiceReference('')
      onSaved()
    } catch (error) {
      logClientError('InventoryPage.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not record purchase'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">Record purchase</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record purchase</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label>Ingredient</Label>
            <Select value={ingredientId} onValueChange={setIngredientId}>
              <SelectTrigger>
                <SelectValue placeholder="Select ingredient" />
              </SelectTrigger>
              <SelectContent>
                {ingredients.map((i) => (
                  <SelectItem key={i.id} value={i.id}>
                    {i.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Supplier (optional)</Label>
            <Select value={supplierId} onValueChange={setSupplierId}>
              <SelectTrigger>
                <SelectValue placeholder="No supplier" />
              </SelectTrigger>
              <SelectContent>
                {suppliers.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5">
              <Label>Quantity</Label>
              <Input type="number" step="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Unit cost</Label>
              <Input type="number" step="0.01" value={unitCost} onChange={(e) => setUnitCost(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Purchase date</Label>
            <Input type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Invoice reference (optional)</Label>
            <Input value={invoiceReference} onChange={(e) => setInvoiceReference(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Recording…' : 'Record purchase'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PurchasesTab() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const purchasesQuery = useQuery({ queryKey: ['purchases', restaurantId], queryFn: () => listPurchases(restaurantId) })
  const ingredientsQuery = useQuery({ queryKey: ['ingredients', restaurantId], queryFn: () => listIngredients(restaurantId) })
  const suppliersQuery = useQuery({ queryKey: ['suppliers', restaurantId], queryFn: () => listSuppliers(restaurantId) })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['purchases', restaurantId] })
    void queryClient.invalidateQueries({ queryKey: ['ingredients', restaurantId] })
  }

  if (purchasesQuery.isLoading || ingredientsQuery.isLoading || suppliersQuery.isLoading) return <Skeleton className="h-40" />

  const purchases = purchasesQuery.data ?? []
  const ingredients = ingredientsQuery.data ?? []
  const suppliers = suppliersQuery.data ?? []
  const ingredientById = new Map(ingredients.map((i) => [i.id, i]))
  const supplierById = new Map(suppliers.map((s) => [s.id, s]))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <RecordPurchaseDialog ingredients={ingredients} suppliers={suppliers} onSaved={refresh} />
      </div>
      {purchases.length === 0 ? (
        <EmptyState title="No purchases recorded yet" />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {purchases.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="flex flex-col">
                  <span className="font-medium">{ingredientById.get(p.ingredient_id)?.name ?? 'Unknown ingredient'}</span>
                  <span className="text-muted-foreground text-xs">
                    {p.quantity} {ingredientById.get(p.ingredient_id)?.unit ?? ''} · {supplierById.get(p.supplier_id ?? '')?.name ?? 'No supplier'} ·{' '}
                    {format(new Date(p.purchase_date), 'MMM d, yyyy')}
                  </span>
                </div>
                <span className="font-medium">{formatNPR(p.total_cost)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function RecipeRow({ ingredientName, quantity, onDelete }: { ingredientName: string; quantity: number; onDelete: () => Promise<void> }) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm">
      <span>
        {ingredientName} — {quantity}
      </span>
      <ConfirmDialog
        trigger={
          <Button variant="ghost" size="sm" type="button">
            Remove
          </Button>
        }
        title="Remove this ingredient from the recipe?"
        confirmLabel="Remove"
        variant="destructive"
        onConfirm={onDelete}
      />
    </div>
  )
}

function RecipesTab() {
  const restaurantId = useRestaurantId()
  const [menuItemId, setMenuItemId] = useState('')
  const [newIngredientId, setNewIngredientId] = useState('')
  const [newQuantity, setNewQuantity] = useState('')

  const itemsQuery = useQuery({ queryKey: ['menuItems', restaurantId], queryFn: () => listMenuItemsWithOptions(restaurantId) })
  const ingredientsQuery = useQuery({ queryKey: ['ingredients', restaurantId], queryFn: () => listIngredients(restaurantId) })
  const recipeQuery = useQuery({
    queryKey: ['recipes', menuItemId],
    queryFn: () => listRecipesForItem(menuItemId),
    enabled: !!menuItemId,
  })

  function refresh() {
    void recipeQuery.refetch()
  }

  async function handleAdd() {
    if (!menuItemId || !newIngredientId || !newQuantity) return
    try {
      await upsertRecipe({ menu_item_id: menuItemId, ingredient_id: newIngredientId, quantity_required: Number(newQuantity) })
      setNewQuantity('')
      refresh()
    } catch (error) {
      logClientError('InventoryPage.handleAdd', error)
      toast.error(getErrorMessage(error, 'Could not save recipe item'))
    }
  }

  if (itemsQuery.isLoading || ingredientsQuery.isLoading) return <Skeleton className="h-40" />

  const items = itemsQuery.data ?? []
  const ingredients = ingredientsQuery.data ?? []
  const ingredientById = new Map(ingredients.map((i) => [i.id, i]))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label>Menu item</Label>
        <Select value={menuItemId} onValueChange={setMenuItemId}>
          <SelectTrigger className="w-64">
            <SelectValue placeholder="Select a menu item" />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.id} value={item.id}>
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {menuItemId && (
        <div className="flex flex-col gap-2">
          {(recipeQuery.data ?? []).map((r) => (
            <RecipeRow
              key={r.id}
              ingredientName={ingredientById.get(r.ingredient_id)?.name ?? 'Unknown'}
              quantity={r.quantity_required}
              onDelete={async () => {
                await deleteRecipe(r.id)
                refresh()
              }}
            />
          ))}
          <div className="flex items-center gap-2">
            <Select value={newIngredientId} onValueChange={setNewIngredientId}>
              <SelectTrigger className="flex-1">
                <SelectValue placeholder="Ingredient" />
              </SelectTrigger>
              <SelectContent>
                {ingredients.map((i) => (
                  <SelectItem key={i.id} value={i.id}>
                    {i.name} ({i.unit})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input placeholder="Qty required" type="number" step="0.01" value={newQuantity} onChange={(e) => setNewQuantity(e.target.value)} className="w-32" />
            <Button variant="outline" size="sm" onClick={handleAdd}>
              Add
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

export function AdminInventoryPage() {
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
