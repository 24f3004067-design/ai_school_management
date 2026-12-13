import { apiRequest } from '../api/apiClient'
import type {
  EmailRequest,
  LoginRequest,
  LoginResponse,
  MessageResponse,
  RegisterRequest,
  ResetPasswordRequest,
  VerifyOtpRequest,
} from '../models/auth'

function post<T>(path: string, payload: object) {
  return apiRequest<T>(path, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export const authService = {
  register: (payload: RegisterRequest) =>
    post<MessageResponse>('/auth/register', payload),
  verifyOtp: (payload: VerifyOtpRequest) =>
    post<MessageResponse>('/auth/verify-otp', payload),
  resendOtp: (payload: EmailRequest) =>
    post<MessageResponse>('/auth/resend-otp', payload),
  login: (payload: LoginRequest) =>
    post<LoginResponse>('/auth/login', payload),
  forgotPassword: (payload: EmailRequest) =>
    post<MessageResponse>('/auth/forgot-password', payload),
  resetPassword: (payload: ResetPasswordRequest) =>
    post<MessageResponse>('/auth/reset-password', payload),
  saveSession: (response: LoginResponse) =>
    localStorage.setItem('access_token', response.access_token),
  logout: () => localStorage.removeItem('access_token'),
  isAuthenticated: () =>
    Boolean(localStorage.getItem('access_token')),
}
