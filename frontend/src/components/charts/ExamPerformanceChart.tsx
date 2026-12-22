import { memo } from 'react'
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { ExamPerformancePoint } from '@/api/analytics'
import { ChartCard } from './ChartCard'

interface ExamPerformanceChartProps {
  data: ExamPerformancePoint[]
  isSample?: boolean
  isLoading?: boolean
}

export const ExamPerformanceChart = memo(function ExamPerformanceChart({
  data,
  isSample,
  isLoading,
}: ExamPerformanceChartProps) {
  return (
    <ChartCard
      title="Student Performance Across Examinations"
      subtitle="Average score and pass rate trend over recent exams"
      isSample={isSample}
      isLoading={isLoading}
      className="lg:col-span-2"
    >
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis
            dataKey="exam"
            tick={{ fontSize: 12, fill: '#475569' }}
            tickLine={false}
            axisLine={{ stroke: '#cbd5e1' }}
          />
          <YAxis
            domain={[0, 100]}
            tick={{ fontSize: 12, fill: '#475569' }}
            tickLine={false}
            axisLine={false}
            unit="%"
          />
          <Tooltip
            formatter={(value) => [`${value ?? 0}%`]}
            contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }}
          />
          <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
          <Line
            type="monotone"
            dataKey="averageScore"
            name="Average score"
            stroke="#2563eb"
            strokeWidth={2.5}
            isAnimationActive={false}
            dot={{ r: 4, fill: '#2563eb' }}
            activeDot={{ r: 6 }}
          />
          <Line
            type="monotone"
            dataKey="passRate"
            name="Pass rate"
            stroke="#0d9488"
            strokeWidth={2.5}
            isAnimationActive={false}
            dot={{ r: 4, fill: '#0d9488' }}
            activeDot={{ r: 6 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  )
})
