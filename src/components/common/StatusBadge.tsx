import { Badge, type badgeVariants } from '@/components/ui/badge'
import type { VariantProps } from 'class-variance-authority'

type Variant = NonNullable<VariantProps<typeof badgeVariants>['variant']>

const VARIANT_BY_STATUS: Record<string, Variant> = {
  // restaurant_tables.status
  AVAILABLE: 'success',
  OCCUPIED: 'warning',
  RESERVED: 'secondary',
  CLEANING: 'outline',
  // orders.order_status / order_items.status (shared labels across both enums)
  OPEN: 'secondary',
  NEW: 'secondary',
  IN_PROGRESS: 'warning',
  ACCEPTED: 'warning',
  PREPARING: 'warning',
  READY: 'success',
  SERVED: 'default',
  BILL_REQUESTED: 'destructive',
  COMPLETED: 'success',
  CANCELLED: 'destructive',
  WRITTEN_OFF: 'outline',
  // invoices.payment_status
  UNPAID: 'destructive',
  PARTIALLY_PAID: 'warning',
  PAID: 'success',
  REFUNDED: 'outline',
  // room_bookings.status
  PENDING: 'secondary',
  CONFIRMED: 'warning',
  CHECKED_IN: 'success',
  CHECKED_OUT: 'default',
}

export function StatusBadge({ status, className }: { status: string; className?: string }) {
  return (
    <Badge variant={VARIANT_BY_STATUS[status] ?? 'outline'} className={className}>
      {status.replace(/_/g, ' ')}
    </Badge>
  )
}
