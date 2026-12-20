import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Grid2x2, LayoutList, Plus, QrCode, Users } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { ModuleDisabledNotice } from '@/components/common/ModuleDisabledNotice'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { useModuleGuard } from '@/hooks/useModuleGuard'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { listActiveOrdersForTables, type Order } from '@/services/orders'
import {
  archiveTable,
  closeTable,
  createTable,
  listTables,
  mergeTables,
  regenerateTableQr,
  type RestaurantTable,
  updateTable,
} from '@/services/tables'

const TABLE_STATUSES = ['AVAILABLE', 'OCCUPIED', 'RESERVED', 'BILL_REQUESTED', 'CLEANING'] as const

const tableSchema = z.object({
  table_number: z.string().trim().min(1, 'Table number is required'),
  capacity: z.coerce.number().int().min(1, 'Must be at least 1'),
  location: z.string().trim().optional(),
  status: z.enum(TABLE_STATUSES),
})
type TableFormInput = z.input<typeof tableSchema>
type TableFormValues = z.output<typeof tableSchema>

function TableFormDialog({
  table,
  trigger,
  onSaved,
}: {
  table?: RestaurantTable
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
  } = useForm<TableFormInput, unknown, TableFormValues>({
    resolver: zodResolver(tableSchema),
    defaultValues: {
      table_number: table?.table_number ?? '',
      capacity: table?.capacity ?? 2,
      location: table?.location ?? '',
      status: table?.status ?? 'AVAILABLE',
    },
  })
  const status = useWatch({ control, name: 'status' })

  async function onSubmit(values: TableFormValues) {
    try {
      if (table) {
        await updateTable(table.id, { ...values, location: values.location || null })
      } else {
        await createTable({ ...values, location: values.location || null, restaurant_id: restaurantId })
      }
      toast.success(table ? 'Table updated' : 'Table created')
      setOpen(false)
      onSaved()
    } catch (error) {
      logClientError('TablesPage.onSubmit', error)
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
          <DialogTitle>{table ? 'Edit table' : 'New table'}</DialogTitle>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="table_number">Table number</Label>
            <Input id="table_number" placeholder="Table 01" {...register('table_number')} />
            {errors.table_number && <p className="text-destructive text-sm">{errors.table_number.message}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="capacity">Capacity</Label>
            <Input id="capacity" type="number" min={1} {...register('capacity')} />
            {errors.capacity && <p className="text-destructive text-sm">{errors.capacity.message}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="location">Location (optional)</Label>
            <Input id="location" placeholder="Patio, 2nd floor…" {...register('location')} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Status</Label>
            <Select value={status} onValueChange={(v) => setValue('status', v as TableFormValues['status'])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TABLE_STATUSES.map((status) => (
                  <SelectItem key={status} value={status}>
                    {status.replace(/_/g, ' ')}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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

function MergeTableDialog({
  table,
  orderId,
  candidates,
  onDone,
}: {
  table: RestaurantTable
  orderId: string
  candidates: { table: RestaurantTable; orderId: string }[]
  onDone: () => void
}) {
  const [open, setOpen] = useState(false)
  const [targetOrderId, setTargetOrderId] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (!targetOrderId) {
      toast.error('Pick a table to merge into')
      return
    }
    setSubmitting(true)
    try {
      await mergeTables(targetOrderId, orderId)
      toast.success(`${table.table_number} merged`)
      setOpen(false)
      onDone()
    } catch (error) {
      logClientError('TablesPage.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not merge tables'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Merge
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Merge {table.table_number} into…</DialogTitle>
        </DialogHeader>
        <p className="text-muted-foreground text-sm">
          All items from {table.table_number}'s order move onto the order below; {table.table_number} is freed and
          its order is cancelled as merged.
        </p>
        <div className="flex flex-col gap-1.5">
          <Label>Destination table</Label>
          <Select value={targetOrderId} onValueChange={setTargetOrderId}>
            <SelectTrigger>
              <SelectValue placeholder="Select a table" />
            </SelectTrigger>
            <SelectContent>
              {candidates.map((c) => (
                <SelectItem key={c.orderId} value={c.orderId}>
                  {c.table.table_number}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Merging…' : 'Merge'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function TableQrDialog({ table, onChanged }: { table: RestaurantTable; onChanged: () => void }) {
  const [open, setOpen] = useState(false)
  const [regenerating, setRegenerating] = useState(false)
  const hasQrToken = Boolean(table.qr_token)
  const orderUrl = hasQrToken ? `${window.location.origin}/order/${table.id}/${table.qr_token}` : null

  async function handleRegenerate() {
    setRegenerating(true)
    try {
      await regenerateTableQr(table.id)
      toast.success('QR code regenerated — the old code no longer works')
      onChanged()
    } catch (error) {
      logClientError('TablesPage.handleRegenerate', error)
      toast.error(getErrorMessage(error, 'Could not regenerate QR code'))
    } finally {
      setRegenerating(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <QrCode /> QR code
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{table.table_number} — self-order QR code</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col items-center gap-3">
          {orderUrl ? (
            <>
              <div className="rounded-lg border bg-white p-4">
                <QRCodeSVG value={orderUrl} size={200} />
              </div>
              <Input readOnly value={orderUrl} onFocus={(e) => e.currentTarget.select()} />
              <p className="text-muted-foreground text-center text-sm">
                Customers scan this to browse the menu and send an order request for approval. Print it and place it
                on the table.
              </p>
            </>
          ) : (
            <p className="text-muted-foreground text-center text-sm">
              This table doesn't have a QR code yet. Regenerate one below before printing.
            </p>
          )}
        </div>
        <DialogFooter>
          <ConfirmDialog
            trigger={
              <Button variant="destructive" disabled={regenerating}>
                {regenerating ? 'Regenerating…' : 'Regenerate code'}
              </Button>
            }
            title="Regenerate this table's QR code?"
            description="The current printed code will stop working immediately. You'll need to print and replace it."
            confirmLabel="Regenerate"
            variant="destructive"
            onConfirm={handleRegenerate}
          />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function AdminTablesPage() {
  const restaurantId = useRestaurantId()
  const restaurantModuleEnabled = useModuleGuard('restaurant')
  const queryClient = useQueryClient()
  const [view, setView] = useState<'grid' | 'list'>('grid')

  const tablesQuery = useQuery({
    queryKey: ['tables', restaurantId],
    queryFn: () => listTables(restaurantId),
  })
  const occupiedTableIds = (tablesQuery.data ?? [])
    .filter((t) => t.status === 'OCCUPIED' || t.status === 'BILL_REQUESTED')
    .map((t) => t.id)
  const activeOrdersQuery = useQuery({
    queryKey: ['activeOrdersForTables', occupiedTableIds],
    queryFn: () => listActiveOrdersForTables(occupiedTableIds),
    enabled: occupiedTableIds.length > 0,
  })
  const orderByTableId = new Map((activeOrdersQuery.data ?? []).map((o): [string, Order] => [o.table_id!, o]))

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['tables', restaurantId] })
    void queryClient.invalidateQueries({ queryKey: ['activeOrdersForTables'] })
  }

  function mergeCandidatesFor(tableId: string) {
    return (tablesQuery.data ?? [])
      .filter((t) => t.id !== tableId && orderByTableId.has(t.id))
      .map((t) => ({ table: t, orderId: orderByTableId.get(t.id)!.id }))
  }

  async function handleArchive(id: string) {
    try {
      await archiveTable(id)
      toast.success('Table archived')
      refresh()
    } catch (error) {
      logClientError('TablesPage.handleArchive', error)
      toast.error(getErrorMessage(error, 'Could not archive table'))
    }
  }

  async function handleClearTable(table: RestaurantTable) {
    try {
      await closeTable(table.id)
      toast.success(`${table.table_number} cleared`)
      refresh()
    } catch (error) {
      logClientError('TablesPage.handleClearTable', error)
      toast.error(getErrorMessage(error, 'Could not clear table'))
    }
  }

  function canClear(table: RestaurantTable) {
    if (table.status === 'AVAILABLE' || table.status === 'RESERVED') return false
    const activeOrder = orderByTableId.get(table.id)
    return !activeOrder || activeOrder.order_status === 'BILL_REQUESTED'
  }

  if (!restaurantModuleEnabled) return <ModuleDisabledNotice module="restaurant" />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Tables"
        actions={
          <>
            <div className="flex items-center rounded-lg border p-0.5">
              <Button variant={view === 'grid' ? 'secondary' : 'ghost'} size="icon-sm" onClick={() => setView('grid')} type="button" aria-label="Grid view">
                <Grid2x2 />
              </Button>
              <Button variant={view === 'list' ? 'secondary' : 'ghost'} size="icon-sm" onClick={() => setView('list')} type="button" aria-label="List view">
                <LayoutList />
              </Button>
            </div>
            <TableFormDialog
              onSaved={refresh}
              trigger={
                <Button>
                  <Plus /> New table
                </Button>
              }
            />
          </>
        }
      />

      {tablesQuery.isLoading && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      )}

      {tablesQuery.isError && (
        <EmptyState title="Couldn't load tables" description={(tablesQuery.error as Error).message} />
      )}

      {tablesQuery.data?.length === 0 && (
        <EmptyState title="No tables yet" description="Create your first table to start seating guests." />
      )}

      {tablesQuery.data && tablesQuery.data.length > 0 && view === 'grid' && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {tablesQuery.data.map((table) => (
            <Card key={table.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>{table.table_number}</CardTitle>
                  <StatusBadge status={table.status} />
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 text-sm">
                <p className="text-muted-foreground flex items-center gap-1.5">
                  <Users className="size-3.5" /> Seats {table.capacity}
                  {table.current_customer_count ? ` · ${table.current_customer_count} seated` : ''}
                </p>
                {table.location && <p className="text-muted-foreground">{table.location}</p>}
                <div className="mt-1 flex flex-wrap gap-2">
                  <TableFormDialog table={table} onSaved={refresh} trigger={<Button variant="outline" size="sm">Edit</Button>} />
                  <TableQrDialog table={table} onChanged={refresh} />
                  {orderByTableId.has(table.id) && mergeCandidatesFor(table.id).length > 0 && (
                    <MergeTableDialog
                      table={table}
                      orderId={orderByTableId.get(table.id)!.id}
                      candidates={mergeCandidatesFor(table.id)}
                      onDone={refresh}
                    />
                  )}
                  {canClear(table) && (
                    <Button variant="outline" size="sm" onClick={() => handleClearTable(table)}>
                      Clear
                    </Button>
                  )}
                  <ConfirmDialog
                    trigger={<Button variant="ghost" size="sm">Archive</Button>}
                    title={`Archive ${table.table_number}?`}
                    description="Archived tables are hidden from service staff and admin views."
                    confirmLabel="Archive"
                    variant="destructive"
                    onConfirm={() => handleArchive(table.id)}
                  />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {tablesQuery.data && tablesQuery.data.length > 0 && view === 'list' && (
        <Card>
          <CardContent className="divide-y p-0">
            {tablesQuery.data.map((table) => (
              <div key={table.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="flex items-center gap-4">
                  <span className="w-20 font-medium">{table.table_number}</span>
                  <span className="text-muted-foreground w-24 text-sm">Seats {table.capacity}</span>
                  <span className="text-muted-foreground text-sm">{table.location ?? '—'}</span>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={table.status} />
                  <TableFormDialog table={table} onSaved={refresh} trigger={<Button variant="outline" size="sm">Edit</Button>} />
                  <TableQrDialog table={table} onChanged={refresh} />
                  {orderByTableId.has(table.id) && mergeCandidatesFor(table.id).length > 0 && (
                    <MergeTableDialog
                      table={table}
                      orderId={orderByTableId.get(table.id)!.id}
                      candidates={mergeCandidatesFor(table.id)}
                      onDone={refresh}
                    />
                  )}
                  {canClear(table) && (
                    <Button variant="outline" size="sm" onClick={() => handleClearTable(table)}>
                      Clear
                    </Button>
                  )}
                  <ConfirmDialog
                    trigger={<Button variant="ghost" size="sm">Archive</Button>}
                    title={`Archive ${table.table_number}?`}
                    confirmLabel="Archive"
                    variant="destructive"
                    onConfirm={() => handleArchive(table.id)}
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
