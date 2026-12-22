import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router-dom'
import { ToastContainer } from 'react-toastify'
import 'react-loading-skeleton/dist/skeleton.css'
import { queryClient } from '@/api/queryClient'
import { router } from '@/router'

// App-wide providers: server-state cache (TanStack Query), routing and toasts.
export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <ToastContainer position="top-center" autoClose={3000} newestOnTop />
    </QueryClientProvider>
  )
}
