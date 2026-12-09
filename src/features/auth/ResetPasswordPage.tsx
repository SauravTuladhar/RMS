import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { supabase } from '@/integrations/supabase/client'
import { AuthLayout } from './AuthLayout'
import { resetPasswordSchema, type ResetPasswordFormValues } from './schemas'
import { useAuth } from './useAuth'

/**
 * Reached from the recovery link Supabase emails after ForgotPasswordPage -- the
 * client's detectSessionInUrl exchanges that link's token for a real session before
 * this renders, so `user` below is that session's user, not a normal logged-in visitor.
 * Deliberately not wrapped in RequireGuest: that would bounce an already-profiled user
 * straight to their dashboard before they get to set a new password.
 */
export function ResetPasswordPage() {
  const { user, isLoading } = useAuth()
  const navigate = useNavigate()
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({ resolver: zodResolver(resetPasswordSchema) })

  async function onSubmit(values: ResetPasswordFormValues) {
    setServerError(null)
    const { error } = await supabase.auth.updateUser({ password: values.password })
    if (error) {
      setServerError(error.message)
      return
    }
    toast.success('Password updated')
    navigate('/', { replace: true })
  }

  if (isLoading) {
    return (
      <AuthLayout title="Reset password" description="Checking your reset link…">
        <p className="text-muted-foreground text-sm">One moment.</p>
      </AuthLayout>
    )
  }

  if (!user) {
    return (
      <AuthLayout title="Reset link expired" description="Request a new password reset">
        <p className="text-muted-foreground text-sm">
          This link is invalid or has expired. Go back to the sign-in page and request a new one.
        </p>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Reset password" description="Choose a new password">
      <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">New password</Label>
          <Input id="password" type="password" autoComplete="new-password" {...register('password')} />
          {errors.password && <p className="text-destructive text-sm">{errors.password.message}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="confirmPassword">Confirm password</Label>
          <Input id="confirmPassword" type="password" autoComplete="new-password" {...register('confirmPassword')} />
          {errors.confirmPassword && (
            <p className="text-destructive text-sm">{errors.confirmPassword.message}</p>
          )}
        </div>
        {serverError && <p className="text-destructive text-sm">{serverError}</p>}
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Updating…' : 'Update password'}
        </Button>
      </form>
    </AuthLayout>
  )
}
