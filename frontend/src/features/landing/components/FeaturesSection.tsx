import { CalendarCheck, ClipboardList, Clock, Sparkles, Users, Wallet } from 'lucide-react'

const features = [
  { icon: Users, title: 'Students & Teachers', text: 'Profiles, classes and parent contacts in one place.' },
  { icon: CalendarCheck, title: 'Attendance', text: 'Mark daily attendance in seconds and spot trends early.' },
  { icon: ClipboardList, title: 'Examinations', text: 'Schedule exams, record marks and publish report cards.' },
  { icon: Wallet, title: 'Fees', text: 'Track payments, dues and receipts without spreadsheets.' },
  { icon: Clock, title: 'Timetable', text: 'Build clash-free timetables for every class and teacher.' },
  { icon: Sparkles, title: 'AI Assistant', text: 'Ask questions about your school data in plain language.' },
]

const steps = [
  ['Create your account', 'Sign up as an admin, teacher or student.'],
  ['Set up your school', 'Add classes, teachers and students.'],
  ['Manage everything', 'Attendance, exams and fees from one dashboard.'],
]

export function FeaturesSection() {
  return (
    <>
      <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-20 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight text-slate-900">Everything your school needs</h2>
          <p className="mt-3 text-slate-600">Each module works on its own and together with the others.</p>
        </div>
        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-2xl border border-slate-200 bg-white p-6 transition hover:shadow-md">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 font-semibold text-slate-900">{title}</h3>
              <p className="mt-1 text-sm text-slate-600">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-20 bg-slate-50 py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-center text-3xl font-bold tracking-tight text-slate-900">Get started in 3 steps</h2>
          <ol className="mt-12 grid gap-6 md:grid-cols-3">
            {steps.map(([title, text], i) => (
              <li key={title} className="rounded-2xl bg-white p-6 shadow-sm">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">
                  {i + 1}
                </span>
                <h3 className="mt-4 font-semibold text-slate-900">{title}</h3>
                <p className="mt-1 text-sm text-slate-600">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
    </>
  )
}
