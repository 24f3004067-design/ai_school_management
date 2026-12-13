import { Form, useActionData, useLoaderData } from 'react-router-dom'

export function ResetPasswordPage() {
  const { email } = useLoaderData() as { email: string }
  const actionData = useActionData() as { error?: string } | undefined

  return (
    <section className="mx-auto flex min-h-screen max-w-md items-center px-6">
      <Form method="post" className="w-full rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="mb-6 text-2xl font-bold">Reset password</h1>
        {actionData?.error && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{actionData.error}</p>}
        <div className="space-y-4">
          <input name="email" type="email" required defaultValue={email} placeholder="Email" className="w-full rounded-lg border border-slate-300 px-4 py-3" />
          <input name="otp" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required placeholder="6-digit OTP" className="w-full rounded-lg border border-slate-300 px-4 py-3" />
          <input name="new_password" type="password" minLength={8} maxLength={128} required placeholder="New password" className="w-full rounded-lg border border-slate-300 px-4 py-3" />
        </div>
        <button className="mt-6 w-full rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white">Update password</button>
      </Form>
    </section>
  )
}
