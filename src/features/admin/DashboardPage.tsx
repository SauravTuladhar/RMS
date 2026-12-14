import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Boxes, CheckCircle2, ClipboardList, FileWarning, LayoutGrid, Receipt, Users, Wallet, XCircle, type LucideIcon } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { DateRangeFilter } from '@/components/common/DateRangeFilter'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { StatusBadge } from '@/components/common/StatusBadge'
import { useDateRangeFilter } from '@/hooks/useDateRangeFilter'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import { listInvoices, listRecentPayments } from '@/services/billing'
import { listIngredients } from '@/services/inventory'
import { listOrdersForAdmin } from '@/services/orders'
import { getOrdersReport, getPaymentReport, getProductReport, getSalesReport, getStaffReport } from '@/services/reports'
import { listTables } from '@/services/tables'

const CHART_COLORS = ['#6366f1', '#22c55e', '#f59e0b', '#ef4444', '#06b6d4', '#8b5cf6', '#ec4899']

function StatCard({ icon: Icon, label, value, warn }: { icon: LucideIcon; label: string; value: string; warn?: boolean }) {
  return (
    <Card className="shadow-soft-hover">
      <CardContent className="flex items-center gap-3">
        <div
          className={`flex size-10 shrink-0 items-center justify-center rounded-lg ${
            warn ? 'bg-destructive/10 text-destructive' : 'bg-primary/10 text-primary'
          }`}
        >
          <Icon className="size-5" />
        </div>
        <div className="flex flex-col">
          <span className="text-muted-foreground text-xs">{label}</span>
          <span className={`text-xl font-semibold ${warn ? 'text-destructive' : ''}`}>{value}</span>
        </div>
      </CardContent>
    </Card>
  )
}

