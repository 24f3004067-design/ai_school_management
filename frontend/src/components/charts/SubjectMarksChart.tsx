import { memo } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { SubjectAverageMark } from '@/api/analytics'
import { ChartCard } from './ChartCard'

interface SubjectMarksChartProps {
  data: SubjectAverageMark[]
  isSample?: boolean
  isLoading?: boolean
}

const scoreLegend = [
  { label: 'Strong - 80%+', color: '#0d9488' },
  { label: 'On track - 60-79%', color: '#2563eb' },
  { label: 'Needs support - 40-59%', color: '#f59e0b' },
  { label: 'At risk - under 40%', color: '#dc2626' },
  { label: 'Target benchmark', color: '#64748b' },
]

const scoreColor = (score: number) => {
  if (score >= 80) return '#0d9488'
  if (score >= 60) return '#2563eb'
  if (score >= 40) return '#f59e0b'
  return '#dc2626'
}

export const SubjectMarksChart = memo(function SubjectMarksChart({
  data,
  isSample,
  isLoading,
}: SubjectMarksChartProps) {
  return (
    <ChartCard
      title="Subject-wise Average Student Marks"
      subtitle="Average score (%) compared against class target"
      isSample={isSample}
      isLoading={isLoading}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis
            dataKey="subject"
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
            cursor={{ fill: '#f1f5f9' }}
            formatter={(value) => [`${value ?? 0}%`]}
            contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }}
          />
          <Legend
            content={() => (
              <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 px-2 text-[10px] text-slate-600">
                {scoreLegend.map(({ label, color }) => (
                  <span key={label} className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                    {label}
                  </span>
                ))}
              </div>
            )}
          />
          <Bar
            dataKey="averageMarks"
            name="Average marks"
            fill="#2563eb"
            isAnimationActive={false}
            radius={[6, 6, 0, 0]}
            maxBarSize={36}
          >
            {data.map(({ subject, averageMarks }) => (
              <Cell key={subject} fill={scoreColor(averageMarks)} />
            ))}
          </Bar>
          <Bar
            dataKey="targetMarks"
            name="Target benchmark"
            fill="#64748b"
            isAnimationActive={false}
            radius={[6, 6, 0, 0]}
            maxBarSize={36}
          />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
})
