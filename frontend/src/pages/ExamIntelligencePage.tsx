import { useQuery } from '@tanstack/react-query'
import { Form, Link, useNavigate, useNavigation, useParams } from 'react-router-dom'
import Skeleton from 'react-loading-skeleton'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  LuArrowLeft,
  LuAward,
  LuBrainCircuit,
  LuChartColumn,
  LuClipboardList,
  LuGraduationCap,
  LuLightbulb,
  LuLogOut,
  LuScanLine,
  LuShieldAlert,
  LuTriangleAlert,
  LuUsers,
} from 'react-icons/lu'
import { currentUserQueryKey, getCurrentUser } from '@/api/auth'
import { getErrorMessage } from '@/api/client'
import { examIntelligenceQueryKey, getExamIntelligence } from '@/api/examIntelligence'
import { examsQueryKey, listExams } from '@/api/exams'
import { Button } from '@/components/Button'
import { ErrorAlert } from '@/components/ErrorAlert'

function gapBadgeStyle(level: string) {
  if (level === 'High') return 'bg-red-100 text-red-700'
  if (level === 'Medium') return 'bg-amber-100 text-amber-800'
  return 'bg-emerald-100 text-emerald-700'
}

function difficultyBadgeStyle(level: string) {
  if (level === 'Hard') return 'bg-red-100 text-red-700'
  if (level === 'Medium') return 'bg-amber-100 text-amber-800'
  if (level === 'Easy') return 'bg-emerald-100 text-emerald-700'
  return 'bg-slate-100 text-slate-500'
}

function barColorForAccuracy(pct: number) {
  if (pct < 50) return '#dc2626'
  if (pct < 75) return '#d97706'
  return '#0d9488'
}

