import type { Session } from '@supabase/supabase-js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { supabase } from '@/integrations/supabase/client'
import { AuthContext, type Profile } from './AuthContext'

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle()
  if (error) throw error
  return data
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [isSessionLoading, setIsSessionLoading] = useState(true)
  const queryClient = useQueryClient()

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setIsSessionLoading(false)
    })

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
      setIsSessionLoading(false)
    })

    return () => subscription.subscription.unsubscribe()
  }, [])

  const user = session?.user ?? null

  const profileQuery = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: () => fetchProfile(user!.id),
    enabled: !!user,
  })

  const profile = profileQuery.data ?? null

  // RLS already blocks a deactivated user from reading/writing any restaurant data --
  // this just gives them an immediate, clear sign-out instead of a confusing wall of
  // empty screens if an owner deactivates them while they're still signed in.
  useEffect(() => {
    if (profile && !profile.is_active) {
      toast.error('Your account has been deactivated. Contact your restaurant owner.')
      void supabase.auth.signOut()
    }
  }, [profile])

  async function signOut() {
    await supabase.auth.signOut()
    queryClient.clear()
  }

  const isLoading = isSessionLoading || (!!user && profileQuery.isLoading)

  return (
    <AuthContext.Provider value={{ session, user, profile, isLoading, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}
