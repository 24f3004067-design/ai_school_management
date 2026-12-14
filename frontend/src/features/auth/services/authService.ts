import { api } from '@/services/api'
import type {
  LoginRequest,
  MessageResponse,
  RegisterRequest,
  TokenResponse,
  User,
} from '../models/auth'

export const authService = {
  register: (payload: RegisterRequest) =>
    api.post<User>('/auth/register', payload).then((r) => r.data),

  login: (payload: LoginRequest) =>
    api.post<TokenResponse>('/auth/login', payload).then((r) => r.data),

  logout: () =>
    api.post<MessageResponse>('/auth/logout').then((r) => r.data),
}
