import { api } from './client'

// These types mirror the Pydantic schemas in backend/app/schemas/authschema.py

export interface RegisterRequest {
  username: string // the form's "Name" field
  email: string
  password: string
}

export interface LoginRequest {
  email: string
  password: string
}

export interface UserResponse {
  id: number
  username: string
  email: string
  role: string
}

export interface TokenResponse {
  access_token: string
  token_type: string
}

export interface MessageResponse {
  message: string
}

export const apiStatusQueryKey = ['api-status'] as const
export const currentUserQueryKey = ['current-user'] as const

// POST /auth/register -> 201 { id, username, email, role }
export async function registerUser(data: RegisterRequest) {
  const response = await api.post<UserResponse>('/auth/register', data)
  return response.data
}

// POST /auth/login -> { access_token, token_type }
export async function loginUser(data: LoginRequest) {
  const response = await api.post<TokenResponse>('/auth/login', data)
  return response.data
}

// POST /auth/logout (needs the Bearer token, added by the interceptor) -> { message }
export async function logoutUser() {
  const response = await api.post<MessageResponse>('/auth/logout')
  return response.data
}

// GET /auth/me (needs the Bearer token) -> { id, username, email, role }
export async function getCurrentUser() {
  const response = await api.get<UserResponse>('/auth/me')
  return response.data
}

// GET / -> { message: "AI School SaaS API is running" }
export async function getApiStatus() {
  const response = await api.get<MessageResponse>('/')
  return response.data
}
