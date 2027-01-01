import { createContext, useContext, useEffect, useState } from 'react'
import { api, enableDemoMode, disableDemoMode } from '../api/client'

const AuthContext = createContext(null)
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    if (localStorage.getItem('northstar-demo') === '1') {
      const role = localStorage.getItem('northstar-demo-role') || 'patient'
      setUser(role === 'admin' ? { id: 1, full_name: 'Demo Administrator', email: 'admin@northstar.demo', role: 'admin' } : { id: 101, full_name: 'Aarav Sharma', email: 'patient@northstar.demo', role: 'patient' })
      setLoading(false); return
    }
    if (window.location.hostname.endsWith('github.io')) {
      setUser(null)
      setLoading(false)
      return
    }
    api('/api/auth/me').then(setUser).catch(() => setUser(null)).finally(() => setLoading(false))
  }, [])
  const login = async (email, password) => { const value = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }); setUser(value); return value }
  const register = async (payload) => { const value = await api('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }); setUser(value); return value }
  const loginDemo = role => {
    enableDemoMode(role)
    const value = role === 'admin' ? { id: 1, full_name: 'Demo Administrator', email: 'admin@northstar.demo', role: 'admin' } : { id: 101, full_name: 'Aarav Sharma', email: 'patient@northstar.demo', role: 'patient' }
    setUser(value); return value
  }
  const logout = async () => { try { if (!localStorage.getItem('northstar-demo')) await api('/api/auth/logout', { method: 'POST' }) } finally { disableDemoMode(); setUser(null) } }
  return <AuthContext.Provider value={{ user, loading, login, register, loginDemo, logout }}>{children}</AuthContext.Provider>
}
export const useAuth = () => useContext(AuthContext)
