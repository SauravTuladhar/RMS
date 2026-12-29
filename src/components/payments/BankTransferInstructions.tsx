import { Landmark } from 'lucide-react'
import { getBankTransferDetails } from '@/lib/bankTransferDetails'

export function BankTransferInstructions() {
  const details = getBankTransferDetails()

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-4 text-sm">
      <div className="flex items-center gap-2 font-medium">
        <Landmark className="size-4 text-muted-foreground" />
        Pay by bank transfer
      </div>
      <div className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
        <div>
          <p className="text-muted-foreground">Bank</p>
          <p className="font-medium">{details.bankName}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Account name</p>
          <p className="font-medium">{details.accountName}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Account number</p>
          <p className="font-medium">{details.accountNumber}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Branch</p>
          <p className="font-medium">{details.branch}</p>
        </div>
      </div>
      <p className="text-muted-foreground">
        Transfer the amount due and keep your receipt. Staff will confirm the payment once it's received &mdash; this
        stays pending until then.
      </p>
    </div>
  )
}
