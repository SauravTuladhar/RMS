import { useQuery, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { DateRangeFilter } from '@/components/common/DateRangeFilter'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { useDateRangeFilter } from '@/hooks/useDateRangeFilter'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { useSettings } from '@/hooks/useSettings'
import { supabase } from '@/integrations/supabase/client'
import { formatNPR } from '@/lib/currency'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { listAuditLogs } from '@/services/audit'
import { createTableHourlyRate, deleteTableHourlyRate, listTableHourlyRates } from '@/services/billing'
import { getRestaurant, updateRestaurant, updateSettings } from '@/services/settings'
import { listStaff } from '@/services/staff'

function HourlyRatesCard() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()
  const [newRate, setNewRate] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const ratesQuery = useQuery({
    queryKey: ['tableHourlyRates', restaurantId],
    queryFn: () => listTableHourlyRates(restaurantId),
  })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['tableHourlyRates', restaurantId] })
  }

  async function handleAdd() {
    const value = Number(newRate)
    if (!value || value <= 0) {
      toast.error('Enter a valid rate')
      return
    }
    setSubmitting(true)
    try {
      await createTableHourlyRate(restaurantId, value)
      setNewRate('')
      toast.success('Rate added')
      refresh()
    } catch (error) {
      logClientError('SettingsPage.handleAddHourlyRate', error)
      toast.error(getErrorMessage(error, 'Could not add rate'))
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete(id: string) {
    try {
      await deleteTableHourlyRate(id)
      toast.success('Rate removed')
      refresh()
    } catch (error) {
      logClientError('SettingsPage.handleDeleteHourlyRate', error)
      toast.error(getErrorMessage(error, 'Could not remove rate'))
    }
  }

  const rates = ratesQuery.data ?? []

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Table hourly rates</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <p className="text-muted-foreground text-sm">
          Preset per-hour rates staff can pick from when billing a table for time occupied. At least one rate must be
          added here before staff can apply the charge on an order.
        </p>
        {ratesQuery.isLoading ? (
          <Skeleton className="h-10" />
        ) : rates.length === 0 ? (
          <p className="text-muted-foreground text-sm">No preset rates yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {rates.map((r) => (
              <div key={r.id} className="flex items-center gap-2 rounded-md border px-2 py-1 text-sm">
                <span>{formatNPR(r.rate)}/hr</span>
                <button
                  type="button"
                  onClick={() => handleDelete(r.id)}
                  className="text-muted-foreground hover:text-destructive"
                  aria-label={`Remove ${formatNPR(r.rate)}/hr`}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex gap-2">
          <Input
            type="number"
            step="0.01"
            placeholder="New rate"
            value={newRate}
            onChange={(e) => setNewRate(e.target.value)}
            className="w-40"
          />
          <Button variant="outline" size="sm" onClick={handleAdd} disabled={submitting}>
            Add rate
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function AuditLogTab() {
  const restaurantId = useRestaurantId()
  const dateFilter = useDateRangeFilter('last7')

  const logsQuery = useQuery({
    queryKey: ['auditLogs', restaurantId, dateFilter.range.from.toISOString(), dateFilter.range.to.toISOString()],
    queryFn: () => listAuditLogs(restaurantId, { from: dateFilter.range.from, to: dateFilter.range.to }),
  })
  const staffQuery = useQuery({ queryKey: ['staff', restaurantId], queryFn: () => listStaff(restaurantId) })
  const nameById = new Map((staffQuery.data ?? []).map((s) => [s.id, s.full_name]))

  if (logsQuery.isLoading) return <Skeleton className="h-64" />
  const logs = logsQuery.data ?? []

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <DateRangeFilter value={dateFilter} />
      </div>
      {logs.length === 0 ? (
        <EmptyState title="No activity in this range" />
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Who</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Entity</TableHead>
              <TableHead>Details</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {logs.map((log) => (
              <TableRow key={log.id}>
                <TableCell className="whitespace-nowrap text-sm">{format(new Date(log.created_at), 'MMM d, h:mm a')}</TableCell>
                <TableCell className="text-sm">{log.actor_id ? nameById.get(log.actor_id) ?? 'Unknown' : 'System'}</TableCell>
                <TableCell className="text-sm">{log.action}</TableCell>
                <TableCell className="text-sm">{log.entity_type}</TableCell>
                <TableCell className="max-w-xs truncate text-xs text-muted-foreground">{JSON.stringify(log.metadata)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}

export function AdminSettingsPage() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()

  const restaurantQuery = useQuery({ queryKey: ['restaurant', restaurantId], queryFn: () => getRestaurant(restaurantId) })
  const settingsQuery = useSettings(restaurantId)

  const [restaurantForm, setRestaurantForm] = useState<{
    name: string
    legal_name: string
    address: string
    phone: string
    email: string
    logo_url: string
    hours_text: string
  } | null>(null)
  const [settingsForm, setSettingsForm] = useState<{
    tax_percent: string
    service_charge_percent: string
    invoice_prefix: string
    low_stock_notifications_enabled: boolean
    hourly_table_charge_enabled: boolean
    hotel_module_enabled: boolean
    restaurant_module_enabled: boolean
  } | null>(null)
  const [savingRestaurant, setSavingRestaurant] = useState(false)
  const [savingSettings, setSavingSettings] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)

  if (restaurantForm === null && restaurantQuery.data) {
    setRestaurantForm({
      name: restaurantQuery.data.name,
      legal_name: restaurantQuery.data.legal_name ?? '',
      address: restaurantQuery.data.address ?? '',
      phone: restaurantQuery.data.phone ?? '',
      email: restaurantQuery.data.email ?? '',
      logo_url: restaurantQuery.data.logo_url ?? '',
      hours_text: restaurantQuery.data.hours_text ?? '',
    })
  }
  if (settingsForm === null && settingsQuery.data) {
    setSettingsForm({
      tax_percent: String(settingsQuery.data.tax_percent),
      service_charge_percent: String(settingsQuery.data.service_charge_percent),
      invoice_prefix: settingsQuery.data.invoice_prefix,
      low_stock_notifications_enabled: settingsQuery.data.low_stock_notifications_enabled,
      hourly_table_charge_enabled: settingsQuery.data.hourly_table_charge_enabled,
      hotel_module_enabled: settingsQuery.data.hotel_module_enabled,
      restaurant_module_enabled: settingsQuery.data.restaurant_module_enabled,
    })
  }

  async function handleSaveRestaurant() {
    if (!restaurantForm || !restaurantQuery.data) return
    setSavingRestaurant(true)
    try {
      await updateRestaurant(restaurantQuery.data.id, {
        name: restaurantForm.name.trim(),
        legal_name: restaurantForm.legal_name.trim() || null,
        address: restaurantForm.address.trim() || null,
        phone: restaurantForm.phone.trim() || null,
        email: restaurantForm.email.trim() || null,
        hours_text: restaurantForm.hours_text.trim() || null,
      })
      toast.success('Restaurant details updated')
      void queryClient.invalidateQueries({ queryKey: ['restaurant', restaurantId] })
    } catch (error) {
      logClientError('SettingsPage.handleSaveRestaurant', error)
      toast.error(getErrorMessage(error, 'Could not save restaurant details'))
    } finally {
      setSavingRestaurant(false)
    }
  }

  async function handleLogoSelected(file: File | undefined) {
    if (!file || !restaurantForm || !restaurantQuery.data) return
    setUploadingLogo(true)
    try {
      const ext = file.name.split('.').pop() || 'png'
      const path = `${restaurantQuery.data.id}/${crypto.randomUUID()}.${ext}`
      const { error: uploadError } = await supabase.storage.from('restaurant-logos').upload(path, file, { upsert: true })
      if (uploadError) throw uploadError
      const { data } = supabase.storage.from('restaurant-logos').getPublicUrl(path)
      await updateRestaurant(restaurantQuery.data.id, { logo_url: data.publicUrl })
      setRestaurantForm({ ...restaurantForm, logo_url: data.publicUrl })
      void queryClient.invalidateQueries({ queryKey: ['restaurant', restaurantId] })
      toast.success('Logo updated')
    } catch (error) {
      logClientError('SettingsPage.handleLogoSelected', error)
      toast.error(getErrorMessage(error, 'Could not upload logo'))
    } finally {
      setUploadingLogo(false)
    }
  }

  async function handleSaveSettings() {
    if (!settingsForm || !settingsQuery.data) return
    setSavingSettings(true)
    try {
      await updateSettings(settingsQuery.data.id, {
        tax_percent: Number(settingsForm.tax_percent) || 0,
        service_charge_percent: Number(settingsForm.service_charge_percent) || 0,
        invoice_prefix: settingsForm.invoice_prefix.trim() || 'INV',
        low_stock_notifications_enabled: settingsForm.low_stock_notifications_enabled,
        hourly_table_charge_enabled: settingsForm.hourly_table_charge_enabled,
        hotel_module_enabled: settingsForm.hotel_module_enabled,
        restaurant_module_enabled: settingsForm.restaurant_module_enabled,
      })
      toast.success('Settings updated')
      void queryClient.invalidateQueries({ queryKey: ['settings', restaurantId] })
    } catch (error) {
      logClientError('SettingsPage.handleSaveSettings', error)
      toast.error(getErrorMessage(error, 'Could not save settings'))
    } finally {
      setSavingSettings(false)
    }
  }

  if (restaurantQuery.isLoading || settingsQuery.isLoading) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-64" />
        <Skeleton className="h-48" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" />

      <Tabs defaultValue="general">
        <TabsList>
          <TabsTrigger value="general">General</TabsTrigger>
          <TabsTrigger value="audit">Audit log</TabsTrigger>
        </TabsList>
        <TabsContent value="general">
          <div className="flex flex-col gap-6">
            {restaurantForm && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Restaurant profile</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="logo_file">Logo</Label>
                    <div className="flex items-center gap-3">
                      {restaurantForm.logo_url ? (
                        <img src={restaurantForm.logo_url} alt="Restaurant logo" className="size-16 rounded-lg border object-cover" />
                      ) : (
                        <div className="flex size-16 items-center justify-center rounded-lg border text-muted-foreground text-xs">No logo</div>
                      )}
                      <div className="flex flex-col gap-1.5">
                        <Input
                          id="logo_file"
                          type="file"
                          accept="image/*"
                          disabled={uploadingLogo}
                          onChange={(e) => handleLogoSelected(e.target.files?.[0])}
                        />
                        {uploadingLogo && <p className="text-muted-foreground text-sm">Uploading…</p>}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <Label>Name</Label>
                      <Input value={restaurantForm.name} onChange={(e) => setRestaurantForm({ ...restaurantForm, name: e.target.value })} />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label>Legal name</Label>
                      <Input
                        value={restaurantForm.legal_name}
                        onChange={(e) => setRestaurantForm({ ...restaurantForm, legal_name: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label>Address</Label>
                    <Input value={restaurantForm.address} onChange={(e) => setRestaurantForm({ ...restaurantForm, address: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <Label>Phone</Label>
                      <Input value={restaurantForm.phone} onChange={(e) => setRestaurantForm({ ...restaurantForm, phone: e.target.value })} />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label>Email</Label>
                      <Input value={restaurantForm.email} onChange={(e) => setRestaurantForm({ ...restaurantForm, email: e.target.value })} />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label>Hours</Label>
                    <Textarea
                      placeholder={'e.g. 7:00 AM - 10:00 PM, open every day'}
                      value={restaurantForm.hours_text}
                      onChange={(e) => setRestaurantForm({ ...restaurantForm, hours_text: e.target.value })}
                    />
                    <p className="text-muted-foreground text-xs">Shown on the public restaurant page.</p>
                  </div>
                  <Button onClick={handleSaveRestaurant} disabled={savingRestaurant} className="w-fit">
                    {savingRestaurant ? 'Saving…' : 'Save restaurant details'}
                  </Button>
                </CardContent>
              </Card>
            )}

            {settingsForm && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Billing &amp; operations</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1.5">
                      <Label>Tax (%)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={settingsForm.tax_percent}
                        onChange={(e) => setSettingsForm({ ...settingsForm, tax_percent: e.target.value })}
                      />
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <Label>Service charge (%)</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={settingsForm.service_charge_percent}
                        onChange={(e) => setSettingsForm({ ...settingsForm, service_charge_percent: e.target.value })}
                      />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label>Invoice prefix</Label>
                    <Input
                      value={settingsForm.invoice_prefix}
                      onChange={(e) => setSettingsForm({ ...settingsForm, invoice_prefix: e.target.value })}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label>Low stock notifications</Label>
                    <Switch
                      checked={settingsForm.low_stock_notifications_enabled}
                      onCheckedChange={(v) => setSettingsForm({ ...settingsForm, low_stock_notifications_enabled: v })}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label>Table hourly charge</Label>
                    <Switch
                      checked={settingsForm.hourly_table_charge_enabled}
                      onCheckedChange={(v) => setSettingsForm({ ...settingsForm, hourly_table_charge_enabled: v })}
                    />
                  </div>
                  <Button onClick={handleSaveSettings} disabled={savingSettings} className="w-fit">
                    {savingSettings ? 'Saving…' : 'Save settings'}
                  </Button>
                </CardContent>
              </Card>
            )}

            {settingsForm && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Modules</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <Label>Hotel features</Label>
                    <Switch
                      checked={settingsForm.hotel_module_enabled}
                      onCheckedChange={(v) => setSettingsForm({ ...settingsForm, hotel_module_enabled: v })}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label>Restaurant features</Label>
                    <Switch
                      checked={settingsForm.restaurant_module_enabled}
                      onCheckedChange={(v) => setSettingsForm({ ...settingsForm, restaurant_module_enabled: v })}
                    />
                  </div>
                  <p className="text-muted-foreground text-xs">
                    Turning a module off hides its staff dashboards, navigation, and public pages for this
                    restaurant.
                  </p>
                  <Button onClick={handleSaveSettings} disabled={savingSettings} className="w-fit">
                    {savingSettings ? 'Saving…' : 'Save settings'}
                  </Button>
                </CardContent>
              </Card>
            )}

            <HourlyRatesCard />
          </div>
        </TabsContent>
        <TabsContent value="audit">
          <AuditLogTab />
        </TabsContent>
      </Tabs>
    </div>
  )
}
