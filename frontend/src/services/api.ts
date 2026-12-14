import axios from 'axios'
import { toast } from 'react-toastify'
import { useAuthStore } from '@/store/authStore'

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '')

export const api = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401 && useAuthStore.getState().token) {
      useAuthStore.getState().clearSession()
      if (!error.config?.url?.includes('/auth/logout')) {
        toast.error('Session expired. Please log in again.', { toastId: 'session-expired' })
      }
    }
    return Promise.reject(error)
  },
)

/** Extracts a readable error message from FastAPI or network errors. */
export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg)
    return error.message
  }
  return error instanceof Error ? error.message : 'Something went wrong'
}
