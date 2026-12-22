import { isRouteErrorResponse, Link, useRouteError } from 'react-router-dom'

// Shown by React Router for unknown URLs (404) and unexpected errors in loaders/actions/pages.
export function ErrorPage() {
  const error = useRouteError()
  const isNotFound = isRouteErrorResponse(error) && error.status === 404

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      <p className="text-sm font-semibold text-blue-600">{isNotFound ? '404' : 'Error'}</p>
      <h1 className="text-3xl font-bold text-slate-900">
        {isNotFound ? 'Page not found' : 'Something went wrong'}
      </h1>
      <p className="text-slate-600">
        {isNotFound ? "The page you're looking for doesn't exist." : 'Please try again in a moment.'}
      </p>
      <Link to="/" className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500">
        Go to home
      </Link>
    </div>
  )
}
