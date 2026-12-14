import { Logo } from '@/shared/components/layout/Logo'
import { LinkButton } from '@/shared/components/ui/Button'
import { useAuthStore } from '@/store/authStore'

export function LandingNavbar() {
  const isAuthenticated = useAuthStore((s) => Boolean(s.token))

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-white/80 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <Logo />
        <div className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
          <a href="#features" className="hover:text-slate-900">Features</a>
          <a href="#how-it-works" className="hover:text-slate-900">How it works</a>
        </div>
        <div className="flex items-center gap-2">
          {isAuthenticated ? (
            <LinkButton to="/dashboard">Dashboard</LinkButton>
          ) : (
            <>
              <LinkButton to="/login" variant="ghost">Log in</LinkButton>
              <LinkButton to="/register">Get started</LinkButton>
            </>
          )}
        </div>
      </nav>
    </header>
  )
}
