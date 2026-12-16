import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Search } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { listCustomers, updateCustomer, type Customer } from '@/services/customers'

const customerSchema = z.object({
  name: z.string().trim().optional(),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('')),
})
type CustomerFormValues = z.infer<typeof customerSchema>

function EditCustomerDialog({ customer, onSaved }: { customer: Customer; onSaved: () => void }) {
  const [open, setOpen] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: { name: customer.name ?? '', email: customer.email ?? '' },
  })

  async function onSubmit(values: CustomerFormValues) {
    try {
      await updateCustomer(customer.id, {
        name: values.name?.trim() || null,
        email: values.email?.trim() || null,
      })
      toast.success('Customer updated')
      setOpen(false)
      onSaved()
    } catch (error) {
      logClientError('CustomersPage.onSubmit', error)
      toast.error(getErrorMessage(error, 'Something went wrong'))
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) reset()
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit customer</DialogTitle>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="flex flex-col gap-1.5">
            <Label>Phone</Label>
            <Input value={customer.phone} disabled />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="name">Name</Label>
            <Input id="name" {...register('name')} />
            {errors.name && <p className="text-destructive text-sm">{errors.name.message}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" {...register('email')} />
            {errors.email && <p className="text-destructive text-sm">{errors.email.message}</p>}
          </div>
          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function AdminCustomersPage() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')

  const customersQuery = useQuery({
    queryKey: ['customers', restaurantId, search],
    queryFn: () => listCustomers(restaurantId, { search }),
  })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['customers', restaurantId] })
  }

  const customers = customersQuery.data ?? []

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Customers" />

      <div className="relative max-w-sm">
        <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
        <Input
          placeholder="Search by name or phone"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      {customersQuery.isLoading && (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      )}

      {customersQuery.isError && (
        <EmptyState title="Couldn't load customers" description={(customersQuery.error as Error).message} />
      )}

      {customers.length === 0 && !customersQuery.isLoading && (
        <EmptyState
          title="No customers yet"
          description="Customers appear here once staff capture a phone number on an order or booking."
        />
      )}

      {customers.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Visits</TableHead>
              <TableHead>Total spent</TableHead>
              <TableHead>Last visit</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {customers.map((customer) => (
              <TableRow key={customer.id}>
                <TableCell>{customer.name ?? '—'}</TableCell>
                <TableCell>{customer.phone}</TableCell>
                <TableCell>{customer.email ?? '—'}</TableCell>
                <TableCell>{customer.visit_count}</TableCell>
                <TableCell>{formatNPR(customer.total_spent)}</TableCell>
                <TableCell>{format(new Date(customer.last_visit_at), 'MMM d, yyyy')}</TableCell>
                <TableCell>
                  <EditCustomerDialog customer={customer} onSaved={refresh} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
