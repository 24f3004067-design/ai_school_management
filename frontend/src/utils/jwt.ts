// The backend's JWT payload is { sub: "<user id>", exp: <unix seconds>, jti: "<uuid>" }.
// We only READ the payload for UX (user id, expiry time).
// The signature is NOT verified here; the backend verifies it on every protected request.

interface TokenPayload {
  sub: string
  exp: number
}

export function decodeToken(token: string): TokenPayload | null {
  try {
    const payload = token.split('.')[1]
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    return JSON.parse(json) as TokenPayload
  } catch {
    return null
  }
}

// True if the token is missing, malformed or past its expiry time.
export function isTokenExpired(token: string | null): boolean {
  if (!token) return true
  const payload = decodeToken(token)
  if (!payload?.exp) return true
  return payload.exp * 1000 <= Date.now()
}
