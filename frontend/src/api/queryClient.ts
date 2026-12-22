import { QueryClient } from '@tanstack/react-query'

// Shared TanStack Query cache. Exported so the logout action can clear it.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
})
