import { Navigate, Outlet } from 'react-router-dom'
import type { UserRole } from '@/features/auth/models/auth'
import { useAuthStore } from '@/store/authStore'

interface RoleBasedRouteProps {
  allowedRoles: UserRole[]
  redirectTo?: string
}

/** Restricts nested routes to authenticated users matching `allowedRoles`. */
export function RoleBasedRoute({ allowedRoles, redirectTo = '/dashboard' }: RoleBasedRouteProps) {
  const token = useAuthStore((s) => s.token)
  const role = useAuthStore((s) => s.user?.role)

  if (!token) return <Navigate to="/login" replace />
  if (!role || !allowedRoles.includes(role)) return <Navigate to={redirectTo} replace />

  return <Outlet />
}
