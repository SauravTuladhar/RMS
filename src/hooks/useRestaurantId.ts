import { useAuth } from '@/features/auth/useAuth'

// Safe non-null: RoleLayout only renders its children once a profile exists.
export function useRestaurantId() {
  const { profile } = useAuth()
  return profile!.restaurant_id!
}
