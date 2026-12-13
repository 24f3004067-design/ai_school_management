import { redirect, type LoaderFunctionArgs } from 'react-router-dom'
import { authService } from '../services/authService'

export function protectedLoader({ request }: LoaderFunctionArgs) {
  if (!authService.isAuthenticated()) {
    const url = new URL(request.url)
    return redirect(`/login?from=${encodeURIComponent(url.pathname)}`)
  }
  return null
}

export function verifyOtpLoader({ request }: LoaderFunctionArgs) {
  const email = new URL(request.url).searchParams.get('email') ?? ''
  return { email }
}

export function resetPasswordLoader({ request }: LoaderFunctionArgs) {
  const email = new URL(request.url).searchParams.get('email') ?? ''
  return { email }
}
