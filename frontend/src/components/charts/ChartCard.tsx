import type { ReactNode } from 'react'
import Skeleton from 'react-loading-skeleton'

interface ChartCardProps {
  title: string
  subtitle: string
  isSample?: boolean
  isLoading?: boolean
  className?: string
  children: ReactNode
}

export function ChartCard({
  title,
  subtitle,
  isSample = false,
  isLoading = false,
  className = '',
  children,
}: ChartCardProps) {
  return (
    <section className={`rounded-2xl border border-slate-200 bg-white p-6 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-slate-900">{title}</h3>
          <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
        </div>
        {isSample && (
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
            Sample data
          </span>
        )}
      </div>

      <div className="mt-5 h-72 w-full">
        {isLoading ? <Skeleton height={272} borderRadius={12} /> : children}
      </div>
    </section>
  )
}
