import { Navigate, Outlet } from 'react-router-dom'
import { useAuthStore } from '@/store/authStore'

interface PublicRouteProps {
  redirectTo?: string
}

/** Guest-only wrapper (e.g. /login, /register); sends signed-in users to dashboard. */
export function PublicRoute({ redirectTo = '/dashboard' }: PublicRouteProps) {
  const isAuthenticated = useAuthStore((s) => Boolean(s.token))
  return isAuthenticated ? <Navigate to={redirectTo} replace /> : <Outlet />
}
