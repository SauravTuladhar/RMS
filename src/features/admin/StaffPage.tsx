import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { useRestaurantId } from '@/hooks/useRestaurantId'
import { useSettings } from '@/hooks/useSettings'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'
import { roleLabel } from '@/lib/roleLabel'
import type { RestaurantSettings } from '@/services/settings'
import { createStaffLogin, listStaff, resetStaffPassword, updateStaff, type Staff } from '@/services/staff'

const MIN_PASSWORD_LENGTH = 8

const CREATABLE_ROLES = ['ADMIN', 'SERVICE', 'RESTRODESK', 'CHEF', 'HOTELDESK'] as const

// ADMIN is always creatable; the rest belong to one module or the other, so a
// disabled module hides it from the options (the create-staff edge function
// enforces this server-side too -- this is just the UX-level filter).
function isRoleCreatable(role: (typeof CREATABLE_ROLES)[number], settings: RestaurantSettings | undefined) {
  if (role === 'ADMIN') return true
  if (role === 'HOTELDESK') return settings?.hotel_module_enabled ?? true
  return settings?.restaurant_module_enabled ?? true
}

function AddStaffDialog({ onSaved }: { onSaved: () => void }) {
  const restaurantId = useRestaurantId()
  const settingsQuery = useSettings(restaurantId)
  const availableRoles = CREATABLE_ROLES.filter((r) => isRoleCreatable(r, settingsQuery.data))
  const [open, setOpen] = useState(false)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [role, setRole] = useState<(typeof CREATABLE_ROLES)[number]>('SERVICE')
  const [submitting, setSubmitting] = useState(false)
  const [createdCredentials, setCreatedCredentials] = useState<{ email: string; tempPassword: string } | null>(null)

  function reset() {
    setFullName('')
    setEmail('')
    setPhone('')
    setRole(availableRoles[0] ?? 'ADMIN')
    setCreatedCredentials(null)
  }

  async function handleSubmit() {
    if (!fullName.trim() || !email.trim()) {
      toast.error('Name and email are required')
      return
    }
    setSubmitting(true)
    try {
      const result = await createStaffLogin({ fullName: fullName.trim(), email: email.trim(), phone: phone.trim() || null, role })
      setCreatedCredentials({ email: result.email, tempPassword: result.temp_password })
      toast.success('Staff login created')
      onSaved()
    } catch (error) {
      logClientError('StaffPage.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not create staff login'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) reset()
      }}
    >
      <DialogTrigger asChild>
        <Button>Add staff</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add staff</DialogTitle>
        </DialogHeader>
        {createdCredentials ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm">
              Login created for <span className="font-medium">{createdCredentials.email}</span>. Share this temporary
              password — they should change it after signing in.
            </p>
            <code className="rounded-md bg-muted px-3 py-2 text-sm">{createdCredentials.tempPassword}</code>
            <Button onClick={() => setOpen(false)}>Done</Button>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="new_full_name">Full name</Label>
                <Input id="new_full_name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="new_email">Email</Label>
                <Input id="new_email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="new_phone">Phone</Label>
                <Input id="new_phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Role</Label>
                <Select value={role} onValueChange={(v) => setRole(v as (typeof CREATABLE_ROLES)[number])}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {availableRoles.map((r) => (
                      <SelectItem key={r} value={r}>
                        {roleLabel(r)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button onClick={handleSubmit} disabled={submitting}>
                {submitting ? 'Creating…' : 'Create login'}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function StaffEditDialog({ staff, onSaved }: { staff: Staff; onSaved: () => void }) {
  const restaurantId = useRestaurantId()
  const settingsQuery = useSettings(restaurantId)
  const availableRoles = CREATABLE_ROLES.filter((r) => isRoleCreatable(r, settingsQuery.data))
  // The staff member's current role always stays selectable even if its module is now
  // disabled -- otherwise the Select would show blank for an existing HOTELDESK/etc. account.
  const roleOptions: Staff['role'][] = availableRoles.some((r) => (r as string) === staff.role)
    ? availableRoles
    : [...availableRoles, staff.role]
  const [open, setOpen] = useState(false)
  const [fullName, setFullName] = useState(staff.full_name)
  const [phone, setPhone] = useState(staff.phone ?? '')
  const [role, setRole] = useState<Staff['role']>(staff.role)
  const [isActive, setIsActive] = useState(staff.is_active)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit() {
    setSubmitting(true)
    try {
      await updateStaff(staff.id, { full_name: fullName.trim(), phone: phone.trim() || null, role, is_active: isActive })
      toast.success('Staff member updated')
      setOpen(false)
      onSaved()
    } catch (error) {
      logClientError('StaffPage.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not update staff member'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit staff member</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="full_name">Full name</Label>
            <Input id="full_name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="phone">Phone</Label>
            <Input id="phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label>Role</Label>
            <Select value={role} onValueChange={(v) => setRole(v as Staff['role'])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {roleOptions.map((r) => (
                  <SelectItem key={r} value={r}>
                    {roleLabel(r)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center justify-between">
            <Label>Active</Label>
            <Switch checked={isActive} onCheckedChange={setIsActive} />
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

function ResetStaffPasswordDialog({ staff }: { staff: Staff }) {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  function reset() {
    setPassword('')
    setConfirmPassword('')
  }

  async function handleSubmit() {
    if (password.length < MIN_PASSWORD_LENGTH) {
      toast.error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters`)
      return
    }
    if (password !== confirmPassword) {
      toast.error('Passwords do not match')
      return
    }
    setSubmitting(true)
    try {
      await resetStaffPassword({ userId: staff.id, password })
      toast.success(`Password updated for ${staff.full_name}`)
      setOpen(false)
    } catch (error) {
      logClientError('StaffPage.ResetStaffPasswordDialog.handleSubmit', error)
      toast.error(getErrorMessage(error, 'Could not reset password'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) reset()
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          Reset password
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reset password for {staff.full_name}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <p className="text-muted-foreground text-sm">
            Sets a new password for this staff member immediately. Share it with them out of band — they aren't
            notified automatically.
          </p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`reset_password_${staff.id}`}>New password</Label>
            <Input
              id={`reset_password_${staff.id}`}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`reset_confirm_password_${staff.id}`}>Confirm new password</Label>
            <Input
              id={`reset_confirm_password_${staff.id}`}
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Updating…' : 'Update password'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function AdminStaffPage() {
  const restaurantId = useRestaurantId()
  const queryClient = useQueryClient()

  const staffQuery = useQuery({
    queryKey: ['staff', restaurantId],
    queryFn: () => listStaff(restaurantId),
  })

  function refresh() {
    void queryClient.invalidateQueries({ queryKey: ['staff', restaurantId] })
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Staff" actions={<AddStaffDialog onSaved={refresh} />} />

      {staffQuery.isLoading && (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      )}

      {staffQuery.isError && <EmptyState title="Couldn't load staff" description={(staffQuery.error as Error).message} />}

      {staffQuery.data && staffQuery.data.length === 0 && (
        <EmptyState title="No staff yet" description="Add a login for each team member to get them into the app." />
      )}

      {staffQuery.data && staffQuery.data.length > 0 && (
        <Card>
          <CardContent className="divide-y p-0">
            {staffQuery.data.map((staff) => (
              <div key={staff.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="bg-primary/10 text-primary flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold">
                    {staff.full_name.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="flex flex-col">
                    <span className="font-medium">{staff.full_name}</span>
                    <span className="text-muted-foreground text-xs">{staff.email} {staff.phone ? `· ${staff.phone}` : ''}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{roleLabel(staff.role)}</Badge>
                  {!staff.is_active && <Badge variant="outline">Inactive</Badge>}
                  <ResetStaffPasswordDialog staff={staff} />
                  <StaffEditDialog staff={staff} onSaved={refresh} />
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
