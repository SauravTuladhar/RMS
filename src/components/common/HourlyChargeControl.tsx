import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { listTableHourlyRates } from '@/services/billing'
import { applyTableHourlyCharge } from '@/services/orders'

function useTicker(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

// Lets SERVICE/RESTRODESK/ADMIN staff apply the per-hour table occupancy charge
// (apply_table_hourly_charge) -- used from both the admin Billing page and the
// service "My orders" page, so it's shared here rather than duplicated.
export function HourlyChargeControl({
  orderId,
  occupiedAt,
  onDone,
}: {
  orderId: string
  occupiedAt: string
  onDone: () => void
}) {
  const restaurantId = useRestaurantId()
  const now = useTicker(30000)
  const [choice, setChoice] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const ratesQuery = useQuery({
    queryKey: ['tableHourlyRates', restaurantId],
    queryFn: () => listTableHourlyRates(restaurantId),
  })
  const rates = ratesQuery.data ?? []

  const hoursElapsed = (now - new Date(occupiedAt).getTime()) / 3_600_000

  async function handleApply() {
    const rate = Number(choice)
    if (!rate || rate <= 0) {
      toast.error('Choose an hourly rate')
      return
    }
    setSubmitting(true)
    try {
      await applyTableHourlyCharge(orderId, rate)
      toast.success('Hourly charge applied')
      onDone()
    } catch (error) {
      logClientError('HourlyChargeControl.handleApply', error)
      toast.error(getErrorMessage(error, 'Could not apply hourly charge'))
    } finally {
      setSubmitting(false)
    }
  }

  if (rates.length === 0) {
    return (
      <span className="text-muted-foreground text-sm">
        Occupied {hoursElapsed.toFixed(1)} hrs · no hourly rates configured yet (set them up in Settings)
      </span>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground">Occupied {hoursElapsed.toFixed(1)} hrs ·</span>
      <Select value={choice} onValueChange={setChoice}>
        <SelectTrigger className="w-36">
          <SelectValue placeholder="Rate" />
        </SelectTrigger>
        <SelectContent>
          {rates.map((r) => (
            <SelectItem key={r.id} value={String(r.rate)}>
              {formatNPR(r.rate)}/hr
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button variant="outline" onClick={handleApply} disabled={submitting}>
        Apply hourly charge
      </Button>
    </div>
  )
}
