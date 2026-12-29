import { lazy } from 'react'

export const LandingPage = lazy(() =>
  import('@/pages/LandingPage').then(({ LandingPage }) => ({ default: LandingPage })),
)
export const LoginPage = lazy(() =>
  import('@/pages/LoginPage').then(({ LoginPage }) => ({ default: LoginPage })),
)
export const RegisterPage = lazy(() =>
  import('@/pages/RegisterPage').then(({ RegisterPage }) => ({ default: RegisterPage })),
)
export const DashboardPage = lazy(() =>
  import('@/pages/DashboardPage').then(({ DashboardPage }) => ({ default: DashboardPage })),
)
export const OmrEvaluationPage = lazy(() =>
  import('@/pages/OmrEvaluationPage').then(({ OmrEvaluationPage }) => ({ default: OmrEvaluationPage })),
)
export const StudentsPage = lazy(() =>
  import('@/pages/StudentsPage').then(({ StudentsPage }) => ({ default: StudentsPage })),
)
export const ExamsPage = lazy(() =>
  import('@/pages/ExamsPage').then(({ ExamsPage }) => ({ default: ExamsPage })),
)
export const AnswerKeysPage = lazy(() =>
  import('@/pages/AnswerKeysPage').then(({ AnswerKeysPage }) => ({ default: AnswerKeysPage })),
)
