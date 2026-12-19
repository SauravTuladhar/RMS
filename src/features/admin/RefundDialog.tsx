import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { processRefund, type Payment } from '@/services/billing'

export function RefundDialog({ payment, onDone }: { payment: Payment; onDone: () => void }) {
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
      logClientError('RefundDialog.handleSubmit', error)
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
