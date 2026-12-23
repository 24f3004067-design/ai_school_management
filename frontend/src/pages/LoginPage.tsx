import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import { loginUser } from '@/api/auth'
import { getErrorMessage } from '@/api/client'
import { AuthLayout } from '@/components/AuthLayout'
import { Button } from '@/components/Button'
import { ErrorAlert } from '@/components/ErrorAlert'
import { FormInput } from '@/components/FormInput'
import { loginSchema, type LoginFormValues } from '@/schemas/authSchemas'
import { useAuthStore } from '@/store/authStore'

const DEMO_CREDENTIALS = [
  { role: 'Admin', email: 'admin@school.edu', password: 'admin1234', badge: 'bg-blue-100 text-blue-800' },
  { role: 'Teacher', email: 'teacher@school.edu', password: 'teacher1234', badge: 'bg-teal-100 text-teal-800' },
  { role: 'Student', email: 'student@school.edu', password: 'student1234', badge: 'bg-slate-200 text-slate-800' },
] as const

export function LoginPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const setSession = useAuthStore((state) => state.setSession)

  // After registering, the Register page sends the email here so the user doesn't retype it.
  const registeredEmail = (location.state as { email?: string } | null)?.email ?? ''

  // 1. Form state + validation (React Hook Form + Zod)
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: registeredEmail || 'demo@gmail.com',
      password: registeredEmail ? '' : 'demo1234',
    },
  })

  function fillCredentials(email: string, password: string) {
    setValue('email', email, { shouldValidate: true })
    setValue('password', password, { shouldValidate: true })
  }

  // 2. API call with loading/error state (TanStack Query)
  const loginMutation = useMutation({
    mutationFn: loginUser,
    onSuccess: (data, values) => {
      setSession(data.access_token, values.email) // 3. Save token in Zustand (+ localStorage)
      toast.success('Welcome back!')
      navigate('/dashboard', { replace: true }) // 4. Redirect after login
    },
  })

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to your school dashboard."
      footer={
        <>
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-semibold text-blue-600 hover:text-blue-500">
            Register
          </Link>
        </>
      }
    >
      {loginMutation.isError && <ErrorAlert message={getErrorMessage(loginMutation.error)} />}

      <form onSubmit={handleSubmit((values) => loginMutation.mutate(values))} className="space-y-4" noValidate>
        <FormInput
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="you@school.edu"
          error={errors.email?.message}
          {...register('email')}
        />
        <FormInput
          label="Password"
          type="password"
          autoComplete="current-password"
          placeholder="Your password"
          error={errors.password?.message}
          {...register('password')}
        />
        <Button type="submit" className="w-full" isLoading={loginMutation.isPending}>
          {loginMutation.isPending ? 'Logging in...' : 'Log in'}
        </Button>
      </form>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
        <p className="text-xs font-semibold text-slate-700">Demo login credentials (click to fill)</p>
        <div className="mt-2.5 space-y-2">
          {DEMO_CREDENTIALS.map(({ role, email, password, badge }) => (
            <button
              key={role}
              type="button"
              onClick={() => fillCredentials(email, password)}
              className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs transition hover:border-blue-400 hover:bg-blue-50/40"
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className={`shrink-0 rounded-full px-2 py-0.5 font-semibold ${badge}`}>{role}</span>
                <span className="truncate font-medium text-slate-800">{email}</span>
              </span>
              <span className="shrink-0 font-mono text-slate-500">{password}</span>
            </button>
          ))}
        </div>
      </div>
    </AuthLayout>
  )
}
