import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import {
  approveCustomerOrderRequest,
  rejectCustomerOrderRequest,
  type CustomerOrderRequest,
} from '@/services/customerRequests'
import { getMenuItemAndVariantNames } from '@/services/menu'
import { type RestaurantTable } from '@/services/tables'

type MenuLookup = Map<string, string>

function RequestItemsPreview({ items, lookup }: { items: CustomerOrderRequest['items']; lookup: MenuLookup }) {
  return (
    <div className="flex flex-col gap-1.5">
      {items.map((item, i) => (
        <div key={i} className="text-sm">
          <span className="font-medium">
            {item.quantity}× {lookup.get(item.menu_item_id) ?? 'Unknown item'}
            {item.variant_id ? ` (${lookup.get(item.variant_id) ?? 'variant'})` : ''}
          </span>
          {item.special_instructions && (
            <span className="text-muted-foreground italic"> — {item.special_instructions}</span>
          )}
          {item.addon_ids.length > 0 && (
            <span className="text-muted-foreground"> · {item.addon_ids.length} add-on(s)</span>
          )}
        </div>
      ))}
    </div>
  )
}

export function ReviewCustomerRequestDialog({
  table,
  requests,
  open,
  onOpenChange,
  onDone,
}: {
  table: RestaurantTable
  requests: CustomerOrderRequest[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onDone: () => void
}) {
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [submittingId, setSubmittingId] = useState<string | null>(null)

  const menuItemIds = [...new Set(requests.flatMap((r) => r.items.map((i) => i.menu_item_id)))]
  const variantIds = [...new Set(requests.flatMap((r) => r.items.flatMap((i) => (i.variant_id ? [i.variant_id] : []))))]

  const lookupQuery = useQuery({
    queryKey: ['customerRequestMenuLookup', menuItemIds, variantIds],
    queryFn: (): Promise<MenuLookup> => getMenuItemAndVariantNames(menuItemIds, variantIds),
    enabled: open,
  })

  async function handleApprove(requestId: string) {
    setSubmittingId(requestId)
    try {
      await approveCustomerOrderRequest(requestId)
      toast.success('Order approved and sent to the kitchen')
      onDone()
    } catch (error) {
      logClientError('ReviewCustomerRequestDialog.handleApprove', error)
      toast.error(getErrorMessage(error, 'Could not approve order'))
    } finally {
      setSubmittingId(null)
    }
  }

  async function handleReject(requestId: string) {
    if (!reason.trim()) {
      toast.error('Enter a reason for the customer')
      return
    }
    setSubmittingId(requestId)
    try {
      await rejectCustomerOrderRequest(requestId, reason.trim())
      toast.success('Request rejected')
      setRejectingId(null)
      setReason('')
      onDone()
    } catch (error) {
      logClientError('ReviewCustomerRequestDialog.handleReject', error)
      toast.error(getErrorMessage(error, 'Could not reject request'))
    } finally {
      setSubmittingId(null)
    }
  }

  const lookup = lookupQuery.data ?? new Map()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Self-order requests — {table.table_number}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {requests.map((request) => (
            <div key={request.id} className="flex flex-col gap-2 rounded-lg border p-3">
              <div className="text-muted-foreground text-sm">
                {request.customer_name ?? 'Guest'} · {request.customer_count ?? '—'} guests
              </div>
              <RequestItemsPreview items={request.items} lookup={lookup} />
              {rejectingId === request.id ? (
                <div className="flex flex-col gap-2">
                  <Input
                    placeholder="Reason for the customer"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      className="flex-1"
                      onClick={() => {
                        setRejectingId(null)
                        setReason('')
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="destructive"
                      className="flex-1"
                      disabled={submittingId === request.id}
                      onClick={() => void handleReject(request.id)}
                    >
                      Confirm reject
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    className="flex-1"
                    disabled={submittingId === request.id}
                    onClick={() => setRejectingId(request.id)}
                  >
                    Reject
                  </Button>
                  <Button
                    className="flex-1"
                    disabled={submittingId === request.id}
                    onClick={() => void handleApprove(request.id)}
                  >
                    Approve
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  )
}
