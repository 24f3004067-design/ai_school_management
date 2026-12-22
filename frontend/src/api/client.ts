import axios from 'axios'
import { useAuthStore } from '@/store/authStore'

// Base URL comes from frontend/.env (VITE_API_URL). Trailing slashes are removed.
const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000').replace(/\/+$/, '')

// One shared Axios instance, so every request uses the same base URL and headers.
export const api = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
})

// Attach the JWT (if we have one) to every request as "Authorization: Bearer <token>".
api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Turn any error into a message we can show the user.
// FastAPI sends errors as { detail: "..." } or, for validation errors (422), { detail: [{ msg: "..." }] }.
export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      return 'Cannot reach the server. Please check your connection and try again.'
    }
    const detail = error.response.data?.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg)
  }
  return 'Something went wrong. Please try again.'
}
