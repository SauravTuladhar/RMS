import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '@/components/common/ConfirmDialog'
import { DateRangeFilter } from '@/components/common/DateRangeFilter'
import { EmptyState } from '@/components/common/EmptyState'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { useDateRangeFilter } from '@/hooks/useDateRangeFilter'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { createExpense, deleteExpense, getRevenueTotal, listExpenses, updateExpense, type Expense } from '@/services/expenses'

const CATEGORIES = ['RENT', 'ELECTRICITY', 'WATER', 'SALARY', 'RAW_MATERIALS', 'MAINTENANCE', 'MARKETING', 'OTHER'] as const
const PAYMENT_METHODS = ['CASH', 'CARD', 'ESEWA', 'KHALTI', 'BANK_TRANSFER', 'OTHER'] as const

function ExpenseFormDialog({ expense, trigger, onSaved }: { expense?: Expense; trigger: React.ReactNode; onSaved: () => void }) {
  const restaurantId = useRestaurantId()
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState(expense?.title ?? '')
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>(expense?.category ?? 'OTHER')
  const [amount, setAmount] = useState(String(expense?.amount ?? ''))
  const [paymentMethod, setPaymentMethod] = useState<(typeof PAYMENT_METHODS)[number]>(expense?.payment_method ?? 'CASH')
  const [expenseDate, setExpenseDate] = useState(() => expense?.expense_date ?? new Date().toISOString().slice(0, 10))
  const [description, setDescription] = useState(expense?.description ?? '')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    if (!title.trim() || !amount) {
      toast.error('Title and amount are required')
      return
    }
    setSubmitting(true)
    try {
      const patch = {
        title: title.trim(),
        category,
        amount: Number(amount),
        payment_method: paymentMethod,
        expense_date: expenseDate,
        description: description.trim() || null,
      }
      if (expense) {
        await updateExpense(expense.id, patch)
      } else {
        await createExpense({ ...patch, restaurant_id: restaurantId })
      }
      toast.success(expense ? 'Expense updated' : 'Expense recorded')
      setOpen(false)
      onSaved()
    } catch (error) {
      logClientError('ExpensesPage.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Something went wrong'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{expense ? 'Edit expense' : 'New expense'}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label>Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5">
              <Label>Category</Label>
              <Select value={category} onValueChange={(v) => setCategory(v as (typeof CATEGORIES)[number])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c.replace(/_/g, ' ')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Amount</Label>
              <Input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1.5">
              <Label>Payment method</Label>
              <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as (typeof PAYMENT_METHODS)[number])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label>Date</Label>
              <Input type="date" value={expenseDate} onChange={(e) => setExpenseDate(e.target.value)} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Description (optional)</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Saving…' : 'Save'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function AdminExpensesPage() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const dateFilter = useDateRangeFilter('thisMonth')

  const expensesQuery = useQuery({
    queryKey: ['expenses', restaurantId, dateFilter.range.from.toISOString(), dateFilter.range.to.toISOString()],
    queryFn: () => listExpenses(restaurantId, dateFilter.range),
  })
  const revenueQuery = useQuery({
    queryKey: ['revenueTotal', restaurantId, dateFilter.range.from.toISOString(), dateFilter.range.to.toISOString()],
    queryFn: () => getRevenueTotal(restaurantId, dateFilter.range),
  })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['expenses', restaurantId] })
  }

  async function handleDelete(id: string) {
    try {
      await deleteExpense(id)
      toast.success('Expense deleted')
      refresh()
    } catch (error) {
      logClientError('ExpensesPage.handleDelete', error)
      toast.error(getErrorMessage(error, 'Could not delete expense'))
    }
  }

  const expenses = expensesQuery.data ?? []
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0)
  const revenue = revenueQuery.data ?? 0
  const estimatedProfit = revenue - totalExpenses

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Expenses</h1>
        <ExpenseFormDialog onSaved={refresh} trigger={<Button>New expense</Button>} />
      </div>

      <DateRangeFilter value={dateFilter} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-normal text-muted-foreground">Revenue</CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-semibold">{formatNPR(revenue)}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-normal text-muted-foreground">Expenses</CardTitle>
          </CardHeader>
          <CardContent className="text-xl font-semibold">{formatNPR(totalExpenses)}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-normal text-muted-foreground">Estimated profit</CardTitle>
          </CardHeader>
          <CardContent className={`text-xl font-semibold ${estimatedProfit < 0 ? 'text-destructive' : ''}`}>
            {formatNPR(estimatedProfit)}
          </CardContent>
        </Card>
      </div>

      {expensesQuery.isLoading ? (
        <Skeleton className="h-40" />
      ) : expenses.length === 0 ? (
        <EmptyState title="No expenses in this range" />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {expenses.map((e) => (
              <div key={e.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="flex flex-col">
                  <span className="font-medium">{e.title}</span>
                  <span className="text-muted-foreground text-xs">
                    {e.category.replace(/_/g, ' ')} · {format(new Date(e.expense_date), 'MMM d, yyyy')}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-medium">{formatNPR(e.amount)}</span>
                  <ExpenseFormDialog expense={e} onSaved={refresh} trigger={<Button variant="outline" size="sm">Edit</Button>} />
                  <ConfirmDialog
                    trigger={<Button variant="ghost" size="sm">Delete</Button>}
                    title={`Delete "${e.title}"?`}
                    confirmLabel="Delete"
                    variant="destructive"
                    onConfirm={() => handleDelete(e.id)}
                  />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
