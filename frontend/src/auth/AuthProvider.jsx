import { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../api/client'

const AuthContext = createContext(null)
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => { api('/api/auth/me').then(setUser).catch(() => setUser(null)).finally(() => setLoading(false)) }, [])
  const login = async (email, password) => { const value = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }); setUser(value); return value }
  const register = async (payload) => { const value = await api('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }); setUser(value); return value }
  const logout = async () => { try { await api('/api/auth/logout', { method: 'POST' }) } finally { setUser(null) } }
  return <AuthContext.Provider value={{ user, loading, login, register, logout }}>{children}</AuthContext.Provider>
}
export const useAuth = () => useContext(AuthContext)
