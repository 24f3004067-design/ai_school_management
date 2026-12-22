import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface AuthState {
  token: string | null
  email: string | null
  setSession: (token: string, email: string) => void
  clearSession: () => void
}

// Global auth state. `persist` saves it in localStorage (key: "auth")
// so the user stays logged in after a page refresh.
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      email: null,
      setSession: (token, email) =>
        set((state) =>
          state.token === token && state.email === email ? state : { token, email },
        ),
      clearSession: () =>
        set((state) =>
          state.token === null && state.email === null
            ? state
            : { token: null, email: null },
        ),
    }),
    { name: 'auth' },
  ),
)