export function AdminDashboardPage() {
  const restaurantId = useRestaurantId()
  const dateFilter = useDateRangeFilter('today')
  const range = dateFilter.range
  const rangeKey = [range.from.toISOString(), range.to.toISOString()]

  const salesQuery = useQuery({ queryKey: ['salesReport', restaurantId, ...rangeKey], queryFn: () => getSalesReport(restaurantId, range) })
  const ordersReportQuery = useQuery({ queryKey: ['ordersReport', restaurantId, ...rangeKey], queryFn: () => getOrdersReport(restaurantId, range) })
  const productReportQuery = useQuery({ queryKey: ['productReport', restaurantId, ...rangeKey], queryFn: () => getProductReport(restaurantId, range) })
  const staffReportQuery = useQuery({ queryKey: ['staffReport', restaurantId, ...rangeKey], queryFn: () => getStaffReport(restaurantId, range) })
  const paymentReportQuery = useQuery({ queryKey: ['paymentReport', restaurantId, ...rangeKey], queryFn: () => getPaymentReport(restaurantId, range) })
  const ordersQuery = useQuery({ queryKey: ['adminOrders', restaurantId, ...rangeKey], queryFn: () => listOrdersForAdmin(restaurantId, range) })
  const tablesQuery = useQuery({ queryKey: ['tables', restaurantId], queryFn: () => listTables(restaurantId) })
  const ingredientsQuery = useQuery({ queryKey: ['ingredients', restaurantId], queryFn: () => listIngredients(restaurantId) })
  const invoicesQuery = useQuery({ queryKey: ['invoices', restaurantId], queryFn: () => listInvoices(restaurantId) })
  const recentPaymentsQuery = useQuery({ queryKey: ['recentPayments', restaurantId], queryFn: () => listRecentPayments(restaurantId, 5) })

  const loading =
    salesQuery.isLoading ||
    ordersReportQuery.isLoading ||
    productReportQuery.isLoading ||
    staffReportQuery.isLoading ||
    paymentReportQuery.isLoading ||
    ordersQuery.isLoading ||
    tablesQuery.isLoading ||
    ingredientsQuery.isLoading ||
    invoicesQuery.isLoading ||
    recentPaymentsQuery.isLoading

  if (loading) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {Array.from({ length: 9 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    )
  }

  const tables = tablesQuery.data ?? []
  const ingredients = ingredientsQuery.data ?? []
  const invoices = invoicesQuery.data ?? []
  const orders = ordersQuery.data ?? []

  const availableTables = tables.filter((t) => t.status === 'AVAILABLE').length
  const occupiedTables = tables.filter((t) => t.status === 'OCCUPIED' || t.status === 'BILL_REQUESTED').length
  const lowStockCount = ingredients.filter((i) => i.low_stock_threshold != null && i.current_stock <= i.low_stock_threshold).length
  const unpaidInvoices = invoices.filter((i) => i.payment_status === 'UNPAID' || i.payment_status === 'PARTIALLY_PAID').length

  const statusCounts = new Map<string, number>()
  for (const o of orders) statusCounts.set(o.order_status, (statusCounts.get(o.order_status) ?? 0) + 1)
  const ordersByStatus = [...statusCounts.entries()].map(([status, count]) => ({ status, count }))

  const tableStatusCounts = new Map<string, number>()
  for (const t of tables) tableStatusCounts.set(t.status, (tableStatusCounts.get(t.status) ?? 0) + 1)
  const tablesByStatus = [...tableStatusCounts.entries()].map(([status, count]) => ({ status, count }))

  const recentOrders = [...orders].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5)
  const topProducts = (productReportQuery.data?.items ?? []).slice(0, 5)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Dashboard" actions={<DateRangeFilter value={dateFilter} />} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        <StatCard icon={Wallet} label="Net sales" value={formatNPR(salesQuery.data?.netSales ?? 0)} />
        <StatCard icon={ClipboardList} label="Orders" value={String(ordersReportQuery.data?.totalOrders ?? 0)} />
        <StatCard icon={CheckCircle2} label="Completed" value={String(ordersReportQuery.data?.completedOrders ?? 0)} />
        <StatCard icon={XCircle} label="Cancelled" value={String(ordersReportQuery.data?.cancelledOrders ?? 0)} />
        <StatCard icon={Receipt} label="Avg order value" value={formatNPR(ordersReportQuery.data?.avgOrderValue ?? 0)} />
        <StatCard icon={LayoutGrid} label="Available tables" value={String(availableTables)} />
        <StatCard icon={Users} label="Occupied tables" value={String(occupiedTables)} />
        <StatCard icon={Boxes} label="Low stock items" value={String(lowStockCount)} warn={lowStockCount > 0} />
        <StatCard icon={FileWarning} label="Unpaid invoices" value={String(unpaidInvoices)} warn={unpaidInvoices > 0} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Daily sales</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            {(salesQuery.data?.dailyBreakdown.length ?? 0) === 0 ? (
              <EmptyState title="No sales in this range" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={salesQuery.data!.dailyBreakdown}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip formatter={(v) => formatNPR(Number(v))} />
                  <Line type="monotone" dataKey="total" stroke={CHART_COLORS[0]} strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Orders by status</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            {ordersByStatus.length === 0 ? (
              <EmptyState title="No orders in this range" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ordersByStatus}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="status" fontSize={11} />
                  <YAxis fontSize={12} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill={CHART_COLORS[1]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top products</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            {topProducts.length === 0 ? (
              <EmptyState title="No sales in this range" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topProducts}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" fontSize={11} interval={0} angle={-25} textAnchor="end" height={50} />
                  <YAxis fontSize={12} />
                  <Tooltip formatter={(v) => formatNPR(Number(v))} />
                  <Bar dataKey="revenue" fill={CHART_COLORS[2]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Sales by service staff</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            {(staffReportQuery.data?.waiters.length ?? 0) === 0 ? (
              <EmptyState title="No completed orders in this range" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={staffReportQuery.data!.waiters}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip formatter={(v) => formatNPR(Number(v))} />
                  <Bar dataKey="sales" fill={CHART_COLORS[3]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Payments by method</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            {(paymentReportQuery.data?.byMethod.length ?? 0) === 0 ? (
              <EmptyState title="No payments in this range" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={paymentReportQuery.data!.byMethod} dataKey="total" nameKey="method" cx="50%" cy="50%" outerRadius={70} label>
                    {paymentReportQuery.data!.byMethod.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => formatNPR(Number(v))} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Table occupancy</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            {tablesByStatus.length === 0 ? (
              <EmptyState title="No tables yet" />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={tablesByStatus} dataKey="count" nameKey="status" cx="50%" cy="50%" outerRadius={70} label>
                    {tablesByStatus.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-2">
          <h2 className="font-medium">Recent orders</h2>
          {recentOrders.length === 0 ? (
            <EmptyState title="No recent orders" />
          ) : (
            <Card>
              <CardContent className="divide-y p-0">
                {recentOrders.map((order) => (
                  <div key={order.id} className="flex items-center justify-between gap-4 px-4 py-3">
                    <div className="flex flex-col">
                      <span className="font-medium">{order.order_number}</span>
                      <span className="text-muted-foreground text-xs">{format(new Date(order.created_at), 'MMM d, h:mm a')}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-medium">{formatNPR(order.total_amount)}</span>
                      <StatusBadge status={order.order_status} />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <h2 className="font-medium">Recent payments</h2>
          {(recentPaymentsQuery.data ?? []).length === 0 ? (
            <EmptyState title="No recent payments" />
          ) : (
            <Card>
              <CardContent className="divide-y p-0">
                {recentPaymentsQuery.data!.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-4 px-4 py-3">
                    <div className="flex flex-col">
                      <span className="font-medium">{p.method}</span>
                      <span className="text-muted-foreground text-xs">{format(new Date(p.paid_at), 'MMM d, h:mm a')}</span>
                    </div>
                    <span className="text-sm font-medium">{formatNPR(p.amount)}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
