import type { ReactNode } from 'react'
import { SkeletonTheme } from 'react-loading-skeleton'
import 'react-loading-skeleton/dist/skeleton.css'
import { ToastContainer } from 'react-toastify'

// Global providers (theme, query client, toasts, ...) go here
export function Providers({ children }: { children: ReactNode }) {
  return (
    <SkeletonTheme>
      {children}
      <ToastContainer position="top-center" autoClose={3000} newestOnTop pauseOnFocusLoss={false} />
    </SkeletonTheme>
  )
}
