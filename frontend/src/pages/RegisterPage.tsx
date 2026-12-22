import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import { registerUser } from '@/api/auth'
import { getErrorMessage } from '@/api/client'
import { AuthLayout } from '@/components/AuthLayout'
import { Button } from '@/components/Button'
import { ErrorAlert } from '@/components/ErrorAlert'
import { FormInput } from '@/components/FormInput'
import { registerSchema, type RegisterFormValues } from '@/schemas/authSchemas'

export function RegisterPage() {
  const navigate = useNavigate()

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '' },
  })

  const registerMutation = useMutation({
    // The backend calls this field `username`, so we map the form's "name" to it.
    mutationFn: (values: RegisterFormValues) =>
      registerUser({ username: values.name, email: values.email, password: values.password }),
    onSuccess: (_user, values) => {
      toast.success('Account created! Please log in.')
      navigate('/login', { state: { email: values.email } })
    },
  })

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Start using AI-powered exam analytics in minutes."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-blue-600 hover:text-blue-500">
            Log in
          </Link>
        </>
      }
    >
      {registerMutation.isError && <ErrorAlert message={getErrorMessage(registerMutation.error)} />}

      <form onSubmit={handleSubmit((values) => registerMutation.mutate(values))} className="space-y-4" noValidate>
        <FormInput
          label="Name"
          autoComplete="name"
          placeholder="Your name"
          error={errors.name?.message}
          {...register('name')}
        />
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
          autoComplete="new-password"
          placeholder="At least 8 characters"
          error={errors.password?.message}
          {...register('password')}
        />
        <Button type="submit" className="w-full" isLoading={registerMutation.isPending}>
          {registerMutation.isPending ? 'Creating account...' : 'Create account'}
        </Button>
      </form>
    </AuthLayout>
  )
}
