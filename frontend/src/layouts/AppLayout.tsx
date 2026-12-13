import { Form, Outlet } from 'react-router-dom'

export function AppLayout() {
  return (
    <main className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between p-4">
          <strong>School Management</strong>
          <Form method="post" action="/logout">
            <button type="submit" className="rounded-lg border border-slate-300 px-4 py-2 text-sm">
              Logout
            </button>
          </Form>
        </div>
      </header>
      <Outlet />
    </main>
  )
}
