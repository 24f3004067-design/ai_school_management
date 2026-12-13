
import { Form, Link, useActionData, useNavigation } from 'react-router-dom'

export function LoginPage() {
  const actionData = useActionData() as { error?: string } | undefined
  const navigation = useNavigation()

  return (
    <section className="relative flex min-h-screen items-center justify-center bg-slate-50 px-5">

      {/* Back button */}
      <Link
        to="/"
        className="absolute right-6 top-6 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 shadow-sm transition hover:-translate-x-1 hover:border-blue-300 hover:text-blue-600"
      >
        ← Back
      </Link>

      {/* Login form */}
      <div className="w-full max-w-md animate-[fadeIn_0.6s_ease-out] rounded-2xl border border-slate-200 bg-white p-8 shadow-sm transition duration-300 hover:shadow-lg">

        <h1 className="mb-2 text-2xl font-bold text-slate-900">
          Welcome Back
        </h1>

        <p className="mb-6 text-sm text-slate-500">
          Sign in to your SchoolOS account
        </p>

        {actionData?.error && (
          <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
            {actionData.error}
          </p>
        )}

        <Form method="post" className="space-y-4">

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              name="email"
              type="email"
              required
              placeholder="Enter your email"
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Password
            </label>
            <input
              name="password"
              type="password"
              required
              minLength={8}
              placeholder="Enter your password"
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="flex justify-between text-sm">
            <Link
              className="text-blue-600 transition hover:text-blue-800"
              to="/register"
            >
              Create account
            </Link>

            <Link
              className="text-blue-600 transition hover:text-blue-800"
              to="/forgot-password"
            >
              Forgot password?
            </Link>
          </div>

          <button
            type="submit"
            disabled={navigation.state === 'submitting'}
            className="mt-3 w-full rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white transition duration-200 hover:-translate-y-0.5 hover:bg-blue-700 hover:shadow-md active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {navigation.state === 'submitting'
              ? 'Signing in...'
              : 'Login'}
          </button>

        </Form>
      </div>
    </section>
  )
}
