import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

export function StatCard({
  icon: Icon,
  label,
  value,
  warn = false,
  className,
}: {
  icon: LucideIcon
  label: string
  value: ReactNode
  warn?: boolean
  className?: string
}) {
  return (
    <Card className={className}>
      <CardContent className="flex items-center gap-3">
        <div
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-lg',
            warn ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary',
          )}
        >
          <Icon className="size-5" />
        </div>
        <div className="flex flex-col">
          <span className="text-muted-foreground text-xs">{label}</span>
          <span className={cn('text-xl font-semibold', warn && 'text-destructive')}>{value}</span>
        </div>
      </CardContent>
    </Card>
  )
}
