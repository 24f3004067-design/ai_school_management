import { z } from 'zod'

// Mirrors backend validation in backend/app/schemas/authschema.py
export const loginSchema = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
})

export const registerSchema = z.object({
  username: z.string().min(1, 'Username is required').max(100),
  email: z.email('Enter a valid email').max(150),
  password: z.string().min(8, 'At least 8 characters').max(128),
  role: z.enum(['admin', 'teacher', 'student']),
})

export type LoginFormValues = z.infer<typeof loginSchema>
export type RegisterFormValues = z.infer<typeof registerSchema>
