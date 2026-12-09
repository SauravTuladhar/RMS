import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { supabase } from '@/integrations/supabase/client'
import { AuthLayout } from './AuthLayout'
import { forgotPasswordSchema, type ForgotPasswordFormValues } from './schemas'

export function ForgotPasswordPage() {
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSent, setIsSent] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({ resolver: zodResolver(forgotPasswordSchema) })

  async function onSubmit(values: ForgotPasswordFormValues) {
    setServerError(null)
    const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) {
      setServerError(error.message)
      return
    }
    setIsSent(true)
  }

  if (isSent) {
    return (
      <AuthLayout title="Check your email" description="Password reset instructions sent">
        <p className="text-muted-foreground text-sm">
          If an account exists for that email, a reset link is on its way.
        </p>
        <Button asChild className="mt-4 w-full">
          <Link to="/login">Back to sign in</Link>
        </Button>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Forgot password" description="We'll email you a reset link">
      <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" {...register('email')} />
          {errors.email && <p className="text-destructive text-sm">{errors.email.message}</p>}
        </div>
        {serverError && <p className="text-destructive text-sm">{serverError}</p>}
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Sending…' : 'Send reset link'}
        </Button>
      </form>
      <p className="text-muted-foreground mt-4 text-center text-sm">
        <Link to="/login" className="text-foreground hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  )
}
