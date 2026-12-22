import type { ComponentProps } from 'react'

type FormInputProps = ComponentProps<'input'> & {
  label: string
  error?: string
}

// Label + input + validation message.
// Works with React Hook Form: {...register('email')} passes name, onChange, onBlur and ref
// (in React 19, `ref` is a normal prop, so no forwardRef is needed).
export function FormInput({ label, error, id, ...props }: FormInputProps) {
  const inputId = id ?? props.name

  return (
    <div className="space-y-1.5">
      <label htmlFor={inputId} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={Boolean(error)}
        className={`block w-full rounded-lg border bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 ${
          error ? 'border-red-400' : 'border-slate-300'
        }`}
        {...props}
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
