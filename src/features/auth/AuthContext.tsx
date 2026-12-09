import type { Session, User } from '@supabase/supabase-js'
import { createContext } from 'react'
import type { Database } from '@/integrations/supabase/types'

export type Profile = Database['public']['Tables']['profiles']['Row']

export interface AuthContextValue {
  session: Session | null
  user: User | null
  profile: Profile | null
  // True until the initial session check AND (if signed in) the first profile fetch
  // have both resolved -- route guards must not make a decision before this settles.
  isLoading: boolean
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)
