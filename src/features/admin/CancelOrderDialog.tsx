import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { cancelOrder } from '@/services/orders'

export function CancelOrderDialog({ orderId, onCancelled }: { orderId: string; onCancelled: () => void }) {
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (!reason.trim()) {
      toast.error('A cancellation reason is required')
      return
    }
    setSubmitting(true)
    try {
      await cancelOrder(orderId, reason.trim())
      toast.success('Order cancelled')
      setOpen(false)
      onCancelled()
    } catch (error) {
      logClientError('CancelOrderDialog.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not cancel order'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="destructive" size="sm" onClick={() => setOpen(true)}>
        Cancel order
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel order</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label>Reason</Label>
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why is this order being cancelled?" />
        </div>
        <DialogFooter>
          <Button variant="destructive" onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Cancelling…' : 'Confirm cancellation'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
