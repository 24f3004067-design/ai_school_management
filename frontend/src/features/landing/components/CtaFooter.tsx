import { Logo } from '@/shared/components/layout/Logo'
import { LinkButton } from '@/shared/components/ui/Button'

export function CtaFooter() {
  return (
    <>
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <div className="rounded-3xl bg-indigo-600 px-8 py-14 text-center text-white">
          <h2 className="text-3xl font-bold">Ready to modernise your school?</h2>
          <p className="mx-auto mt-3 max-w-xl text-indigo-100">
            Create your account in under a minute. No credit card needed.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <LinkButton to="/register" variant="outline" size="lg" className="border-white">
              Get started free
            </LinkButton>
            <LinkButton to="/login" variant="ghost" size="lg" className="text-white hover:bg-indigo-500">
              I already have an account
            </LinkButton>
          </div>
        </div>
      </section>

      <footer className="bg-slate-900">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 sm:flex-row sm:px-6">
          <Logo light />
          <p className="text-sm text-slate-400">© {new Date().getFullYear()} EduAI. All rights reserved.</p>
        </div>
      </footer>
    </>
  )
}
