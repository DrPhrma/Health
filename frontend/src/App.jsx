import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthProvider'
import { Loading } from './components/Primitives'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import PatientPage from './pages/PatientPage'
import AdminPage from './pages/AdminPage'

function Gate({ role, children }) {
  const { user, loading } = useAuth()
  if (loading) return <Loading />
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== role) return <Navigate to={user.role === 'admin' ? '/admin' : '/patient'} replace />
  return children
}
export default function App() {
  const { user, loading } = useAuth()
  if (loading) return <Loading />
  return <Routes>
    <Route path="/" element={<LandingPage/>}/>
    <Route path="/login" element={user ? <Navigate to={user.role === 'admin' ? '/admin' : '/patient'} replace/> : <LoginPage mode="login"/>}/>
    <Route path="/register" element={user ? <Navigate to="/patient" replace/> : <LoginPage mode="register"/>}/>
    <Route path="/patient/*" element={<Gate role="patient"><PatientPage/></Gate>}/>
    <Route path="/admin/*" element={<Gate role="admin"><AdminPage/></Gate>}/>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes>
}
