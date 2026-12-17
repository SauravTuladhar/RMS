import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { changePasswordSchema, type ChangePasswordFormValues } from '@/features/auth/schemas'
import { useAuth } from '@/features/auth/useAuth'
import { supabase } from '@/integrations/supabase/client'
import { getErrorMessage } from '@/lib/errorMessage'
import { logClientError } from '@/lib/logClientError'

/**
 * Self-service "change my own password" -- available to every signed-in role from
 * the account dropdown in DashboardShell. Fully client-side via supabase-js:
 * re-authenticating with the current password (signInWithPassword) confirms it
 * before calling auth.updateUser, since the SDK has no dedicated "verify current
 * password" call. Never sends either password anywhere but Supabase Auth itself --
 * no Edge Function involved, no password ever logged.
 */
export function ChangePasswordDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { user } = useAuth()

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({ resolver: zodResolver(changePasswordSchema) })

  useEffect(() => {
    if (!open) reset()
  }, [open, reset])

  async function onSubmit(values: ChangePasswordFormValues) {
    const email = user?.email
    if (!email) {
      toast.error('No signed-in account found')
      return
    }

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email,
      password: values.currentPassword,
    })
    if (signInError) {
      toast.error('Current password is incorrect')
      return
    }

    const { error: updateError } = await supabase.auth.updateUser({ password: values.password })
    if (updateError) {
      logClientError('ChangePasswordDialog.onSubmit', updateError)
      toast.error(getErrorMessage(updateError, 'Could not update password'))
      return
    }

    toast.success('Password updated')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change password</DialogTitle>
          <DialogDescription>Enter your current password and choose a new one.</DialogDescription>
        </DialogHeader>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="currentPassword">Current password</Label>
            <Input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              {...register('currentPassword')}
            />
            {errors.currentPassword && <p className="text-destructive text-sm">{errors.currentPassword.message}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="newPassword">New password</Label>
            <Input id="newPassword" type="password" autoComplete="new-password" {...register('password')} />
            {errors.password && <p className="text-destructive text-sm">{errors.password.message}</p>}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="confirmPassword">Confirm new password</Label>
            <Input id="confirmPassword" type="password" autoComplete="new-password" {...register('confirmPassword')} />
            {errors.confirmPassword && <p className="text-destructive text-sm">{errors.confirmPassword.message}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Updating…' : 'Update password'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
