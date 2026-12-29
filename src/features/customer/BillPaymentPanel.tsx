import { useQuery } from '@tanstack/react-query'
import { BadgeCheck, Landmark, Loader2, Wallet } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { BankTransferInstructions } from '@/components/payments/BankTransferInstructions'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { getOrderBillForPayment, initiateOrderGatewayPayment } from '@/services/customerOrdering'
import { submitGatewayRedirectForm, type PaymentGateway } from '@/services/paymentGateway'
import { formatNPR } from '@/lib/currency'

export function BillPaymentPanel({
  orderId,
  paymentToken,
  tableId,
  qrToken,
}: {
  orderId: string
  paymentToken: string
  tableId: string
  qrToken: string
}) {
  const [payingGateway, setPayingGateway] = useState<PaymentGateway | null>(null)
  const [showBankTransfer, setShowBankTransfer] = useState(false)

  const billQuery = useQuery({
    queryKey: ['orderBillForPayment', orderId, paymentToken],
    queryFn: () => getOrderBillForPayment(orderId, paymentToken),
    refetchInterval: 5000,
  })

  const bill = billQuery.data

  async function handlePay(gateway: PaymentGateway) {
    setPayingGateway(gateway)
    try {
      const returnUrl = `${window.location.origin}/order-payment/callback?table_id=${encodeURIComponent(tableId)}&qr_token=${encodeURIComponent(qrToken)}`
      const result = await initiateOrderGatewayPayment({ orderId, paymentToken, gateway, returnUrl })
      submitGatewayRedirectForm(result.redirect)
    } catch (error) {
      logClientError('BillPaymentPanel.handlePay', error)
      toast.error(getErrorMessage(error, 'Could not start payment'))
      setPayingGateway(null)
    }
  }

  if (!bill) {
    return <Skeleton className="h-24 w-full" />
  }

  if (!('balance_due' in bill)) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border bg-muted/30 p-4 text-center text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Preparing your bill&hellip;
      </div>
    )
  }

  if (bill.balance_due <= 0) {
    return (
      <div className="flex items-center gap-2 rounded-lg border bg-success/10 p-4 text-sm font-medium text-success">
        <BadgeCheck className="size-5" />
        Paid in full &mdash; thank you!
      </div>
    )
  }

  return (
    <div className="flex w-full flex-col gap-3 rounded-lg border p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">Balance due</span>
        <span className="text-lg font-semibold">{formatNPR(bill.balance_due)}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => handlePay('ESEWA')} disabled={payingGateway !== null}>
          {payingGateway === 'ESEWA' ? <Loader2 className="animate-spin" /> : <Wallet />}
          Pay with eSewa
        </Button>
        <Button variant="outline" onClick={() => handlePay('KHALTI')} disabled={payingGateway !== null}>
          {payingGateway === 'KHALTI' ? <Loader2 className="animate-spin" /> : <Wallet />}
          Pay with Khalti
        </Button>
        <Button
          variant="outline"
          onClick={() => setShowBankTransfer((prev) => !prev)}
          disabled={payingGateway !== null}
        >
          <Landmark />
          Bank Transfer
        </Button>
      </div>
      {showBankTransfer && <BankTransferInstructions />}
    </div>
  )
}
