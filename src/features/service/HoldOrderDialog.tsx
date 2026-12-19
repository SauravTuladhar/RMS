import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { holdOrder } from '@/services/tables'

export function HoldOrderDialog({ orderId, onDone }: { orderId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [minutes, setMinutes] = useState('60')
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    const parsed = Number(minutes)
    if (!parsed || parsed <= 0) {
      toast.error('Enter a positive number of minutes')
      return
    }
    setSubmitting(true)
    try {
      await holdOrder(orderId, parsed, note.trim() || null)
      toast.success('Table held — it is now available for other guests')
      setOpen(false)
      onDone()
    } catch (error) {
      logClientError('HoldOrderDialog.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not hold order'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="outline" className="flex-1" onClick={() => setOpen(true)}>
        Hold table
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Hold this order</DialogTitle>
        </DialogHeader>
        <p className="text-muted-foreground text-sm">
          The table is freed immediately for other guests. The bill stays open until the customer returns and the
          order is resumed from Orders → Held.
        </p>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="hold_minutes">Expected return (minutes)</Label>
          <Input id="hold_minutes" type="number" min={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="hold_note">Note (optional)</Label>
          <Input id="hold_note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Stepped out, back soon" />
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Holding…' : 'Hold table'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
