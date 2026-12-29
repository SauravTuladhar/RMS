import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Clock, UtensilsCrossed, XCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { StatusBadge } from '@/components/common/StatusBadge'
import { CartDrawer } from '@/features/service/CartDrawer'
import { MenuBrowser } from '@/features/service/MenuBrowser'
import { useOrderCart } from '@/features/service/useOrderCart'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { playNotificationSound } from '@/lib/notificationSound'
import {
  getCustomerOrderRequestStatus,
  resolveTableByQr,
  submitCustomerOrderRequest,
} from '@/services/customerOrdering'
import { BillPaymentPanel } from '@/features/customer/BillPaymentPanel'

function sessionStorageKey(tableId: string): string {
  return `rms:order-request:${tableId}`
}

function OrderStatusView({
  requestId,
  requestToken,
  tableId,
  qrToken,
  onStartNewOrder,
}: {
  requestId: string
  requestToken: string
  tableId: string
  qrToken: string
  onStartNewOrder: () => void
}) {
  const statusQuery = useQuery({
    queryKey: ['customerOrderRequestStatus', requestId, requestToken],
    queryFn: () => getCustomerOrderRequestStatus(requestId, requestToken),
    refetchInterval: 4000,
  })

  const result = statusQuery.data
  const prevStatusRef = useRef<string | undefined>(undefined)

  useEffect(() => {
    const status = result?.status
    if (status && status !== 'PENDING' && prevStatusRef.current === 'PENDING') {
      playNotificationSound()
    }
    if (status) prevStatusRef.current = status
  }, [result?.status])

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 p-6 text-center">
      {!result && <Skeleton className="h-24 w-full" />}

      {result?.status === 'PENDING' && (
        <>
          <div className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Clock className="size-6" />
          </div>
          <h1 className="text-xl font-semibold">Sent to your service staff</h1>
          <p className="text-muted-foreground text-sm">
            Your order request is waiting for approval. This page will update automatically.
          </p>
        </>
      )}

      {result?.status === 'APPROVED' && (
        <>
          <div className="flex size-12 items-center justify-center rounded-full bg-success/10 text-success">
            <CheckCircle2 className="size-6" />
          </div>
          <h1 className="text-xl font-semibold">Order approved!</h1>
          <p className="text-muted-foreground text-sm">Your order is on its way to the kitchen.</p>
          {result.order_status && <StatusBadge status={result.order_status} />}
          {result.payment_token && (
            <BillPaymentPanel
              orderId={result.order_id!}
              paymentToken={result.payment_token}
              tableId={tableId}
              qrToken={qrToken}
            />
          )}
        </>
      )}

      {result?.status === 'REJECTED' && (
        <>
          <div className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <XCircle className="size-6" />
          </div>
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
  const [customerPhone, setCustomerPhone] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submittedRequest, setSubmittedRequest] = useState<{ requestId: string; requestToken: string } | null>(() => {
    if (isMissingParam(tableId)) return null
    try {
      const raw = sessionStorage.getItem(sessionStorageKey(tableId!))
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  })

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
        customerPhone: customerPhone.trim() || null,
        items: cart.toOrderItemInputs(),
      })
      const submitted = { requestId: result.request_id, requestToken: result.request_token }
      setSubmittedRequest(submitted)
      try {
        sessionStorage.setItem(sessionStorageKey(tableId!), JSON.stringify(submitted))
      } catch {
        // sessionStorage can throw in a private window / blocked storage --
        // the order still went through, it just won't survive a refresh.
      }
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
        tableId={tableId!}
        qrToken={qrToken!}
        onStartNewOrder={() => {
          cart.clear()
          try {
            sessionStorage.removeItem(sessionStorageKey(tableId!))
          } catch {
            // ignore -- see the setItem try/catch above
          }
          setSubmittedRequest(null)
        }}
      />
    )
  }

  const table = tableQuery.data!

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 p-4 pb-28">
      <div className="flex items-center gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <UtensilsCrossed className="size-5" />
        </div>
        <div className="flex flex-col gap-0.5">
          <h1 className="text-xl font-semibold">{table.restaurant_name}</h1>
          <p className="text-muted-foreground text-sm">Table {table.table_number} · Order from your phone</p>
        </div>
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
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="customer_phone">Phone number (optional)</Label>
          <Input
            id="customer_phone"
            type="tel"
            value={customerPhone}
            onChange={(e) => setCustomerPhone(e.target.value)}
          />
        </div>
      </div>

      <MenuBrowser restaurantId={table.restaurant_id} mode="order" onAddToCart={cart.addLine} />

      <div className="fixed inset-x-0 bottom-0 flex justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <CartDrawer
          cart={cart}
          open={cartOpen}
          onOpenChange={setCartOpen}
          submitLabel="Send order to service staff"
          submitting={submitting}
          onSubmit={handleSubmit}
        />
      </div>
    </div>
  )
}
