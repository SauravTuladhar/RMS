import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { resumeHeldOrder, type RestaurantTable } from '@/services/tables'

export function ResumeHeldOrderDialog({
  orderId,
  availableTables,
  onDone,
}: {
  orderId: string
  availableTables: RestaurantTable[]
  onDone: () => void
}) {
  const [open, setOpen] = useState(false)
  const [tableId, setTableId] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (!tableId) {
      toast.error('Pick a table to seat this order at')
      return
    }
    setSubmitting(true)
    try {
      await resumeHeldOrder(orderId, tableId, null)
      toast.success('Order resumed')
      setOpen(false)
      onDone()
    } catch (error) {
      logClientError('ResumeHeldOrderDialog.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not resume order'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button size="sm" onClick={() => setOpen(true)}>
        Resume
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Resume held order</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-1.5">
          <Label>Seat at table</Label>
          <Select value={tableId} onValueChange={setTableId}>
            <SelectTrigger>
              <SelectValue placeholder="Select a table" />
            </SelectTrigger>
            <SelectContent>
              {availableTables.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.table_number}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Resuming…' : 'Resume order'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
