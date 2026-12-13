import { createBrowserRouter, Navigate } from 'react-router-dom'
import App from '../App'
import { RegisterPage } from '../pages/auth/RegisterPage'
import { LoginPage } from '../pages/auth/LoginPage'
import { DashboardPage } from '../pages/DashboardPage'
import { loginAction, logoutAction, registerAction } from './routeActions'
import { protectedLoader } from './routeLoaders'

export const router = createBrowserRouter([
  { index: true, Component: App },
  { path: '/register', element: <RegisterPage />, action: registerAction },
  { path: '/login', element: <LoginPage />, action: loginAction },
  {
    path: '/dashboard',
    element: <DashboardPage />,
    loader: protectedLoader,
    action: logoutAction,
  },
  { path: '*', element: <Navigate to="/" replace /> },
])
