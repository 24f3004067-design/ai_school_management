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
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: registeredEmail || 'demo@gmail.com',
      password: registeredEmail ? '' : 'demo1234',
    },
  })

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
    </AuthLayout>
  )
}
