import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { supabase } from '@/integrations/supabase/client'
import { AuthLayout } from './AuthLayout'
import { useAuth } from './useAuth'

const manualSchema = z.object({
  restaurantName: z.string().trim().min(2, 'Restaurant name is required'),
  fullName: z.string().trim().min(2, 'Your name is required'),
})
type ManualFormValues = z.infer<typeof manualSchema>

/**
 * Reached when a user is authenticated but has no profile row yet -- the normal case
 * right after confirming their email from SignupPage, since the restaurant/owner RPC
 * couldn't run until a session existed. Finishes automatically from the metadata
 * SignupPage stashed; falls back to a short manual form if that metadata is missing
 * (e.g. the user was created directly in Supabase Studio).
 */
export function CompleteSetupPage() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [serverError, setServerError] = useState<string | null>(null)
  const [isAutoRunning, setIsAutoRunning] = useState(true)
  const attempted = useRef(false)

  const pendingRestaurantName = user?.user_metadata?.pending_restaurant_name as string | undefined
  const pendingFullName = user?.user_metadata?.pending_full_name as string | undefined
  const pendingPhone = user?.user_metadata?.pending_phone as string | null | undefined

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ManualFormValues>({ resolver: zodResolver(manualSchema) })

  async function createRestaurant(restaurantName: string, fullName: string, phone?: string | null) {
    const { error } = await supabase.rpc('create_restaurant_and_owner', {
      p_restaurant_name: restaurantName,
      p_full_name: fullName,
      p_phone: phone ?? null,
    })
    if (error) {
      setServerError(error.message)
      return
    }
    await queryClient.invalidateQueries({ queryKey: ['profile', user?.id] })
    toast.success('Restaurant created')
    navigate('/', { replace: true })
  }

  useEffect(() => {
    if (attempted.current) return
    if (!pendingRestaurantName || !pendingFullName) {
      setIsAutoRunning(false)
      return
    }
    attempted.current = true
    void createRestaurant(pendingRestaurantName, pendingFullName, pendingPhone).finally(() =>
      setIsAutoRunning(false),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingRestaurantName, pendingFullName, pendingPhone])

  if (isAutoRunning) {
    return (
      <AuthLayout title="Finishing setup" description="Creating your restaurant…">
        <p className="text-muted-foreground text-sm">This only takes a moment.</p>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Finish setting up" description="One more step to create your restaurant">
      <form
        className="flex flex-col gap-4"
        onSubmit={handleSubmit((values) => createRestaurant(values.restaurantName, values.fullName))}
        noValidate
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="restaurantName">Restaurant name</Label>
          <Input id="restaurantName" {...register('restaurantName')} />
          {errors.restaurantName && <p className="text-destructive text-sm">{errors.restaurantName.message}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="fullName">Your name</Label>
          <Input id="fullName" {...register('fullName')} />
          {errors.fullName && <p className="text-destructive text-sm">{errors.fullName.message}</p>}
        </div>
        {serverError && <p className="text-destructive text-sm">{serverError}</p>}
        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Creating…' : 'Create restaurant'}
        </Button>
        <Button type="button" variant="ghost" onClick={() => void signOut()}>
          Sign out instead
        </Button>
      </form>
    </AuthLayout>
  )
}
