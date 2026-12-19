import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { forceCloseOrder } from '@/services/tables'

export function ForceCloseOrderDialog({ orderId, onDone }: { orderId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (!reason.trim()) {
      toast.error('A reason is required to force-close an order')
      return
    }
    setSubmitting(true)
    try {
      await forceCloseOrder(orderId, reason.trim())
      toast.success('Order force-closed')
      setOpen(false)
      onDone()
    } catch (error) {
      logClientError('ForceCloseOrderDialog.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not force-close order'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        Force close
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Force close order</DialogTitle>
        </DialogHeader>
        <p className="text-muted-foreground text-sm">
          Frees the table even though the bill isn't fully paid. Any invoice stays unpaid/partially paid for
          follow-up — this does not record a payment.
        </p>
        <div className="flex flex-col gap-1.5">
          <Label>Reason (required)</Label>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this being force-closed?" />
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Closing…' : 'Confirm force close'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
