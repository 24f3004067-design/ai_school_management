import { memo } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

// Illustrative data for the landing page only (not from the API).
const sampleScores = [
  { topic: 'Algebra', average: 78 },
  { topic: 'Geometry', average: 66 },
  { topic: 'Trigonometry', average: 48 },
  { topic: 'Statistics', average: 84 },
  { topic: 'Calculus', average: 61 },
]

const scoreColor = (score: number) => {
  if (score >= 80) return '#0d9488'
  if (score >= 60) return '#2563eb'
  if (score >= 40) return '#f59e0b'
  return '#dc2626'
}

const scoreLegend = [
  { label: 'Strong - 80%+', color: '#0d9488' },
  { label: 'On track - 60-79%', color: '#2563eb' },
  { label: 'Needs support - 40-59%', color: '#f59e0b' },
  { label: 'At risk - under 40%', color: '#dc2626' },
]

const SampleScoresChart = memo(function SampleScoresChart() {
  return (
    <>
      <ResponsiveContainer width="100%" height={220}>
        <BarChart data={sampleScores} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="topic" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: '#eff6ff' }} />
          <Bar dataKey="average" name="Class average (%)" isAnimationActive={false} radius={[6, 6, 0, 0]}>
            {sampleScores.map(({ topic, average }) => (
              <Cell key={topic} fill={scoreColor(average)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
      <div aria-label="Score status legend" className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-slate-600">
        {scoreLegend.map(({ label, color }) => (
          <span key={label} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
            {label}
          </span>
        ))}
      </div>
    </>
  )
})

export default SampleScoresChart
