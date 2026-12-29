import { BadgeCheck, Loader2, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { verifyOrderGatewayPayment } from '@/services/customerOrdering'
import type { PaymentGateway } from '@/services/paymentGateway'

type VerifyState = 'verifying' | 'success' | 'failed'

export function OrderPaymentCallbackPage() {
  const [searchParams] = useSearchParams()
  const [state, setState] = useState<VerifyState>('verifying')
  const [reason, setReason] = useState<string | null>(null)

  const tableId = searchParams.get('table_id')
  const qrToken = searchParams.get('qr_token')
  const backToTableHref = tableId && qrToken ? `/order/${tableId}/${qrToken}` : null

  useEffect(() => {
    const intentId = searchParams.get('intent_id')
    const gateway = searchParams.get('gateway') as PaymentGateway | null
    if (!intentId || (gateway !== 'ESEWA' && gateway !== 'KHALTI')) {
      // Deliberate: reports a bad callback URL once, on mount.
      // eslint-disable-next-line react/set-state-in-effect
      setState('failed')
      setReason('Missing payment details in the callback URL.')
      return
    }

    const rawParams: Record<string, string> = {}
    searchParams.forEach((value, key) => {
      rawParams[key] = value
    })

    verifyOrderGatewayPayment({ intentId, gateway, rawParams })
      .then((result) => {
        if (result.success) {
          setState('success')
        } else {
          setState('failed')
          setReason(result.reason ?? 'The payment could not be confirmed.')
        }
      })
      .catch((error) => {
        logClientError('OrderPaymentCallbackPage.verify', error)
        setState('failed')
        setReason(getErrorMessage(error, 'The payment could not be confirmed.'))
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 p-6 text-center">
      {state === 'verifying' && (
        <>
          <Loader2 className="size-6 animate-spin text-muted-foreground" />
          <h1 className="text-xl font-semibold">Confirming your payment&hellip;</h1>
          <p className="text-sm text-muted-foreground">Please wait while we confirm your payment with the gateway.</p>
        </>
      )}

      {state === 'success' && (
        <>
          <div className="flex size-12 items-center justify-center rounded-full bg-success/10 text-success">
            <BadgeCheck className="size-6" />
          </div>
          <h1 className="text-xl font-semibold">Payment confirmed</h1>
          <p className="text-sm text-muted-foreground">Your bill has been updated with this payment.</p>
        </>
      )}

      {state === 'failed' && (
        <>
          <div className="flex size-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
            <XCircle className="size-6" />
          </div>
          <h1 className="text-xl font-semibold">Payment not confirmed</h1>
          <p className="text-sm text-muted-foreground">{reason ?? 'Something went wrong confirming this payment.'}</p>
        </>
      )}

      {state !== 'verifying' && backToTableHref && (
        <Button asChild>
          <Link to={backToTableHref}>Back to your table</Link>
        </Button>
      )}
    </div>
  )
}
