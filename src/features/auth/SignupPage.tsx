import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { supabase } from '@/integrations/supabase/client'
import { getErrorMessage } from '@/lib/errorMessage'
import { AuthLayout } from './AuthLayout'
import { signupSchema, type SignupFormValues } from './schemas'

export function SignupPage() {
  const navigate = useNavigate()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({ resolver: zodResolver(signupSchema) })

  async function onSubmit(values: SignupFormValues) {
    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        // Stashed on auth.users.raw_user_meta_data regardless of whether this Supabase
        // project requires email confirmation. If it does, signUpData.session below is
        // null and no profile/restaurant is created yet -- CompleteSetupPage reads this
        // metadata to finish the job the first time the now-confirmed user signs in.
        data: {
          pending_restaurant_name: values.restaurantName,
          pending_full_name: values.fullName,
          pending_phone: values.phone || null,
          pending_signup_code: values.code,
        },
      },
    })
    if (signUpError) {
      toast.error(getErrorMessage(signUpError, 'Unable to create account'))
      return
    }
    if (!signUpData.session) {
      toast.success('Check your email to confirm your account, then sign in.')
      navigate('/login', { replace: true })
      return
    }

    const { error: rpcError } = await supabase.rpc('create_restaurant_and_admin', {
      p_restaurant_name: values.restaurantName,
      p_full_name: values.fullName,
      p_phone: values.phone || null,
      p_signup_code: values.code,
    })
    if (rpcError) {
      toast.error(getErrorMessage(rpcError, 'Unable to create restaurant'))
      return
    }

    toast.success('Restaurant created')
    navigate('/', { replace: true })
  }

  return (
    <AuthLayout title="Create your restaurant" description="Sets you up as the Admin">
      <form className="flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="restaurantName">Restaurant name</Label>
          <Input id="restaurantName" {...register('restaurantName')} />
          {errors.restaurantName && <p className="text-destructive text-sm">{errors.restaurantName.message}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="code">Registration code</Label>
          <Input id="code" {...register('code')} />
          {errors.code && <p className="text-destructive text-sm">{errors.code.message}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="fullName">Your name</Label>
          <Input id="fullName" {...register('fullName')} />
          {errors.fullName && <p className="text-destructive text-sm">{errors.fullName.message}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" {...register('email')} />
          {errors.email && <p className="text-destructive text-sm">{errors.email.message}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="phone">Phone (optional)</Label>
          <Input id="phone" type="tel" {...register('phone')} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">Password</Label>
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
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Creating…' : 'Create restaurant'}
        </Button>
      </form>
      <p className="text-muted-foreground mt-4 text-center text-sm">
        Already have an account?{' '}
        <Link to="/login" className="text-foreground hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  )
}
