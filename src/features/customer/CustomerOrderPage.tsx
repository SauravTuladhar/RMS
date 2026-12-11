import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { StatusBadge } from '@/components/common/StatusBadge'
import { CartDrawer } from '@/features/waiter/CartDrawer'
import { MenuBrowser } from '@/features/waiter/MenuBrowser'
import { useOrderCart } from '@/features/waiter/useOrderCart'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import {
  getCustomerOrderRequestStatus,
  resolveTableByQr,
  submitCustomerOrderRequest,
} from '@/services/customerOrdering'

function OrderStatusView({
  requestId,
  requestToken,
  onStartNewOrder,
}: {
  requestId: string
  requestToken: string
  onStartNewOrder: () => void
}) {
  const statusQuery = useQuery({
    queryKey: ['customerOrderRequestStatus', requestId, requestToken],
    queryFn: () => getCustomerOrderRequestStatus(requestId, requestToken),
    refetchInterval: 4000,
  })

  const result = statusQuery.data

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 p-6 text-center">
      {!result && <Skeleton className="h-24 w-full" />}

      {result?.status === 'PENDING' && (
        <>
          <h1 className="text-xl font-semibold">Sent to your waiter</h1>
          <p className="text-muted-foreground text-sm">
            Your order request is waiting for approval. This page will update automatically.
          </p>
        </>
      )}

      {result?.status === 'APPROVED' && (
        <>
          <h1 className="text-xl font-semibold">Order approved!</h1>
          <p className="text-muted-foreground text-sm">Your order is on its way to the kitchen.</p>
          {result.order_status && <StatusBadge status={result.order_status} />}
        </>
      )}

      {result?.status === 'REJECTED' && (
        <>
          <h1 className="text-xl font-semibold">Order not accepted</h1>
          <p className="text-muted-foreground text-sm">
            {result.rejection_reason || 'Please ask a staff member for help.'}
          </p>
          <Button onClick={onStartNewOrder}>Start a new order</Button>
        </>
      )}
    </div>
  )
}

function isMissingParam(value: string | undefined): boolean {
  return !value || value === 'undefined' || value === 'null'
}

export function CustomerOrderPage() {
  const { tableId, qrToken } = useParams<{ tableId: string; qrToken: string }>()
  const cart = useOrderCart()
  const [cartOpen, setCartOpen] = useState(false)
  const [customerName, setCustomerName] = useState('')
  const [customerCount, setCustomerCount] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submittedRequest, setSubmittedRequest] = useState<{ requestId: string; requestToken: string } | null>(null)

  const paramsValid = !isMissingParam(tableId) && !isMissingParam(qrToken)

  const tableQuery = useQuery({
    queryKey: ['resolveTableByQr', tableId, qrToken],
    queryFn: () => resolveTableByQr(tableId!, qrToken!),
    enabled: paramsValid,
    retry: false,
  })

  async function handleSubmit() {
    if (!tableQuery.data) return
    setSubmitting(true)
    try {
      const result = await submitCustomerOrderRequest({
        tableId: tableQuery.data.table_id,
        qrToken: qrToken!,
        customerName: customerName.trim() || null,
        customerCount: Number(customerCount) || null,
        items: cart.toOrderItemInputs(),
      })
      setSubmittedRequest({ requestId: result.request_id, requestToken: result.request_token })
      setCartOpen(false)
    } catch (error) {
      logClientError('CustomerOrderPage.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not send your order'))
    } finally {
      setSubmitting(false)
    }
  }

  if (!paramsValid || tableQuery.isError) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <EmptyState
          title="This QR code isn't valid"
          description="Ask a staff member to scan or print a fresh code for this table."
        />
      </div>
    )
  }

  if (tableQuery.isLoading) {
    return (
      <div className="flex flex-col gap-3 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64" />
      </div>
    )
  }

  if (submittedRequest) {
    return (
      <OrderStatusView
        requestId={submittedRequest.requestId}
        requestToken={submittedRequest.requestToken}
        onStartNewOrder={() => {
          cart.clear()
          setSubmittedRequest(null)
        }}
      />
    )
  }

  const table = tableQuery.data!

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-4 pb-28">
      <div className="flex flex-col gap-1">
        <h1 className="text-xl font-semibold">{table.restaurant_name}</h1>
        <p className="text-muted-foreground text-sm">Table {table.table_number} · Order from your phone</p>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="customer_name">Your name (optional)</Label>
          <Input id="customer_name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="customer_count">Guests (optional)</Label>
          <Input
            id="customer_count"
            type="number"
            min={1}
            value={customerCount}
            onChange={(e) => setCustomerCount(e.target.value)}
          />
        </div>
      </div>

      <MenuBrowser restaurantId={table.restaurant_id} mode="order" onAddToCart={cart.addLine} />

      <div className="fixed inset-x-0 bottom-0 flex justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <CartDrawer
          cart={cart}
          open={cartOpen}
          onOpenChange={setCartOpen}
          submitLabel="Send order to waiter"
          submitting={submitting}
          onSubmit={handleSubmit}
        />
      </div>
    </div>
  )
}
