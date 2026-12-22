import type { ComponentProps } from 'react'
import { LuLoaderCircle } from 'react-icons/lu'

type ButtonProps = ComponentProps<'button'> & {
  variant?: 'primary' | 'outline'
  isLoading?: boolean
}

const variantClasses = {
  primary: 'bg-blue-600 text-white hover:bg-blue-500',
  outline: 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
}

// A button that shows a spinner and disables itself while `isLoading` is true.
export function Button({
  variant = 'primary',
  isLoading = false,
  disabled,
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      disabled={disabled || isLoading}
      className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {isLoading && <LuLoaderCircle className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  )
}
