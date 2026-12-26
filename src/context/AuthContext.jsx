import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase.js'

const AuthCtx = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [ready, setReady] = useState(false)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])

  const uid = session?.user?.id
  useEffect(() => {
    if (!ready) return
    if (!uid) { setIsAdmin(false); setChecking(false); return }
    setChecking(true)
    supabase.from('admins').select('user_id').eq('user_id', uid).maybeSingle()
      .then(({ data }) => { setIsAdmin(Boolean(data)); setChecking(false) })
  }, [uid, ready])

  const value = {
    session,
    user: session?.user ?? null,
    isAdmin,
    loading: !ready || checking,
    signOut: () => supabase.auth.signOut(),
  }
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>
}

export const useAuth = () => useContext(AuthCtx)
