export interface RegisterRequest {
  username: string
  email: string
  password: string
}

export interface EmailRequest {
  email: string
}

export interface LoginRequest {
  email: string
  password: string
}

export interface VerifyOtpRequest {
  email: string
  otp: string
}

export interface ResetPasswordRequest extends VerifyOtpRequest {
  new_password: string
}

export interface MessageResponse {
  message: string
}

export interface LoginResponse {
  access_token: string
  token_type: 'bearer'
}
