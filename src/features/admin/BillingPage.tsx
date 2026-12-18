import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Receipt as ReceiptIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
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
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { StatusBadge } from '@/components/common/StatusBadge'
import { usePendingInvoiceCount } from '@/hooks/usePendingInvoiceCount'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { applyDiscount, applyTableHourlyCharge, removeTableHourlyCharge } from '@/services/orders'
import { getSettings } from '@/services/settings'
import { listTables } from '@/services/tables'
import {
  createDiscount,
  generateInvoice,
  getInvoiceWithItems,
  listBillableOrders,
  listDiscounts,
  listInvoices,
  listPayments,
  listRefundsForPayments,
  listTableHourlyRates,
  processRefund,
  recordPayment,
  updateDiscount,
  type Discount,
  type Payment,
} from '@/services/billing'

const DISCOUNT_TYPES = ['PERCENTAGE', 'FIXED_AMOUNT'] as const
const PAYMENT_METHODS = ['CASH', 'CARD', 'ESEWA', 'KHALTI', 'BANK_TRANSFER', 'OTHER'] as const
// Radix's Select.Item forbids an empty-string value (it's reserved for "no selection"),
// so "no discount" needs its own sentinel instead of "".
const NO_DISCOUNT = 'none'

function useTicker(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

function HourlyChargeControl({ orderId, occupiedAt, onDone }: { orderId: string; occupiedAt: string; onDone: () => void }) {
  const restaurantId = useRestaurantId()
  const now = useTicker(30000)
  const [choice, setChoice] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const ratesQuery = useQuery({
    queryKey: ['tableHourlyRates', restaurantId],
    queryFn: () => listTableHourlyRates(restaurantId),
  })
  const rates = ratesQuery.data ?? []

  const hoursElapsed = (now - new Date(occupiedAt).getTime()) / 3_600_000

  async function handleApply() {
    const rate = Number(choice)
    if (!rate || rate <= 0) {
      toast.error('Choose an hourly rate')
      return
    }
    setSubmitting(true)
    try {
      await applyTableHourlyCharge(orderId, rate)
      toast.success('Hourly charge applied')
      onDone()
    } catch (error) {
      logClientError('BillingPage.handleApplyHourlyCharge', error)
      toast.error(getErrorMessage(error, 'Could not apply hourly charge'))
    } finally {
      setSubmitting(false)
    }
  }

  if (rates.length === 0) {
    return (
      <span className="text-muted-foreground text-sm">
        Occupied {hoursElapsed.toFixed(1)} hrs · no hourly rates configured yet (set them up in Settings)
      </span>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">Occupied {hoursElapsed.toFixed(1)} hrs ·</span>
      <Select value={choice} onValueChange={setChoice}>
        <SelectTrigger className="w-36">
          <SelectValue placeholder="Rate" />
        </SelectTrigger>
        <SelectContent>
          {rates.map((r) => (
            <SelectItem key={r.id} value={String(r.rate)}>
              {formatNPR(r.rate)}/hr
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button variant="outline" size="sm" onClick={handleApply} disabled={submitting}>
        Apply hourly charge
      </Button>
    </div>
  )
}

function ToInvoiceTab() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const [discountChoice, setDiscountChoice] = useState<Record<string, string>>({})

  const ordersQuery = useQuery({
    queryKey: ['billableOrders', restaurantId],
    queryFn: () => listBillableOrders(restaurantId),
  })
  const discountsQuery = useQuery({
    queryKey: ['discounts', restaurantId],
    queryFn: () => listDiscounts(restaurantId),
  })
  const settingsQuery = useQuery({ queryKey: ['settings', restaurantId], queryFn: () => getSettings(restaurantId) })
  const tablesQuery = useQuery({ queryKey: ['tables', restaurantId], queryFn: () => listTables(restaurantId) })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['billableOrders', restaurantId] })
    void queryClient.invalidateQueries({ queryKey: ['invoices', restaurantId] })
  }

  async function handleRemoveHourlyCharge(orderId: string) {
    try {
      await removeTableHourlyCharge(orderId)
      toast.success('Hourly charge removed')
      refresh()
    } catch (error) {
      logClientError('BillingPage.handleRemoveHourlyCharge', error)
      toast.error(getErrorMessage(error, 'Could not remove hourly charge'))
    }
  }

  async function handleApplyDiscount(orderId: string) {
    const order = (ordersQuery.data ?? []).find((o) => o.id === orderId)
    const selected = discountChoice[orderId] ?? order?.discount_id ?? NO_DISCOUNT
    const discountId = selected === NO_DISCOUNT ? null : selected
    try {
      await applyDiscount(orderId, discountId)
      toast.success(discountId ? 'Discount applied' : 'Discount removed')
      refresh()
    } catch (error) {
      logClientError('BillingPage.handleApplyDiscount', error)
      toast.error(getErrorMessage(error, 'Could not apply discount'))
    }
  }

  async function handleGenerateInvoice(orderId: string) {
    try {
      await generateInvoice(orderId)
      toast.success('Invoice generated')
      refresh()
    } catch (error) {
      logClientError('BillingPage.handleGenerateInvoice', error)
      toast.error(getErrorMessage(error, 'Could not generate invoice'))
    }
  }

  if (ordersQuery.isLoading) return <Skeleton className="h-40" />
  if (ordersQuery.isError) return <EmptyState title="Couldn't load orders" description={(ordersQuery.error as Error).message} />

  const orders = ordersQuery.data ?? []
  const discounts = (discountsQuery.data ?? []).filter((d) => d.is_active)
  const tableById = new Map((tablesQuery.data ?? []).map((t) => [t.id, t]))
  const hourlyChargeEnabled = settingsQuery.data?.hourly_table_charge_enabled ?? false

  if (orders.length === 0) {
    return <EmptyState title="Nothing to invoice" description="Orders that are served or ready for billing will show up here." />
  }

  return (
    <div className="flex flex-col gap-3">
      {orders.map((order) => {
        const table = order.table_id ? tableById.get(order.table_id) : undefined
        return (
          <Card key={order.id}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Order {order.order_number}</CardTitle>
                <StatusBadge status={order.order_status} />
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-muted-foreground text-sm">
                  {order.customer_name ?? 'Walk-in'} · {formatNPR(order.total_amount)}
                </div>
                <div className="flex items-center gap-2">
                  <Select
                    value={discountChoice[order.id] ?? order.discount_id ?? NO_DISCOUNT}
                    onValueChange={(v) => setDiscountChoice((prev) => ({ ...prev, [order.id]: v }))}
                  >
                    <SelectTrigger className="w-40">
                      <SelectValue placeholder="No discount" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_DISCOUNT}>No discount</SelectItem>
                      {discounts.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="sm" onClick={() => handleApplyDiscount(order.id)}>
                    Apply
                  </Button>
                  <Button size="sm" onClick={() => handleGenerateInvoice(order.id)}>
                    Generate invoice
                  </Button>
                </div>
              </div>
              {hourlyChargeEnabled && table?.occupied_at && order.hourly_charge_amount != null && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm">
                  <span>
                    Table charge: {order.hourly_occupied_hours} hrs × {formatNPR(order.hourly_rate ?? 0)}/hr ={' '}
                    {formatNPR(order.hourly_charge_amount)}
                  </span>
                  <Button variant="ghost" size="sm" onClick={() => handleRemoveHourlyCharge(order.id)}>
                    Remove
                  </Button>
                </div>
              )}
              {hourlyChargeEnabled && table?.occupied_at && order.hourly_charge_amount == null && (
                <HourlyChargeControl orderId={order.id} occupiedAt={table.occupied_at} onDone={refresh} />
              )}
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

function RefundDialog({ payment, onDone }: { payment: Payment; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState(String(payment.amount))
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (!reason.trim()) {
      toast.error('A reason is required')
      return
    }
    setSubmitting(true)
    try {
      await processRefund(payment.id, Number(amount) || 0, reason.trim())
      toast.success('Refund recorded')
      setOpen(false)
      onDone()
    } catch (error) {
      logClientError('BillingPage.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not process refund'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">
          Refund
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Refund payment</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="refund_amount">Amount</Label>
            <Input id="refund_amount" type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="refund_reason">Reason</Label>
            <Textarea id="refund_reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting} variant="destructive">
            {submitting ? 'Processing…' : 'Process refund'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function InvoiceDetailDialog({ invoiceId, trigger }: { invoiceId: string; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<(typeof PAYMENT_METHODS)[number]>('CASH')
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const detailQuery = useQuery({
    queryKey: ['invoiceDetail', invoiceId],
    queryFn: () => getInvoiceWithItems(invoiceId),
    enabled: open,
  })
  const paymentsQuery = useQuery({
    queryKey: ['payments', invoiceId],
    queryFn: () => listPayments(invoiceId),
    enabled: open,
  })
  const refundsQuery = useQuery({
    queryKey: ['refunds', invoiceId, paymentsQuery.data?.map((p) => p.id).join(',')],
    queryFn: () => listRefundsForPayments((paymentsQuery.data ?? []).map((p) => p.id)),
    enabled: open && !!paymentsQuery.data,
  })

  function refresh() {
    void detailQuery.refetch()
    void paymentsQuery.refetch()
    void refundsQuery.refetch()
  }

  const payments = paymentsQuery.data ?? []
  const refunds = refundsQuery.data ?? []
  const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0)
  const totalRefunded = refunds.reduce((sum, r) => sum + r.amount, 0)
  const remaining = (detailQuery.data?.invoice.total_amount ?? 0) - totalPaid + totalRefunded

  async function handleRecordPayment() {
    if (!detailQuery.data) return
    const value = Number(amount)
    if (!value || value <= 0) {
      toast.error('Enter a valid amount')
      return
    }
    setSubmitting(true)
    try {
      await recordPayment({ invoiceId, amount: value, method, referenceNumber: reference.trim() || null, notes: notes.trim() || null })
      toast.success('Payment recorded')
      setAmount('')
      setReference('')
      setNotes('')
      refresh()
    } catch (error) {
      logClientError('BillingPage.handleRecordPayment', error)
      toast.error(getErrorMessage(error, 'Could not record payment'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        {detailQuery.isLoading ? (
          <Skeleton className="h-64" />
        ) : detailQuery.data ? (
          <div id="invoice-print-area" className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle>Invoice {detailQuery.data.invoice.invoice_number}</DialogTitle>
            </DialogHeader>

            <div className="text-muted-foreground text-sm">
              <div>Table: {detailQuery.data.invoice.table_number_snapshot ?? '—'}</div>
              <div>Service: {detailQuery.data.invoice.waiter_name_snapshot ?? '—'}</div>
              <div>Customer: {detailQuery.data.invoice.customer_name_snapshot ?? 'Walk-in'}</div>
            </div>

            <div className="flex flex-col gap-1.5">
              {detailQuery.data.items.map((item) => (
                <div key={item.id} className="flex items-center justify-between text-sm">
                  <span>
                    {item.quantity}× {item.item_name}
                    {item.variant_name ? ` (${item.variant_name})` : ''}
                  </span>
                  <span>{formatNPR(item.line_total)}</span>
                </div>
              ))}
            </div>

            <Separator />

            <div className="flex flex-col gap-1 text-sm">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatNPR(detailQuery.data.invoice.subtotal)}</span>
              </div>
              {detailQuery.data.invoice.hourly_charge_amount_snapshot != null && (
                <div className="flex justify-between">
                  <span>
                    Table hourly charge ({detailQuery.data.invoice.hourly_occupied_hours_snapshot} hrs ×{' '}
                    {formatNPR(detailQuery.data.invoice.hourly_rate_snapshot ?? 0)}/hr)
                  </span>
                  <span>{formatNPR(detailQuery.data.invoice.hourly_charge_amount_snapshot)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Discount</span>
                <span>-{formatNPR(detailQuery.data.invoice.discount_amount)}</span>
              </div>
              <div className="flex justify-between">
                <span>Service charge ({detailQuery.data.invoice.service_charge_percent_snapshot}%)</span>
                <span>{formatNPR(detailQuery.data.invoice.service_charge_amount)}</span>
              </div>
              <div className="flex justify-between">
                <span>Tax ({detailQuery.data.invoice.tax_percent_snapshot}%)</span>
                <span>{formatNPR(detailQuery.data.invoice.tax_amount)}</span>
              </div>
              <div className="flex justify-between font-medium">
                <span>Total</span>
                <span>{formatNPR(detailQuery.data.invoice.total_amount)}</span>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <StatusBadge status={detailQuery.data.invoice.payment_status} />
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                Print
              </Button>
            </div>

            <Separator />

            <div className="flex flex-col gap-2">
              <Label>Payment history</Label>
              {payments.length === 0 ? (
                <p className="text-muted-foreground text-sm">No payments yet.</p>
              ) : (
                payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-sm">
                    <span>
                      {formatNPR(p.amount)} · {p.method} · {format(new Date(p.paid_at), 'MMM d, h:mm a')}
                    </span>
                    <RefundDialog payment={p} onDone={refresh} />
                  </div>
                ))
              )}
            </div>

            {remaining > 0 && (
              <>
                <Separator />
                <div className="flex flex-col gap-2">
                  <Label>Record payment — remaining {formatNPR(remaining)}</Label>
                  <div className="grid grid-cols-2 gap-2">
                    <Input placeholder="Amount" type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
                    <Select value={method} onValueChange={(v) => setMethod(v as (typeof PAYMENT_METHODS)[number])}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PAYMENT_METHODS.map((m) => (
                          <SelectItem key={m} value={m}>
                            {m}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Input placeholder="Reference number (optional)" value={reference} onChange={(e) => setReference(e.target.value)} />
                  <Textarea placeholder="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
                  <Button onClick={handleRecordPayment} disabled={submitting}>
                    {submitting ? 'Recording…' : 'Record payment'}
                  </Button>
                </div>
              </>
            )}
          </div>
        ) : (
          <EmptyState title="Couldn't load invoice" />
        )}
      </DialogContent>
    </Dialog>
  )
}

function InvoicesTab() {
  const restaurantId = useRestaurantId()
  const invoicesQuery = useQuery({
    queryKey: ['invoices', restaurantId],
    queryFn: () => listInvoices(restaurantId),
  })

  if (invoicesQuery.isLoading) return <Skeleton className="h-40" />
  if (invoicesQuery.isError) return <EmptyState title="Couldn't load invoices" description={(invoicesQuery.error as Error).message} />

  const invoices = invoicesQuery.data ?? []
  if (invoices.length === 0) return <EmptyState title="No invoices yet" />

  return (
    <Card>
      <CardContent className="divide-y p-0">
        {invoices.map((invoice) => (
          <div key={invoice.id} className="flex items-center justify-between gap-4 px-4 py-3">
            <div className="flex flex-col">
              <span className="font-medium">{invoice.invoice_number}</span>
              <span className="text-muted-foreground text-xs">
                {invoice.customer_name_snapshot ?? 'Walk-in'} · {format(new Date(invoice.created_at), 'MMM d, h:mm a')}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium">{formatNPR(invoice.total_amount)}</span>
              <StatusBadge status={invoice.payment_status} />
              <InvoiceDetailDialog invoiceId={invoice.id} trigger={<Button variant="outline" size="sm">View</Button>} />
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function DiscountFormDialog({ discount, trigger, onSaved }: { discount?: Discount; trigger: React.ReactNode; onSaved: () => void }) {
  const restaurantId = useRestaurantId()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState(discount?.name ?? '')
  const [type, setType] = useState<(typeof DISCOUNT_TYPES)[number]>(discount?.type ?? 'PERCENTAGE')
  const [value, setValue] = useState(String(discount?.value ?? ''))
  const [requiresAuth, setRequiresAuth] = useState(discount?.requires_authorization ?? false)
  const [isActive, setIsActive] = useState(discount?.is_active ?? true)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (!name.trim() || !value) {
      toast.error('Name and value are required')
      return
    }
    setSubmitting(true)
    try {
      const patch = { name: name.trim(), type, value: Number(value), requires_authorization: requiresAuth, is_active: isActive }
      if (discount) {
        await updateDiscount(discount.id, patch)
      } else {
        await createDiscount({ ...patch, restaurant_id: restaurantId })
      }
      toast.success(discount ? 'Discount updated' : 'Discount created')
      setOpen(false)
      onSaved()
    } catch (error) {
      logClientError('BillingPage.handleSubmit', error)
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
          <DialogTitle>{discount ? 'Edit discount' : 'New discount'}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="discount_name">Name</Label>
            <Input id="discount_name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5">
              <Label>Type</Label>
              <Select value={type} onValueChange={(v) => setType(v as (typeof DISCOUNT_TYPES)[number])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DISCOUNT_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>
                      {t === 'PERCENTAGE' ? 'Percentage' : 'Fixed amount'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="discount_value">Value</Label>
              <Input id="discount_value" type="number" step="0.01" value={value} onChange={(e) => setValue(e.target.value)} />
            </div>
          </div>
          <div className="flex items-center justify-between">
            <Label>Requires authorization</Label>
            <Switch checked={requiresAuth} onCheckedChange={setRequiresAuth} />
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

function DiscountsTab() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const discountsQuery = useQuery({
    queryKey: ['discounts', restaurantId],
    queryFn: () => listDiscounts(restaurantId),
  })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['discounts', restaurantId] })
  }

  if (discountsQuery.isLoading) return <Skeleton className="h-40" />
  const discounts = discountsQuery.data ?? []

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <DiscountFormDialog onSaved={refresh} trigger={<Button size="sm">New discount</Button>} />
      </div>
      {discounts.length === 0 ? (
        <EmptyState title="No discounts yet" />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {discounts.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="flex flex-col">
                  <span className="font-medium">{d.name}</span>
                  <span className="text-muted-foreground text-xs">
                    {d.type === 'PERCENTAGE' ? `${d.value}%` : formatNPR(d.value)}
                    {d.requires_authorization ? ' · requires authorization' : ''}
                    {!d.is_active ? ' · inactive' : ''}
                  </span>
                </div>
                <DiscountFormDialog discount={d} onSaved={refresh} trigger={<Button variant="outline" size="sm">Edit</Button>} />
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

export function AdminBillingPage() {
  const restaurantId = useRestaurantId()
  const pendingInvoiceCountQuery = usePendingInvoiceCount(restaurantId)
  const pendingInvoiceCount = pendingInvoiceCountQuery.data ?? 0

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Billing" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard
          icon={ReceiptIcon}
          label="Awaiting invoice"
          value={pendingInvoiceCountQuery.isLoading ? '—' : String(pendingInvoiceCount)}
          warn={pendingInvoiceCount > 0}
        />
      </div>
      <Tabs defaultValue="to-invoice">
        <TabsList>
          <TabsTrigger value="to-invoice">To invoice</TabsTrigger>
          <TabsTrigger value="invoices">Invoices</TabsTrigger>
          <TabsTrigger value="discounts">Discounts</TabsTrigger>
        </TabsList>
        <TabsContent value="to-invoice">
          <ToInvoiceTab />
        </TabsContent>
        <TabsContent value="invoices">
          <InvoicesTab />
        </TabsContent>
        <TabsContent value="discounts">
          <DiscountsTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}
