import { useQuery } from '@tanstack/react-query'
import { format } from 'date-fns'
import {
  BedDouble,
  CheckCircle2,
  Download,
  Landmark,
  Moon,
  Percent,
  Receipt,
  Repeat,
  ShoppingBag,
  Timer,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DateRangeFilter } from '@/components/common/DateRangeFilter'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { StatCard } from '@/components/common/StatCard'
import { useDateRangeFilter } from '@/hooks/useDateRangeFilter'
import { useModuleGuard } from '@/hooks/useModuleGuard'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { CHART_COLORS } from '@/lib/chartColors'
import { downloadCsv } from '@/lib/csv'
import { formatNPR } from '@/lib/currency'
import { downloadXlsx } from '@/lib/excel'
import {
  getCustomerReport,
  getHotelReport,
  getOrdersReport,
  getPaymentReport,
  getProductReport,
  getSalesReport,
  getStaffReport,
} from '@/services/reports'

function SalesTab({ range }: { range: { from: Date; to: Date } }) {
  const restaurantId = useRestaurantId()
  const query = useQuery({
    queryKey: ['salesReport', restaurantId, range.from.toISOString(), range.to.toISOString()],
    queryFn: () => getSalesReport(restaurantId, range),
  })

  if (query.isLoading) return <Skeleton className="h-64" />
  if (!query.data) return <EmptyState title="Couldn't load sales report" />
  const r = query.data

  const exportHeaders = ['Date', 'Total']
  const exportRows = r.dailyBreakdown.map((d) => [d.date, d.total])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={() => downloadCsv('sales-report.csv', exportHeaders, exportRows)}>
          <Download /> Export CSV
        </Button>
        <Button variant="outline" size="sm" onClick={() => downloadXlsx('sales-report.xlsx', exportHeaders, exportRows)}>
          <Download /> Export .xlsx
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard icon={Wallet} label="Gross sales" value={formatNPR(r.grossSales)} />
        <StatCard icon={Percent} label="Discounts" value={formatNPR(r.discounts)} />
        <StatCard icon={Receipt} label="Service charges" value={formatNPR(r.serviceCharges)} />
        <StatCard icon={Landmark} label="Tax collected" value={formatNPR(r.taxCollected)} />
        <StatCard icon={TrendingUp} label="Net sales" value={formatNPR(r.netSales)} />
        <StatCard icon={ShoppingBag} label="Orders" value={String(r.orderCount)} />
      </div>
      {r.dailyBreakdown.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Daily sales</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={r.dailyBreakdown}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip formatter={(v) => formatNPR(Number(v))} />
                <Line type="monotone" dataKey="total" stroke={CHART_COLORS[0]} strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function OrdersTab({ range }: { range: { from: Date; to: Date } }) {
  const restaurantId = useRestaurantId()
  const query = useQuery({
    queryKey: ['ordersReport', restaurantId, range.from.toISOString(), range.to.toISOString()],
    queryFn: () => getOrdersReport(restaurantId, range),
  })

  if (query.isLoading) return <Skeleton className="h-64" />
  if (!query.data) return <EmptyState title="Couldn't load orders report" />
  const r = query.data

  const exportHeaders = ['Metric', 'Value']
  const exportRows = [
    ['Total orders', r.totalOrders],
    ['Completed orders', r.completedOrders],
    ['Cancelled orders', r.cancelledOrders],
    ['Average order value', r.avgOrderValue],
    ['Average prep time (min)', r.avgPrepMinutes ?? ''],
  ]

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={() => downloadCsv('orders-report.csv', exportHeaders, exportRows)}>
          <Download /> Export CSV
        </Button>
        <Button variant="outline" size="sm" onClick={() => downloadXlsx('orders-report.xlsx', exportHeaders, exportRows)}>
          <Download /> Export .xlsx
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard icon={ShoppingBag} label="Total orders" value={String(r.totalOrders)} />
        <StatCard icon={CheckCircle2} label="Completed" value={String(r.completedOrders)} />
        <StatCard icon={XCircle} label="Cancelled" value={String(r.cancelledOrders)} warn={r.cancelledOrders > 0} />
        <StatCard icon={Wallet} label="Avg order value" value={formatNPR(r.avgOrderValue)} />
        <StatCard
          icon={Timer}
          label="Avg prep time"
          value={r.avgPrepMinutes != null ? `${r.avgPrepMinutes.toFixed(1)} min` : '—'}
        />
      </div>
    </div>
  )
}

function ProductsTab({ range }: { range: { from: Date; to: Date } }) {
  const restaurantId = useRestaurantId()
  const query = useQuery({
    queryKey: ['productReport', restaurantId, range.from.toISOString(), range.to.toISOString()],
    queryFn: () => getProductReport(restaurantId, range),
  })

  if (query.isLoading) return <Skeleton className="h-64" />
  if (!query.data) return <EmptyState title="Couldn't load product report" />
  const items = query.data.items

  if (items.length === 0) return <EmptyState title="No sales in this range" />

  const top10 = items.slice(0, 10)

  const exportHeaders = ['Item', 'Quantity', 'Revenue']
  const exportRows = items.map((i) => [i.name, i.quantity, i.revenue])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={() => downloadCsv('product-report.csv', exportHeaders, exportRows)}>
          <Download /> Export CSV
        </Button>
        <Button variant="outline" size="sm" onClick={() => downloadXlsx('product-report.xlsx', exportHeaders, exportRows)}>
          <Download /> Export .xlsx
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Top sellers</CardTitle>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={top10}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" fontSize={11} interval={0} angle={-25} textAnchor="end" height={60} />
              <YAxis fontSize={12} />
              <Tooltip formatter={(v) => formatNPR(Number(v))} />
              <Bar dataKey="revenue" fill={CHART_COLORS[0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Item</TableHead>
            <TableHead>Quantity sold</TableHead>
            <TableHead>Revenue</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((item) => (
            <TableRow key={item.name}>
              <TableCell>{item.name}</TableCell>
              <TableCell>{item.quantity}</TableCell>
              <TableCell>{formatNPR(item.revenue)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function StaffTab({ range }: { range: { from: Date; to: Date } }) {
  const restaurantId = useRestaurantId()
  const query = useQuery({
    queryKey: ['staffReport', restaurantId, range.from.toISOString(), range.to.toISOString()],
    queryFn: () => getStaffReport(restaurantId, range),
  })

  if (query.isLoading) return <Skeleton className="h-64" />
  if (!query.data) return <EmptyState title="Couldn't load staff report" />
  const waiters = query.data.waiters

  if (waiters.length === 0) return <EmptyState title="No completed orders in this range" />

  const exportHeaders = ['Service', 'Orders', 'Sales']
  const exportRows = waiters.map((w) => [w.name, w.orders, w.sales])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={() => downloadCsv('staff-report.csv', exportHeaders, exportRows)}>
          <Download /> Export CSV
        </Button>
        <Button variant="outline" size="sm" onClick={() => downloadXlsx('staff-report.xlsx', exportHeaders, exportRows)}>
          <Download /> Export .xlsx
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Sales by service staff</CardTitle>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={waiters}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="name" fontSize={12} />
              <YAxis fontSize={12} />
              <Tooltip formatter={(v) => formatNPR(Number(v))} />
              <Bar dataKey="sales" fill={CHART_COLORS[1]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Service</TableHead>
            <TableHead>Orders</TableHead>
            <TableHead>Sales</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {waiters.map((w) => (
            <TableRow key={w.waiterId}>
              <TableCell>{w.name}</TableCell>
              <TableCell>{w.orders}</TableCell>
              <TableCell>{formatNPR(w.sales)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function PaymentsTab({ range }: { range: { from: Date; to: Date } }) {
  const restaurantId = useRestaurantId()
  const query = useQuery({
    queryKey: ['paymentReport', restaurantId, range.from.toISOString(), range.to.toISOString()],
    queryFn: () => getPaymentReport(restaurantId, range),
  })

  if (query.isLoading) return <Skeleton className="h-64" />
  if (!query.data) return <EmptyState title="Couldn't load payment report" />
  const byMethod = query.data.byMethod

  if (byMethod.length === 0) return <EmptyState title="No payments in this range" />

  const exportHeaders = ['Method', 'Total']
  const exportRows = byMethod.map((m) => [m.method, m.total])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={() => downloadCsv('payment-report.csv', exportHeaders, exportRows)}>
          <Download /> Export CSV
        </Button>
        <Button variant="outline" size="sm" onClick={() => downloadXlsx('payment-report.xlsx', exportHeaders, exportRows)}>
          <Download /> Export .xlsx
        </Button>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Payments by method</CardTitle>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={byMethod} dataKey="total" nameKey="method" cx="50%" cy="50%" outerRadius={90} label>
                {byMethod.map((_, i) => (
                  <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(v) => formatNPR(Number(v))} />
            </PieChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Method</TableHead>
            <TableHead>Total</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {byMethod.map((m) => (
            <TableRow key={m.method}>
              <TableCell>{m.method}</TableCell>
              <TableCell>{formatNPR(m.total)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function HotelTab({ range }: { range: { from: Date; to: Date } }) {
  const restaurantId = useRestaurantId()
  const query = useQuery({
    queryKey: ['hotelReport', restaurantId, range.from.toISOString(), range.to.toISOString()],
    queryFn: () => getHotelReport(restaurantId, range),
  })

  if (query.isLoading) return <Skeleton className="h-64" />
  if (!query.data) return <EmptyState title="Couldn't load hotel report" />
  const r = query.data

  if (r.totalBookings === 0) return <EmptyState title="No bookings in this range" />

  const exportHeaders = ['Date', 'Total']
  const exportRows = r.dailyBreakdown.map((d) => [d.date, d.total])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={() => downloadCsv('hotel-report.csv', exportHeaders, exportRows)}>
          <Download /> Export CSV
        </Button>
        <Button variant="outline" size="sm" onClick={() => downloadXlsx('hotel-report.xlsx', exportHeaders, exportRows)}>
          <Download /> Export .xlsx
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard icon={BedDouble} label="Bookings" value={String(r.totalBookings)} />
        <StatCard icon={Wallet} label="Revenue" value={formatNPR(r.totalRevenue)} />
        <StatCard icon={Moon} label="Room-nights" value={String(r.totalNights)} />
        <StatCard icon={TrendingUp} label="Avg booking value" value={formatNPR(r.avgBookingValue)} />
      </div>
      {r.dailyBreakdown.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Daily booking revenue</CardTitle>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={r.dailyBreakdown}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip formatter={(v) => formatNPR(Number(v))} />
                <Bar dataKey="total" fill={CHART_COLORS[0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Room</TableHead>
            <TableHead>Bookings</TableHead>
            <TableHead>Revenue</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {r.byRoom.map((room) => (
            <TableRow key={room.roomId}>
              <TableCell>{room.name}</TableCell>
              <TableCell>{room.bookings}</TableCell>
              <TableCell>{formatNPR(room.revenue)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {r.byPaymentMethod.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Payment method</TableHead>
              <TableHead>Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {r.byPaymentMethod.map((m) => (
              <TableRow key={m.method}>
                <TableCell>{m.method}</TableCell>
                <TableCell>{formatNPR(m.total)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}

function CustomersTab({ range }: { range: { from: Date; to: Date } }) {
  const restaurantId = useRestaurantId()
  const query = useQuery({
    queryKey: ['customerReport', restaurantId, range.from.toISOString(), range.to.toISOString()],
    queryFn: () => getCustomerReport(restaurantId, range),
  })

  if (query.isLoading) return <Skeleton className="h-64" />
  if (!query.data) return <EmptyState title="Couldn't load customer report" />
  const r = query.data

  if (r.totalCustomers === 0) return <EmptyState title="No customers recorded yet" />

  const exportHeaders = ['Name', 'Phone', 'Visits', 'Total spent', 'Last visit']
  const exportRows = r.topCustomers.map((c) => [
    c.name ?? '',
    c.phone,
    c.visit_count,
    c.total_spent,
    c.last_visit_at,
  ])

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" onClick={() => downloadCsv('customer-report.csv', exportHeaders, exportRows)}>
          <Download /> Export CSV
        </Button>
        <Button variant="outline" size="sm" onClick={() => downloadXlsx('customer-report.xlsx', exportHeaders, exportRows)}>
          <Download /> Export .xlsx
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard icon={Users} label="Total customers" value={String(r.totalCustomers)} />
        <StatCard icon={Repeat} label="Repeat customers" value={String(r.repeatCustomers)} />
        <StatCard icon={TrendingUp} label="Repeat rate" value={`${(r.repeatRate * 100).toFixed(1)}%`} />
        <StatCard icon={UserPlus} label="New in range" value={String(r.newCustomersInRange)} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Top customers by spend</CardTitle>
        </CardHeader>
        <CardContent className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={r.topCustomers}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="phone" fontSize={12} />
              <YAxis fontSize={12} />
              <Tooltip formatter={(v) => formatNPR(Number(v))} />
              <Bar dataKey="total_spent" fill={CHART_COLORS[0]} />
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Phone</TableHead>
            <TableHead>Visits</TableHead>
            <TableHead>Total spent</TableHead>
            <TableHead>Last visit</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {r.topCustomers.map((c) => (
            <TableRow key={c.id}>
              <TableCell>{c.name ?? '—'}</TableCell>
              <TableCell>{c.phone}</TableCell>
              <TableCell>{c.visit_count}</TableCell>
              <TableCell>{formatNPR(c.total_spent)}</TableCell>
              <TableCell>{format(new Date(c.last_visit_at), 'MMM d, yyyy')}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

export function AdminReportsPage() {
  const dateFilter = useDateRangeFilter('thisMonth')
  const restaurantModuleEnabled = useModuleGuard('restaurant')
  const hotelModuleEnabled = useModuleGuard('hotel')
  const defaultTab = restaurantModuleEnabled ? 'sales' : hotelModuleEnabled ? 'hotel' : 'customers'

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Reports" actions={<DateRangeFilter value={dateFilter} />} />

      <Tabs defaultValue={defaultTab}>
        <TabsList>
          {restaurantModuleEnabled && (
            <>
              <TabsTrigger value="sales">Sales</TabsTrigger>
              <TabsTrigger value="orders">Orders</TabsTrigger>
              <TabsTrigger value="products">Products</TabsTrigger>
              <TabsTrigger value="staff">Staff</TabsTrigger>
              <TabsTrigger value="payments">Payments</TabsTrigger>
            </>
          )}
          {hotelModuleEnabled && <TabsTrigger value="hotel">Hotel</TabsTrigger>}
          <TabsTrigger value="customers">Customers</TabsTrigger>
        </TabsList>
        {restaurantModuleEnabled && (
          <>
            <TabsContent value="sales">
              <SalesTab range={dateFilter.range} />
            </TabsContent>
            <TabsContent value="orders">
              <OrdersTab range={dateFilter.range} />
            </TabsContent>
            <TabsContent value="products">
              <ProductsTab range={dateFilter.range} />
            </TabsContent>
            <TabsContent value="staff">
              <StaffTab range={dateFilter.range} />
            </TabsContent>
            <TabsContent value="payments">
              <PaymentsTab range={dateFilter.range} />
            </TabsContent>
          </>
        )}
        {hotelModuleEnabled && (
          <TabsContent value="hotel">
            <HotelTab range={dateFilter.range} />
          </TabsContent>
        )}
        <TabsContent value="customers">
          <CustomersTab range={dateFilter.range} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
