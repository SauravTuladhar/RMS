import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { EmptyState } from '@/components/common/EmptyState'
import { StatusBadge } from '@/components/common/StatusBadge'
import { RefundDialog } from '@/features/admin/RefundDialog'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { getInvoiceWithItems, listPayments, listRefundsForPayments, recordPayment } from '@/services/billing'

const PAYMENT_METHODS = ['CASH', 'CARD', 'ESEWA', 'KHALTI', 'BANK_TRANSFER', 'OTHER'] as const

export function InvoiceDetailDialog({ invoiceId, trigger }: { invoiceId: string; trigger: React.ReactNode }) {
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
      logClientError('InvoiceDetailDialog.handleRecordPayment', error)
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
                    <div className="flex gap-2">
                      <Input
                        placeholder="Amount"
                        type="number"
                        step="0.01"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        className="flex-1"
                      />
                      <Button type="button" variant="outline" onClick={() => setAmount(remaining.toFixed(2))}>
                        Full
                      </Button>
                    </div>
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