export function ExamIntelligencePage() {
  const { examId: examIdParam } = useParams()
  const navigate = useNavigate()
  const navigation = useNavigation()
  const isLoggingOut = navigation.state !== 'idle' && navigation.formAction === '/logout'

  const examId = Number(examIdParam)
  const validExamId = Number.isInteger(examId) && examId > 0

  const meQuery = useQuery({
    queryKey: currentUserQueryKey,
    queryFn: getCurrentUser,
  })
  const role = meQuery.data?.role?.toLowerCase() ?? ''
  const canView = role === 'admin' || role === 'teacher'

  const examsListQuery = useQuery({
    queryKey: examsQueryKey,
    queryFn: listExams,
    enabled: canView,
  })

  const intelQuery = useQuery({
    queryKey: examIntelligenceQueryKey(examId),
    queryFn: () => getExamIntelligence(examId),
    enabled: canView && validExamId,
  })

  const data = intelQuery.data

  return (
    <div className="min-h-screen bg-slate-100 lg:flex">
      <aside className="bg-slate-950 text-white lg:fixed lg:inset-y-0 lg:flex lg:w-64 lg:flex-col">
        <div className="flex items-center gap-3 px-5 py-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600">
            <LuGraduationCap className="h-5 w-5" />
          </span>
          <div>
            <p className="font-bold tracking-wide">AI School OS</p>
            <p className="text-xs text-slate-400">School workspace</p>
          </div>
        </div>
        <nav aria-label="Dashboard" className="flex gap-2 overflow-x-auto px-3 pb-4 lg:flex-1 lg:flex-col">
          <Link
            to="/dashboard"
            className="inline-flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-900 hover:text-white"
          >
            <LuChartColumn className="h-4 w-4" />
            Overview
          </Link>
          <Link
            to="/students"
            className="inline-flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-900 hover:text-white"
          >
            <LuUsers className="h-4 w-4" />
            Students
          </Link>
          <Link
            to="/exams"
            className="inline-flex shrink-0 items-center gap-3 rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white"
          >
            <LuClipboardList className="h-4 w-4" />
            Exams
          </Link>
          <Link
            to="/omr"
            className="inline-flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-900 hover:text-white"
          >
            <LuScanLine className="h-4 w-4" />
            OMR upload
          </Link>
        </nav>
      </aside>

      <div className="min-w-0 flex-1 lg:ml-64">
        <header className="border-b border-slate-200 bg-white">
          <div className="flex items-center justify-between px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <Link
                to="/exams"
                className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                <LuArrowLeft className="h-4 w-4" /> Back to exams
              </Link>
              {role && (
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold capitalize text-blue-700">
                  {role}
                </span>
              )}
            </div>
            <Form method="post" action="/logout">
              <Button type="submit" variant="outline" isLoading={isLoggingOut}>
                {!isLoggingOut && <LuLogOut className="h-4 w-4" />}
                {isLoggingOut ? 'Logging out...' : 'Log out'}
              </Button>
            </Form>
          </div>
        </header>

        <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:py-10">
          {!validExamId && <ErrorAlert message="Invalid exam ID in URL." />}

          {meQuery.isPending && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <Skeleton count={4} />
            </div>
          )}

          {meQuery.isError && <ErrorAlert message={getErrorMessage(meQuery.error)} />}

          {meQuery.isSuccess && !canView && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
              <div className="flex items-start gap-3">
                <LuShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <h2 className="font-semibold">Teacher or administrator access required</h2>
                  <p className="mt-1">Only teachers and administrators can view exam intelligence analytics.</p>
                </div>
              </div>
            </section>
          )}

          {canView && validExamId && (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-teal-700">
                    <LuBrainCircuit className="h-4 w-4" /> Exam Intelligence
                  </p>
                  <h1 className="mt-1 text-2xl font-bold text-slate-900">
                    {data ? data.exam_title : `Exam #${examId}`}
                  </h1>
                  {data && (
                    <p className="mt-1 text-sm text-slate-600">
                      {data.subject} · {data.class_name} · {data.question_count} questions · Max {data.max_marks} marks
                    </p>
                  )}
                </div>

                {examsListQuery.data && examsListQuery.data.length > 1 && (
                  <select
                    aria-label="Switch exam"
                    value={examId}
                    onChange={(e) => navigate(`/exams/${e.target.value}/intelligence`)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {examsListQuery.data.map((e) => (
                      <option key={e.id} value={e.id}>
                        #{e.id} {e.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {intelQuery.isPending && (
                <div className="grid gap-4 sm:grid-cols-5">
                  <Skeleton height={90} borderRadius={16} count={5} inline />
                </div>
              )}

              {intelQuery.isError && (
                <div className="space-y-3">
                  <ErrorAlert message={getErrorMessage(intelQuery.error)} />
                  <Button variant="outline" onClick={() => intelQuery.refetch()} isLoading={intelQuery.isFetching}>
                    Retry
                  </Button>
                </div>
              )}

              {data && (
                <>
                  {/* KPI cards */}
                  <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                    <KpiCard label="Evaluated" value={String(data.total_students_evaluated)} sub="students" />
                    <KpiCard
                      label="Average score"
                      value={`${data.average_percentage}%`}
                      sub={`${data.average_marks} / ${data.max_marks}`}
                    />
                    <KpiCard
                      label="Pass rate (≥40%)"
                      value={`${data.pass_rate}%`}
                      sub={`${data.pass_count} pass · ${data.fail_count} fail`}
                    />
                    <KpiCard label="Highest" value={`${data.highest_marks}`} sub={`out of ${data.max_marks}`} />
                    <KpiCard label="Lowest" value={`${data.lowest_marks}`} sub={`out of ${data.max_marks}`} />
                  </div>

                  {/* Rule-based teacher recommendations */}
                  <section className="rounded-2xl border border-teal-200 bg-teal-50 p-6">
                    <h2 className="flex items-center gap-2 font-semibold text-teal-950">
                      <LuLightbulb className="h-5 w-5 text-teal-700" />
                      Actionable Teacher Recommendations
                    </h2>
                    <ul className="mt-3 space-y-2 text-sm text-teal-900">
                      {data.recommendations.map((rec, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-600" />
                          <span>{rec}</span>
                        </li>
                      ))}
                    </ul>
                  </section>

                  {/* Charts */}
                  <div className="grid gap-6 lg:grid-cols-2">
                    <section className="rounded-2xl border border-slate-200 bg-white p-6">
                      <h2 className="font-semibold text-slate-900">Score Distribution</h2>
                      <p className="mt-0.5 text-xs text-slate-500">Number of students by percentage band</p>
                      <div className="mt-4 h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={data.score_distribution}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis dataKey="range" tick={{ fontSize: 12 }} />
                            <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                            <Tooltip />
                            <Bar dataKey="count" name="Students" fill="#2563eb" radius={[8, 8, 0, 0]} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </section>

                    <section className="rounded-2xl border border-slate-200 bg-white p-6">
                      <h2 className="font-semibold text-slate-900">Chapter Accuracy (%)</h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Weakest chapters appear first (red &lt;50%, amber &lt;75%, teal ≥75%)
                      </p>
                      <div className="mt-4 h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={data.chapter_gaps}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis
                              dataKey="chapter"
                              tick={{ fontSize: 11 }}
                              interval={0}
                              angle={-18}
                              textAnchor="end"
                              height={58}
                            />
                            <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                            <Tooltip />
                            <Bar dataKey="accuracy_percentage" name="Accuracy %" radius={[8, 8, 0, 0]}>
                              {data.chapter_gaps.map((entry) => (
                                <Cell
                                  key={entry.chapter}
                                  fill={barColorForAccuracy(entry.accuracy_percentage)}
                                />
                              ))}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </section>
                  </div>

                  {/* Top performers & needs support */}
                  <div className="grid gap-6 lg:grid-cols-2">
                    <section className="rounded-2xl border border-slate-200 bg-white p-6">
                      <h2 className="flex items-center gap-2 font-semibold text-slate-900">
                        <LuAward className="h-5 w-5 text-emerald-600" />
                        Top Performers
                      </h2>
                      {data.top_performers.length === 0 ? (
                        <p className="mt-3 text-sm text-slate-500">No evaluated students yet.</p>
                      ) : (
                        <ul className="mt-3 divide-y divide-slate-100 text-sm">
                          {data.top_performers.map((stu, idx) => (
                            <li key={stu.student_id} className="flex items-center justify-between py-2.5">
                              <div>
                                <p className="font-medium text-slate-900">
                                  {idx + 1}. {stu.username}{' '}
                                  <span className="font-mono text-xs text-slate-500">({stu.roll_number})</span>
                                </p>
                              </div>
                              <span className="font-semibold text-emerald-700">
                                {stu.total_marks}/{stu.max_marks} ({stu.percentage}%)
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section className="rounded-2xl border border-slate-200 bg-white p-6">
                      <h2 className="flex items-center gap-2 font-semibold text-slate-900">
                        <LuTriangleAlert className="h-5 w-5 text-amber-600" />
                        Students Needing Support (&lt;50%)
                      </h2>
                      {data.needs_support.length === 0 ? (
                        <p className="mt-3 text-sm text-slate-500">
                          {data.total_students_evaluated === 0
                            ? 'No evaluated students yet.'
                            : 'Every evaluated student scored 50% or above.'}
                        </p>
                      ) : (
                        <ul className="mt-3 divide-y divide-slate-100 text-sm">
                          {data.needs_support.map((stu) => (
                            <li key={stu.student_id} className="flex items-center justify-between py-2.5">
                              <div>
                                <p className="font-medium text-slate-900">
                                  {stu.username}{' '}
                                  <span className="font-mono text-xs text-slate-500">({stu.roll_number})</span>
                                </p>
                              </div>
                              <span className="font-semibold text-red-700">
                                {stu.total_marks}/{stu.max_marks} ({stu.percentage}%)
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  </div>

                  {/* Concept learning gaps */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-6">
                    <h2 className="font-semibold text-slate-900">Concept-wise Learning Gaps</h2>
                    <div className="mt-4 overflow-x-auto">
                      <table className="min-w-full divide-y divide-slate-200 text-sm">
                        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="px-3 py-2.5">Concept</th>
                            <th className="px-3 py-2.5">Chapter</th>
                            <th className="px-3 py-2.5">Correct / Attempts</th>
                            <th className="px-3 py-2.5">Accuracy</th>
                            <th className="px-3 py-2.5">Gap Level</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {data.concept_gaps.map((row) => (
                            <tr key={`${row.chapter}-${row.concept}`}>
                              <td className="px-3 py-2.5 font-medium text-slate-900">{row.concept}</td>
                              <td className="px-3 py-2.5 text-slate-600">{row.chapter}</td>
                              <td className="px-3 py-2.5 text-slate-700">
                                {row.correct_count} / {row.total_attempts}
                              </td>
                              <td className="px-3 py-2.5 font-semibold text-slate-900">{row.accuracy_percentage}%</td>
                              <td className="px-3 py-2.5">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${gapBadgeStyle(row.gap_level)}`}
                                >
                                  {row.gap_level}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* Question difficulty analysis */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-6">
                    <h2 className="font-semibold text-slate-900">Question-wise Accuracy &amp; Difficulty</h2>
                    <div className="mt-4 overflow-x-auto">
                      <table className="min-w-full divide-y divide-slate-200 text-sm">
                        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="px-3 py-2.5">Q#</th>
                            <th className="px-3 py-2.5">Chapter / Concept</th>
                            <th className="px-3 py-2.5">Key</th>
                            <th className="px-3 py-2.5">Correct</th>
                            <th className="px-3 py-2.5">Wrong</th>
                            <th className="px-3 py-2.5">Blank</th>
                            <th className="px-3 py-2.5">Accuracy</th>
                            <th className="px-3 py-2.5">Difficulty</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {data.question_analytics.map((q) => (
                            <tr key={q.question_number}>
                              <td className="px-3 py-2.5 font-mono font-semibold text-slate-800">
                                Q{q.question_number}
                              </td>
                              <td className="px-3 py-2.5 text-slate-600">
                                {q.chapter} · {q.concept}
                              </td>
                              <td className="px-3 py-2.5 font-mono font-semibold text-emerald-700">
                                {q.correct_answer}
                              </td>
                              <td className="px-3 py-2.5 font-medium text-emerald-700">{q.correct_count}</td>
                              <td className="px-3 py-2.5 font-medium text-red-700">{q.incorrect_count}</td>
                              <td className="px-3 py-2.5 text-slate-500">{q.unanswered_count}</td>
                              <td className="px-3 py-2.5 font-semibold text-slate-900">{q.accuracy_percentage}%</td>
                              <td className="px-3 py-2.5">
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${difficultyBadgeStyle(q.difficulty)}`}
                                >
                                  {q.difficulty}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  )
}

function KpiCard({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
      <p className="mt-0.5 text-xs text-slate-500">{sub}</p>
    </div>
  )
}
