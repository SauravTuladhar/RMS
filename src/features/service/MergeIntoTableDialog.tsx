import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { mergeTables, type RestaurantTable } from '@/services/tables'

export function MergeIntoTableDialog({
  orderId,
  candidates,
  onDone,
}: {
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
      toast.success('Tables merged')
      setOpen(false)
      onDone()
    } catch (error) {
      logClientError('MergeIntoTableDialog.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not merge tables'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <Button variant="outline" className="flex-1" onClick={() => setOpen(true)}>
        Merge into…
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Merge into another table</DialogTitle>
        </DialogHeader>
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
