import { BadgeCheck, Loader2, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { PublicLayout } from '@/features/public/PublicLayout'
import { usePageMeta } from '@/hooks/usePageMeta'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { verifyBookingGatewayPayment } from '@/services/publicBooking'
import type { PaymentGateway } from '@/services/paymentGateway'

type VerifyState = 'verifying' | 'success' | 'failed'

export function BookingPaymentCallbackPage() {
  usePageMeta({ title: 'Confirming your payment', description: 'Confirming your booking payment.' })

  const [searchParams] = useSearchParams()
  const [state, setState] = useState<VerifyState>('verifying')
  const [reason, setReason] = useState<string | null>(null)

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

    verifyBookingGatewayPayment({ intentId, gateway, rawParams })
      .then((result) => {
        if (result.success) {
          setState('success')
        } else {
          setState('failed')
          setReason(result.reason ?? 'The payment could not be confirmed.')
        }
      })
      .catch((error) => {
        logClientError('BookingPaymentCallbackPage.verify', error)
        setState('failed')
        setReason(getErrorMessage(error, 'The payment could not be confirmed.'))
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <PublicLayout>
      <section className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-16 sm:px-6">
        <Card>
          <CardHeader>
            {state === 'verifying' && <CardTitle>Confirming your payment&hellip;</CardTitle>}
            {state === 'success' && (
              <div className="flex items-center gap-2 text-success">
                <BadgeCheck className="size-5" />
                <CardTitle>Payment confirmed</CardTitle>
              </div>
            )}
            {state === 'failed' && (
              <div className="flex items-center gap-2 text-destructive">
                <XCircle className="size-5" />
                <CardTitle>Payment not confirmed</CardTitle>
              </div>
            )}
            <CardDescription>
              {state === 'verifying' && "Please wait while we confirm your payment with the gateway."}
              {state === 'success' && 'Your booking has been updated with this payment.'}
              {state === 'failed' && (reason ?? 'Something went wrong confirming this payment.')}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-start gap-4">
            {state === 'verifying' && <Loader2 className="size-6 animate-spin text-muted-foreground" />}
            {state !== 'verifying' && (
              <Button asChild>
                <Link to="/book">Back to bookings</Link>
              </Button>
            )}
          </CardContent>
        </Card>
      </section>
    </PublicLayout>
  )
}
