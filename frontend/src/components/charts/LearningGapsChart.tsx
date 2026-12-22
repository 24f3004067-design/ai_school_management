import { memo } from 'react'
import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'
import type { TopicLearningGap } from '@/api/analytics'
import { ChartCard } from './ChartCard'

interface LearningGapsChartProps {
  data: TopicLearningGap[]
  isSample?: boolean
  isLoading?: boolean
}

const gapLegend = [
  { label: 'Critical - 25%+', color: '#dc2626' },
  { label: 'High - 20-24%', color: '#f59e0b' },
  { label: 'Moderate - 15-19%', color: '#0d9488' },
  { label: 'Lower - under 15%', color: '#2563eb' },
]

const gapColor = (gapShare: number) => {
  if (gapShare >= 25) return '#dc2626'
  if (gapShare >= 20) return '#f59e0b'
  if (gapShare >= 15) return '#0d9488'
  return '#2563eb'
}

export const LearningGapsChart = memo(function LearningGapsChart({
  data,
  isSample,
  isLoading,
}: LearningGapsChartProps) {
  return (
    <ChartCard
      title="Topic-wise Student Learning Gaps"
      subtitle="Share of flagged learning gaps across key topics"
      isSample={isSample}
      isLoading={isLoading}
    >
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="gapShare"
            nameKey="topic"
            cx="50%"
            cy="46%"
            innerRadius={52}
            outerRadius={88}
            paddingAngle={2}
            isAnimationActive={false}
          >
            {data.map((entry) => (
              <Cell key={entry.topic} fill={gapColor(entry.gapShare)} />
            ))}
          </Pie>
          <Tooltip
            formatter={(value, name) => [`${value ?? 0}%`, String(name ?? 'Topic')]}
            contentStyle={{ borderRadius: 10, borderColor: '#e2e8f0', fontSize: 12 }}
          />
          <Legend
            content={() => (
              <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 px-2 text-[10px] text-slate-600">
                {gapLegend.map(({ label, color }) => (
                  <span key={label} className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                    {label}
                  </span>
                ))}
              </div>
            )}
          />
        </PieChart>
      </ResponsiveContainer>
    </ChartCard>
  )
})
