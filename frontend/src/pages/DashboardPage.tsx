import { lazy, Suspense, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Form, Link, useLoaderData, useNavigation } from 'react-router-dom'
import Skeleton from 'react-loading-skeleton'
import {
  LuBrainCircuit,
  LuChartColumn,
  LuClipboardList,
  LuClock,
  LuGraduationCap,
  LuLightbulb,
  LuLogOut,
  LuMail,
  LuScanLine,
  LuServer,
  LuTarget,
  LuUser,
  LuUsers,
} from 'react-icons/lu'
import { apiStatusQueryKey, getApiStatus } from '@/api/auth'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/Button'
import { ErrorAlert } from '@/components/ErrorAlert'
import type { DashboardLoaderData } from '@/router'

const DashboardAnalytics = lazy(() => import('@/components/charts/DashboardAnalytics'))

const upcomingModules = [
  { icon: LuChartColumn, title: 'Exam analytics' },
  { icon: LuTarget, title: 'Learning gap detection' },
  { icon: LuLightbulb, title: 'Teacher recommendations' },
]

export function DashboardPage() {
  // User info prepared by protectedLoader in router.tsx (runs before this page renders).
  const { email, userId, expiresAt } = useLoaderData() as DashboardLoaderData

  // True while the logout <Form> is being submitted to the /logout action.
  const navigation = useNavigation()
  const isLoggingOut = navigation.state !== 'idle' && navigation.formAction === '/logout'

  // Fetch + cache the backend health check (GET /). Cached for 1 minute.
  const apiStatus = useQuery({
    queryKey: apiStatusQueryKey,
    queryFn: getApiStatus,
  })

  return (
    <div className="min-h-screen bg-slate-100 lg:flex">
      <aside className="bg-slate-950 text-white lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col">
        <div className="flex items-center gap-3 px-5 py-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600">
            <LuGraduationCap className="h-5 w-5" />
          </span>
          <div>
            <p className="font-bold tracking-wide">AI School OS</p>
            <p className="text-xs text-slate-400">School workspace</p>
          </div>
        </div>
        <nav aria-label="Dashboard" className="flex gap-2 overflow-x-auto px-3 pb-4 lg:flex-1 lg:flex-col">
          <Link
            to="/dashboard"
            className="inline-flex shrink-0 items-center gap-3 rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white"
          >
            <LuChartColumn className="h-4 w-4" />
            Overview
          </Link>
          <Link
            to="/students"
            className="inline-flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-900 hover:text-white"
          >
            <LuUsers className="h-4 w-4" />
            Students
          </Link>
          <Link
            to="/exams"
            className="inline-flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-900 hover:text-white"
          >
            <LuClipboardList className="h-4 w-4" />
            Exams
          </Link>
          <Link
            to="/omr"
            className="inline-flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-900 hover:text-white"
          >
            <LuScanLine className="h-4 w-4" />
            OMR evaluation
          </Link>
          {upcomingModules.map(({ icon: Icon, title }) => (
            <div
              key={title}
              aria-disabled="true"
              className="inline-flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm text-slate-400"
            >
              <Icon className="h-4 w-4" />
              {title}
              <span className="ml-auto rounded bg-slate-800 px-1.5 py-0.5 text-[10px]">Soon</span>
            </div>
          ))}
        </nav>
      </aside>

      <div className="min-w-0 flex-1 lg:ml-64">
        <header className="border-b border-slate-200 bg-white">
          <div className="flex items-center justify-between px-4 py-3 sm:px-6">
            <p className="text-sm font-medium text-slate-500">School dashboard</p>
            <Form method="post" action="/logout">
              <Button type="submit" variant="outline" isLoading={isLoggingOut}>
                {!isLoggingOut && <LuLogOut className="h-4 w-4" />}
                {isLoggingOut ? 'Logging out...' : 'Log out'}
              </Button>
            </Form>
          </div>
        </header>

        <main id="overview" className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:py-10">
          <div>
            <p className="text-sm font-semibold text-blue-700">Overview</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Welcome back!</h1>
            <p className="mt-1 text-slate-600">You are logged in to your AI School OS dashboard.</p>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="font-semibold text-slate-900">Your account</h2>
              <dl className="mt-4 space-y-3 text-sm">
                <InfoRow icon={<LuMail />} label="Email" value={email ?? 'Unknown'} />
                <InfoRow icon={<LuUser />} label="User ID" value={userId ?? 'Unknown'} />
                <InfoRow
                  icon={<LuClock />}
                  label="Session expires"
                  value={expiresAt ? expiresAt.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Unknown'}
                />
              </dl>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="flex items-center gap-2 font-semibold text-slate-900">
                <LuServer className="h-4 w-4 text-slate-500" /> Backend status
              </h2>
              <div className="mt-4 text-sm">
                {apiStatus.isPending && <Skeleton count={2} />}

                {apiStatus.isError && (
                  <div className="space-y-3">
                    <ErrorAlert message={getErrorMessage(apiStatus.error)} />
                    <Button variant="outline" onClick={() => apiStatus.refetch()} isLoading={apiStatus.isFetching}>
                      Retry
                    </Button>
                  </div>
                )}

                {apiStatus.isSuccess && (
                  <p className="flex items-center gap-2 text-emerald-700">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    {apiStatus.data.message}
                  </p>
                )}
              </div>
            </section>
          </div>

          <Suspense
            fallback={
              <div className="grid gap-6 lg:grid-cols-2">
                <Skeleton height={340} borderRadius={16} />
                <Skeleton height={340} borderRadius={16} />
                <Skeleton height={340} borderRadius={16} containerClassName="lg:col-span-2" />
              </div>
            }
          >
            <DashboardAnalytics />
          </Suspense>

          <section className="rounded-2xl border border-teal-200 bg-teal-50 p-6">
            <div className="flex items-start gap-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-700">
                <LuBrainCircuit className="h-5 w-5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold text-slate-900">AI insights</h2>
                  <span className="rounded-full bg-teal-100 px-2.5 py-1 text-xs font-medium text-teal-800">
                    Coming soon
                  </span>
                </div>
                <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-700">
                  Learning gaps and teaching recommendations will appear here after exam results are available.
                </p>
              </div>
            </div>
          </section>

          <section>
            <h2 className="font-semibold text-slate-900">Modules</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Link
                to="/students"
                className="rounded-2xl border border-teal-200 bg-white p-5 transition hover:border-teal-400 hover:shadow-sm"
              >
                <LuUsers className="h-5 w-5 text-teal-600" />
                <p className="mt-3 font-medium text-slate-900">Students</p>
                <p className="mt-1 text-xs font-medium text-emerald-700">Directory connected</p>
              </Link>
              <Link
                to="/exams"
                className="rounded-2xl border border-amber-200 bg-white p-5 transition hover:border-amber-400 hover:shadow-sm"
              >
                <LuClipboardList className="h-5 w-5 text-amber-600" />
                <p className="mt-3 font-medium text-slate-900">Exams</p>
                <p className="mt-1 text-xs font-medium text-emerald-700">CRUD &amp; submit connected</p>
              </Link>
              <Link
                to="/omr"
                className="rounded-2xl border border-blue-200 bg-white p-5 transition hover:border-blue-400 hover:shadow-sm"
              >
                <LuScanLine className="h-5 w-5 text-blue-600" />
                <p className="mt-3 font-medium text-slate-900">OMR evaluation</p>
                <p className="mt-1 text-xs font-medium text-emerald-700">Master key workflow ready</p>
              </Link>
              {upcomingModules.map(({ icon: Icon, title }) => (
                <div key={title} className="rounded-2xl border border-dashed border-slate-300 bg-white p-5">
                  <Icon className="h-5 w-5 text-blue-600" />
                  <p className="mt-3 font-medium text-slate-900">{title}</p>
                  <p className="mt-1 text-xs text-slate-500">Coming soon</p>
                </div>
              ))}
            </div>
          </section>
        </main>
      </div>
    </div>
  )
}

function InfoRow({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-slate-400">{icon}</span>
      <dt className="w-32 text-slate-500">{label}</dt>
      <dd className="font-medium break-all text-slate-900">{value}</dd>
    </div>
  )
}
