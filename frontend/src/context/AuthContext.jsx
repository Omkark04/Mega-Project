import { createContext, useCallback, useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import * as authService from '@/services/auth.service'
import { hasSavedSessionFlag, refreshAccessToken, setAccessToken, setAuthFailureHandler } from '@/services/api'

export const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [company, setCompany] = useState(null)
  const [permissions, setPermissions] = useState([])
  const [loading, setLoading] = useState(true)
  const queryClient = useQueryClient()

  const applyProfile = useCallback((p) => {
    setUser(p.user)
    setCompany(p.company || null)
    setPermissions(p.permissions || [])
  }, [])

  const clear = useCallback(() => {
    setAccessToken(null)
    setUser(null)
    setCompany(null)
    setPermissions([])
    queryClient.clear()
  }, [queryClient])

  // Restore the session on page load using the httpOnly refresh cookie (only if a session was previously established)
  useEffect(() => {
    setAuthFailureHandler(clear)
    if (!hasSavedSessionFlag()) {
      setLoading(false)
      return
    }
    ;(async () => {
      try {
        await refreshAccessToken()
        const res = await authService.me()
        applyProfile(res.data)
      } catch {
        clear()
      } finally {
        setLoading(false)
      }
    })()
  }, [clear, applyProfile])

  const login = useCallback(async (credentials) => {
    const res = await authService.login(credentials)
    setAccessToken(res.data.accessToken)
    applyProfile(res.data)
    return res.data.user
  }, [applyProfile])

  const logout = useCallback(async () => {
    try { await authService.logout() } finally { clear() }
  }, [clear])

  const refreshProfile = useCallback(async () => {
    const res = await authService.me()
    applyProfile(res.data)
  }, [applyProfile])

  const value = useMemo(
    () => ({ user, company, permissions, setCompany, loading, isAuthenticated: !!user, login, logout, refreshProfile }),
    [user, company, permissions, loading, login, logout, refreshProfile],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
