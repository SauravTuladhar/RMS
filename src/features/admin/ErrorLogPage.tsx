import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { AlertTriangle } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { listClientErrorLogs, type ClientErrorLog } from '@/services/errorLogs'

function pathFromUrl(url: string | null): string | null {
  if (!url) return null
  try {
    return new URL(url).pathname
  } catch {
    return url
  }
}

function ErrorDetailDialog({ log, onOpenChange }: { log: ClientErrorLog | null; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={!!log} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{log?.context}</DialogTitle>
        </DialogHeader>
        {log && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label>Message</Label>
              <p className="text-destructive text-sm">{log.message}</p>
            </div>
            <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
              <span>{format(new Date(log.occurred_at), 'MMM d, yyyy · h:mm:ss a')}</span>
              {log.url && <span>{pathFromUrl(log.url)}</span>}
            </div>
            {log.stack && (
              <div className="flex flex-col gap-1.5">
                <Label>Stack trace</Label>
                <pre className="bg-muted max-h-64 overflow-auto rounded-md p-3 text-xs whitespace-pre-wrap">{log.stack}</pre>
              </div>
            )}
            {log.extra && (
              <div className="flex flex-col gap-1.5">
                <Label>Extra context</Label>
                <pre className="bg-muted max-h-40 overflow-auto rounded-md p-3 text-xs whitespace-pre-wrap">
                  {JSON.stringify(log.extra, null, 2)}
                </pre>
              </div>
            )}
            {log.user_agent && (
              <div className="flex flex-col gap-1.5">
                <Label>User agent</Label>
                <p className="text-muted-foreground text-xs break-all">{log.user_agent}</p>
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function AdminErrorLogPage() {
  const restaurantId = useRestaurantId()
  const [selected, setSelected] = useState<ClientErrorLog | null>(null)

  const logsQuery = useQuery({
    queryKey: ['clientErrorLogs', restaurantId],
    queryFn: () => listClientErrorLogs(restaurantId),
    refetchInterval: 60_000,
  })

  const logs = logsQuery.data ?? []

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Error log" description="Client-side errors reported by staff while using the app, newest first." />

      {logsQuery.isLoading && (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      )}

      {logsQuery.isError && (
        <EmptyState title="Couldn't load the error log" description={(logsQuery.error as Error).message} />
      )}

      {logsQuery.data && logs.length === 0 && (
        <EmptyState
          icon={AlertTriangle}
          title="No errors logged"
          description="Nothing has gone wrong for your staff in the last 30 days — logs older than that are cleared automatically."
        />
      )}

      {logs.length > 0 && (
        <Card>
          <CardContent className="divide-y p-0">
            {logs.map((log) => (
              <div key={log.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="shrink-0 font-mono text-xs">
                      {log.context}
                    </Badge>
                    <span className="text-destructive truncate text-sm font-medium">{log.message}</span>
                  </div>
                  <span className="text-muted-foreground text-xs">
                    {format(new Date(log.occurred_at), 'MMM d, h:mm a')}
                    {pathFromUrl(log.url) ? ` · ${pathFromUrl(log.url)}` : ''}
                  </span>
                </div>
                <Button variant="outline" size="sm" className="shrink-0" onClick={() => setSelected(log)}>
                  Details
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <ErrorDetailDialog log={selected} onOpenChange={(open) => !open && setSelected(null)} />
    </div>
  )
}
