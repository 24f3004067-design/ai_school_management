import { ArrowRight, Sparkles } from 'lucide-react'
import { LinkButton } from '@/shared/components/ui/Button'

const stats = [
  { label: 'Students', value: '10k+' },
  { label: 'Teachers', value: '800+' },
  { label: 'Schools', value: '50+' },
]

const highlights = [
  { label: 'Attendance', value: '96%', color: 'bg-emerald-50 text-emerald-700' },
  { label: 'Fees collected', value: '₹4.2L', color: 'bg-indigo-50 text-indigo-700' },
  { label: 'Upcoming exams', value: '3', color: 'bg-amber-50 text-amber-700' },
  { label: 'New admissions', value: '12', color: 'bg-sky-50 text-sky-700' },
]

export function HeroSection() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-indigo-50 via-white to-white">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:py-28">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-indigo-100 px-3 py-1 text-xs font-semibold text-indigo-700">
            <Sparkles className="h-3.5 w-3.5" /> AI-powered school management
          </span>
          <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Run your entire school from <span className="text-indigo-600">one smart platform</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-slate-600">
            Manage students, teachers, attendance, exams, fees and timetables, with an AI
            assistant that helps you get more done.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <LinkButton to="/register" size="lg">
              Create free account <ArrowRight className="h-4 w-4" />
            </LinkButton>
            <LinkButton to="/login" variant="outline" size="lg">
              Log in
            </LinkButton>
          </div>
          <dl className="mt-10 flex gap-10">
            {stats.map((s) => (
              <div key={s.label}>
                <dt className="text-sm text-slate-500">{s.label}</dt>
                <dd className="text-2xl font-bold text-slate-900">{s.value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="relative hidden lg:block">
          <div className="absolute -inset-4 rounded-3xl bg-indigo-200/40 blur-2xl" />
          <div className="relative rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <p className="text-sm font-semibold text-slate-500">Today at a glance</p>
            <div className="mt-4 grid grid-cols-2 gap-4">
              {highlights.map(({ label, value, color }) => (
                <div key={label} className={`rounded-xl p-4 ${color}`}>
                  <p className="text-xs font-medium opacity-80">{label}</p>
                  <p className="mt-1 text-2xl font-bold">{value}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-xl bg-slate-900 p-4 text-sm text-slate-100">
              <p className="flex items-center gap-2 font-semibold">
                <Sparkles className="h-4 w-4 text-indigo-300" /> AI Assistant
              </p>
              <p className="mt-1 text-slate-300">
                &ldquo;5 students in Class 8B have attendance below 75% this month.&rdquo;
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
