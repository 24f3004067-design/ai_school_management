import { memo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  dashboardAnalyticsQueryKey,
  fetchDashboardAnalytics,
  SAMPLE_DASHBOARD_ANALYTICS,
} from '@/api/analytics'
import { getErrorMessage } from '@/api/client'
import { Button } from '@/components/Button'
import { ErrorAlert } from '@/components/ErrorAlert'
import { ExamPerformanceChart } from './ExamPerformanceChart'
import { LearningGapsChart } from './LearningGapsChart'
import { SubjectMarksChart } from './SubjectMarksChart'

const DashboardAnalytics = memo(function DashboardAnalytics() {
  const analyticsQuery = useQuery({
    queryKey: dashboardAnalyticsQueryKey,
    queryFn: ({ signal }) => fetchDashboardAnalytics(signal),
  })

  const analytics = analyticsQuery.data?.data ?? SAMPLE_DASHBOARD_ANALYTICS
  const isSample = analyticsQuery.data?.isSample ?? true

  if (analyticsQuery.isError) {
    return (
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6">
        <ErrorAlert message={getErrorMessage(analyticsQuery.error)} />
        <Button
          variant="outline"
          onClick={() => analyticsQuery.refetch()}
          isLoading={analyticsQuery.isFetching}
        >
          Retry loading analytics
        </Button>
      </section>
    )
  }

  return (
    <section aria-labelledby="analytics-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="analytics-heading" className="font-semibold text-slate-900">
            Academic analytics
          </h2>
          <p className="text-sm text-slate-600">
            {isSample
              ? 'Showing labelled sample data until backend analytics endpoints are available.'
              : 'Live school performance metrics.'}
          </p>
        </div>
        {isSample && (
          <span className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800">
            Sample analytics preview
          </span>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <SubjectMarksChart
          data={analytics.subjectMarks}
          isSample={isSample}
          isLoading={analyticsQuery.isPending}
        />
        <LearningGapsChart
          data={analytics.learningGaps}
          isSample={isSample}
          isLoading={analyticsQuery.isPending}
        />
        <ExamPerformanceChart
          data={analytics.examPerformance}
          isSample={isSample}
          isLoading={analyticsQuery.isPending}
        />
      </div>
    </section>
  )
})

export default DashboardAnalytics
