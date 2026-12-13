import { Form, useActionData, useNavigation } from 'react-router-dom'

export function DashboardPage() {
  const actionData = useActionData() as { error?: string } | undefined
  const navigation = useNavigation()
  const isLoggingOut = navigation.state === 'submitting'

  return (
    <section className="mx-auto max-w-5xl p-8">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-slate-900">
          School Management Dashboard
        </h1>
        <Form method="post">
          <button
            type="submit"
            disabled={isLoggingOut}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-red-300 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isLoggingOut ? 'Logging out...' : 'Logout'}
          </button>
        </Form>
      </div>

      {actionData?.error && (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">
          {actionData.error}
        </p>
      )}
    </section>
  )
}
