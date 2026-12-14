import { toast } from 'react-toastify'
import { getErrorMessage } from '@/services/api'
import { useAuthStore } from '@/store/authStore'
import { authService } from '../services/authService'
import type { LoginRequest, RegisterRequest } from '../models/auth'

export function useAuth() {
  const isAuthenticated = useAuthStore((s) => Boolean(s.token))
  const setToken = useAuthStore((s) => s.setToken)
  const clearSession = useAuthStore((s) => s.clearSession)

  const login = async (payload: LoginRequest): Promise<boolean> => {
    try {
      const { access_token } = await authService.login(payload)
      setToken(access_token)
      toast.success('Logged in successfully')
      return true
    } catch (error) {
      toast.error(getErrorMessage(error))
      return false
    }
  }

  const register = async (payload: RegisterRequest): Promise<boolean> => {
    try {
      await authService.register(payload)
      toast.success('Account created! Please log in.')
      return true
    } catch (error) {
      toast.error(getErrorMessage(error))
      return false
    }
  }

  const logout = async () => {
    try {
      await authService.logout()
    } catch {
      // Clear local session even if the token already expired or server is unreachable
    } finally {
      clearSession()
      toast.info('Logged out successfully')
    }
  }

  return { isAuthenticated, login, register, logout }
}
