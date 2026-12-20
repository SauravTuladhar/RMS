import { Receipt as ReceiptIcon } from 'lucide-react'
import { ModuleDisabledNotice } from '@/components/common/ModuleDisabledNotice'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DiscountsTab } from '@/features/admin/DiscountsTab'
import { InvoicesTab } from '@/features/admin/InvoicesTab'
import { ToInvoiceTab } from '@/features/admin/ToInvoiceTab'
import { useModuleGuard } from '@/hooks/useModuleGuard'
import { usePendingInvoiceCount } from '@/hooks/usePendingInvoiceCount'
import { useRestaurantId } from '@/hooks/useRestaurantId'

export function AdminBillingPage() {
  const restaurantId = useRestaurantId()
  const restaurantModuleEnabled = useModuleGuard('restaurant')
  const pendingInvoiceCountQuery = usePendingInvoiceCount(restaurantId)
  const pendingInvoiceCount = pendingInvoiceCountQuery.data ?? 0

  if (!restaurantModuleEnabled) return <ModuleDisabledNotice module="restaurant" />

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Billing" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard
          icon={ReceiptIcon}
          label="Awaiting invoice"
          value={pendingInvoiceCountQuery.isLoading ? '—' : String(pendingInvoiceCount)}
          warn={pendingInvoiceCount > 0}
        />
      </div>
      <Tabs defaultValue="to-invoice">
        <TabsList>
          <TabsTrigger value="to-invoice">To invoice</TabsTrigger>
          <TabsTrigger value="invoices">Invoices</TabsTrigger>
          <TabsTrigger value="discounts">Discounts</TabsTrigger>
        </TabsList>
        <TabsContent value="to-invoice">
          <ToInvoiceTab />
        </TabsContent>
        <TabsContent value="invoices">
          <InvoicesTab />
        </TabsContent>
        <TabsContent value="discounts">
          <DiscountsTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}
