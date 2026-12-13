import { redirect } from 'react-router-dom'

const API_URL = 'http://localhost:8000'

function errorMessage(detail: unknown, fallback: string) {
  if (typeof detail === 'string' && detail) return detail
  return fallback
}

export async function registerAction({ request }: { request: Request }) {
  const formData = await request.formData()

  const userData = {
    username: formData.get('username'),
    email: formData.get('email'),
    password: formData.get('password'),
  }

  try {
    const response = await fetch(`${API_URL}/auth/register`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(userData),
    })

    const data = await response.json()

    if (!response.ok) {
      return {
        error: errorMessage(data.detail, 'Registration failed'),
      }
    }

    return redirect('/login')
  } catch {
    return {
      error: 'Cannot connect to server. Please try again.',
    }
  }
}

export async function loginAction({ request }: { request: Request }) {
  const formData = await request.formData()

  const userData = {
    email: formData.get('email'),
    password: formData.get('password'),
  }

  try {
    const response = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(userData),
    })

    const data = await response.json()

    if (!response.ok) {
      return {
        error: errorMessage(data.detail, 'Login failed'),
      }
    }

    localStorage.setItem('access_token', data.access_token)

    return redirect('/dashboard')
  } catch {
    return {
      error: 'Cannot connect to server. Please try again.',
    }
  }
}

export async function logoutAction() {
  const token = localStorage.getItem('access_token')

  if (!token) {
    return redirect('/login')
  }

  try {
    const response = await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    })

    if (!response.ok) {
      const data = await response.json().catch(() => null)

      if (response.status === 401) {
        localStorage.removeItem('access_token')
        return redirect('/login')
      }

      return {
        error: errorMessage(data?.detail, 'Logout failed'),
      }
    }

    localStorage.removeItem('access_token')
    return redirect('/login')
  } catch {
    return {
      error: 'Cannot connect to server. Please try again.',
    }
  }
}
