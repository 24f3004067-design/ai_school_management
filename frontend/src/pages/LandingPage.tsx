import { lazy, Suspense } from 'react'
import { Link } from 'react-router-dom'
import {
  LuArrowRight,
  LuBrainCircuit,
  LuChartColumn,
  LuCircleCheck,
  LuLightbulb,
  LuScanLine,
  LuSparkles,
  LuTarget,
  LuUpload,
} from 'react-icons/lu'
import Skeleton from 'react-loading-skeleton'
import { Logo } from '@/components/Logo'
import { useAuthStore } from '@/store/authStore'
import { isTokenExpired } from '@/utils/jwt'

// Recharts is large, so the chart is loaded in a separate file (code splitting).
const SampleScoresChart = lazy(() => import('@/components/SampleScoresChart'))

const primaryLink =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500'
const outlineLink =
  'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50'

const features = [
  {
    icon: LuScanLine,
    title: 'OMR evaluation',
    text: 'Scan answer sheets and get accurate scores in minutes instead of hours of manual checking.',
  },
  {
    icon: LuChartColumn,
    title: 'Exam analytics',
    text: 'See class, subject and topic-level performance with clear charts after every exam.',
  },
  {
    icon: LuTarget,
    title: 'Learning gap detection',
    text: 'AI spots the topics where students struggle, before small gaps become big problems.',
  },
  {
    icon: LuLightbulb,
    title: 'Teacher recommendations',
    text: 'Get practical suggestions on what to re-teach, which students need help and how.',
  },
]

const steps = [
  { icon: LuUpload, title: 'Upload OMR sheets', text: 'Teachers upload scanned answer sheets after an exam.' },
  { icon: LuBrainCircuit, title: 'AI evaluates & analyzes', text: 'Answers are graded and results are analyzed topic by topic.' },
  { icon: LuCircleCheck, title: 'Act on insights', text: 'Teachers get gaps and recommendations to improve learning.' },
]

export function LandingPage() {
  const token = useAuthStore((state) => state.token)
  const isLoggedIn = !isTokenExpired(token)

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Navbar */}
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Logo />
          <div className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
            <a href="#features" className="hover:text-slate-900">Features</a>
            <a href="#how-it-works" className="hover:text-slate-900">How it works</a>
          </div>
          <div className="flex items-center gap-2">
            {isLoggedIn ? (
              <Link to="/dashboard" className={primaryLink}>Dashboard</Link>
            ) : (
              <>
                <Link to="/login" className="rounded-lg px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100">
                  Log in
                </Link>
                <Link to="/register" className={primaryLink}>Register</Link>
              </>
            )}
          </div>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <section className="bg-linear-to-b from-blue-50 to-white">
          <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:py-24">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700">
                <LuSparkles className="h-3.5 w-3.5" /> AI-powered school management
              </span>
              <h1 className="mt-6 text-4xl font-extrabold tracking-tight sm:text-5xl">
                Turn exam results into <span className="text-blue-600">better teaching</span>
              </h1>
              <p className="mt-5 max-w-xl text-lg text-slate-600">
                AI School OS evaluates OMR answer sheets, analyzes exam performance, detects learning gaps and
                recommends next steps for teachers, all in one platform.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/register" className={primaryLink}>
                  Create free account <LuArrowRight className="h-4 w-4" />
                </Link>
                <Link to="/login" className={outlineLink}>Log in</Link>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-700">Class 10 · Mathematics</p>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">Sample report</span>
              </div>
              <div className="mt-4">
                <Suspense fallback={<Skeleton height={220} />}>
                  <SampleScoresChart />
                </Suspense>
              </div>
              <div className="mt-4 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                <LuTarget className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  <strong>Learning gap:</strong> Trigonometry is below the 60% target. Recommended: a revision
                  class on identities before the next unit test.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-3xl font-bold tracking-tight">From answer sheet to action plan</h2>
            <p className="mt-3 text-slate-600">Everything teachers need to understand results and improve learning.</p>
          </div>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {features.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl border border-slate-200 p-6 transition hover:shadow-md">
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                  <Icon className="h-5 w-5" />
                </span>
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="scroll-mt-20 bg-slate-50 py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <h2 className="text-center text-3xl font-bold tracking-tight">How it works</h2>
            <ol className="mt-12 grid gap-6 md:grid-cols-3">
              {steps.map(({ icon: Icon, title, text }, index) => (
                <li key={title} className="rounded-2xl bg-white p-6 shadow-sm">
                  <div className="flex items-center gap-3">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-600 text-sm font-bold text-white">
                      {index + 1}
                    </span>
                    <Icon className="h-5 w-5 text-blue-600" />
                  </div>
                  <h3 className="mt-4 font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Call to action */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="rounded-3xl bg-blue-600 px-6 py-14 text-center text-white">
            <h2 className="text-3xl font-bold">Ready to see where your students need help?</h2>
            <p className="mx-auto mt-3 max-w-xl text-blue-100">Create your account in under a minute.</p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link to="/register" className="rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-50">
                Get started
              </Link>
              <Link to="/login" className="rounded-lg px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500">
                I already have an account
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 py-6 text-sm text-slate-500 sm:flex-row sm:px-6">
          <Logo />
          <p>© {new Date().getFullYear()} AI School OS. All rights reserved.</p>
        </div>
      </footer>
    </div>
  )
}
