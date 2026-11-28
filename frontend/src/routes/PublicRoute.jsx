import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import Spinner from '@/components/common/Spinner'

// Redirect logged-in users away from login/register
export default function PublicRoute() {
  const { user, loading } = useAuth()
  if (loading) return <Spinner fullscreen />
  return user ? <Navigate to="/dashboard" replace /> : <Outlet />
}
