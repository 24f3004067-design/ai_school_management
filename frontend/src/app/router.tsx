import { createBrowserRouter, Navigate } from 'react-router-dom'
import { DashboardPage } from '@/features/dashboard/pages/DashboardPage'
import { LoginPage } from '@/features/auth/pages/LoginPage'
import { RegisterPage } from '@/features/auth/pages/RegisterPage'
import { LandingPage } from '@/features/landing/pages/LandingPage'
import { ProtectedRoute, PublicRoute } from '@/routes'
import { AppLayout } from '@/shared/components/layout/AppLayout'

export const router = createBrowserRouter([
  { path: '/', element: <LandingPage /> },

  // Auth pages (redirect signed-in users away)
  {
    element: <PublicRoute />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/register', element: <RegisterPage /> },
    ],
  },

  // Authenticated pages sharing the app shell
  {
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { path: '/dashboard', element: <DashboardPage /> },
          // Add feature routes here, or wrap with <RoleBasedRoute allowedRoles={['admin']} />
        ],
      },
    ],
  },

  { path: '*', element: <Navigate to="/" replace /> },
])
