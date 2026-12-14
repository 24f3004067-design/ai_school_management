import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'

/** Allows access only to authenticated users; redirects guests to /login. */
export function ProtectedRoute() {
  const isAuthenticated = useAuthStore((s) => Boolean(s.token))
  const location = useLocation()

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  return <Outlet />
}
