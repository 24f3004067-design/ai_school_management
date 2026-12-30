import { Suspense, type ReactNode } from 'react'
import { createBrowserRouter, redirect } from 'react-router-dom'
import { toast } from 'react-toastify'
import { logoutUser } from '@/api/auth'
import { queryClient } from '@/api/queryClient'
import { useAuthStore } from '@/store/authStore'
import { decodeToken, isTokenExpired } from '@/utils/jwt'
import { ErrorPage } from '@/pages/ErrorPage'
import { AnswerKeysPage, DashboardPage, ExamIntelligencePage, ExamsPage, LandingPage, LoginPage, OmrUploadPage, RegisterPage, StudentsPage } from '@/pages/lazyPages'

function withPageLoading(element: ReactNode) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-600" role="status">
          Loading page...
        </div>
      }
    >
      {element}
    </Suspense>
  )
}

// ---------- Loaders (run BEFORE a page renders) ----------

// Protected pages: only logged-in users. Also passes user info to the page.
function protectedLoader() {
  const { token, email, clearSession } = useAuthStore.getState()

  if (!token || isTokenExpired(token)) {
    if (token) toast.info('Your session has expired. Please log in again.')
    clearSession()
    throw redirect('/login')
  }

  const payload = decodeToken(token)
  return {
    email,
    userId: payload?.sub ?? null,
    expiresAt: payload ? new Date(payload.exp * 1000) : null,
  }
}

// Login/Register: logged-in users don't need these pages, so send them to the dashboard.
function guestOnlyLoader() {
  const { token } = useAuthStore.getState()
  if (token && !isTokenExpired(token)) {
    throw redirect('/dashboard')
  }
  return null
}

// ---------- Actions (handle form submissions that change data) ----------

// Triggered by <Form method="post" action="/logout"> on the dashboard.
async function logoutAction() {
  try {
    await logoutUser()
  } catch {
    // Even if the server call fails (e.g. token already expired), still log out locally.
  }
  useAuthStore.getState().clearSession()
  queryClient.clear() // remove any cached data from the previous user
  toast.success('You have been logged out.')
  return redirect('/login')
}

// ---------- Route table ----------

export const router = createBrowserRouter([
  {
    path: '/',
    errorElement: <ErrorPage />, // shown for unknown URLs and unexpected errors
    children: [
      { index: true, element: withPageLoading(<LandingPage />) },
      { path: 'login', element: withPageLoading(<LoginPage />), loader: guestOnlyLoader },
      { path: 'register', element: withPageLoading(<RegisterPage />), loader: guestOnlyLoader },
      { path: 'dashboard', element: withPageLoading(<DashboardPage />), loader: protectedLoader },
      { path: 'students', element: withPageLoading(<StudentsPage />), loader: protectedLoader },
      { path: 'exams', element: withPageLoading(<ExamsPage />), loader: protectedLoader },
      { path: 'exams/:examId/answer-keys', element: withPageLoading(<AnswerKeysPage />), loader: protectedLoader },
      { path: 'exams/:examId/intelligence', element: withPageLoading(<ExamIntelligencePage />), loader: protectedLoader },
      { path: 'omr', element: withPageLoading(<OmrUploadPage />), loader: protectedLoader },
      { path: 'logout', action: logoutAction },
    ],
  },
])

export type DashboardLoaderData = ReturnType<typeof protectedLoader>
