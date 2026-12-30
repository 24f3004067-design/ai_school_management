import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Form, Link, useNavigate, useNavigation, useParams } from 'react-router-dom'
import Skeleton from 'react-loading-skeleton'
import { toast } from 'react-toastify'
import {
  LuArrowLeft,
  LuChartColumn,
  LuClipboardList,
  LuGraduationCap,
  LuKeyRound,
  LuLayers,
  LuLogOut,
  LuPencil,
  LuPlus,
  LuScanLine,
  LuSend,
  LuShieldAlert,
  LuTrash2,
  LuUsers,
  LuX,
} from 'react-icons/lu'
import { currentUserQueryKey, getCurrentUser } from '@/api/auth'
import { getErrorMessage } from '@/api/client'
import {
  answerKeysQueryKey,
  createAnswerKey,
  createAnswerKeysBulk,
  deleteAnswerKey,
  listAnswerKeys,
  submitAnswerKeys,
  updateAnswerKey,
  type AnswerKeyCreateRequest,
  type AnswerKeyRecord,
} from '@/api/answerKeys'
import { examsQueryKey, getExam, listExams, type ExamStatus } from '@/api/exams'
import { Button } from '@/components/Button'
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal'
import { ErrorAlert } from '@/components/ErrorAlert'
import { FormInput } from '@/components/FormInput'

const STATUS_STYLES: Record<ExamStatus, string> = {
  draft: 'bg-slate-200 text-slate-800',
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800',
}

const QUICK_OPTIONS = ['A', 'B', 'C', 'D']

function parseBulkLines(raw: string): { items: AnswerKeyCreateRequest[]; error: string | null } {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length === 0) {
    return { items: [], error: 'Enter at least one line (e.g. 1, A, 2, Algebra, Linear).' }
  }
  const items: AnswerKeyCreateRequest[] = []
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].split(',').map((p) => p.trim())
    if (parts.length < 3) {
      return {
        items: [],
        error: `Line ${i + 1}: expected at least "question_number, correct_answer, marks".`,
      }
    }
    const qNum = Number(parts[0])
    const ans = parts[1].toUpperCase()
    const marks = Number(parts[2])
    if (!Number.isInteger(qNum) || qNum < 1) {
      return { items: [], error: `Line ${i + 1}: invalid question number "${parts[0]}".` }
    }
    if (!ans || ans.length > 10) {
      return { items: [], error: `Line ${i + 1}: invalid correct answer "${parts[1]}".` }
    }
    if (!Number.isFinite(marks) || marks <= 0) {
      return { items: [], error: `Line ${i + 1}: marks must be greater than 0.` }
    }
    items.push({
      question_number: qNum,
      correct_answer: ans,
      marks,
      chapter: parts[3] || null,
      concept: parts[4] || null,
    })
  }
  return { items, error: null }
}

export function AnswerKeysPage() {
  const { examId: examIdParam } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const navigation = useNavigation()
  const isLoggingOut = navigation.state !== 'idle' && navigation.formAction === '/logout'

  const examId = Number(examIdParam)
  const validExamId = Number.isInteger(examId) && examId > 0

  // Add one state
  const [questionNumber, setQuestionNumber] = useState('')
  const [correctAnswer, setCorrectAnswer] = useState('A')
  const [marks, setMarks] = useState('1')
  const [chapter, setChapter] = useState('')
  const [concept, setConcept] = useState('')

  // Bulk add state
  const [showBulk, setShowBulk] = useState(false)
  const [bulkText, setBulkText] = useState('')
  const [bulkError, setBulkError] = useState<string | null>(null)

  // Edit state
  const [editing, setEditing] = useState<AnswerKeyRecord | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<AnswerKeyRecord | null>(null)
  const [editQNum, setEditQNum] = useState('')
  const [editAnswer, setEditAnswer] = useState('')
  const [editMarks, setEditMarks] = useState('')
  const [editChapter, setEditChapter] = useState('')
  const [editConcept, setEditConcept] = useState('')

  const meQuery = useQuery({
    queryKey: currentUserQueryKey,
    queryFn: getCurrentUser,
  })
  const role = meQuery.data?.role?.toLowerCase() ?? ''
  const canManage = role === 'admin' || role === 'teacher'

  const examsListQuery = useQuery({
    queryKey: examsQueryKey,
    queryFn: listExams,
    enabled: canManage,
  })

  const examQuery = useQuery({
    queryKey: [...examsQueryKey, examId],
    queryFn: () => getExam(examId),
    enabled: canManage && validExamId,
  })

  const keysQuery = useQuery({
    queryKey: answerKeysQueryKey(examId),
    queryFn: () => listAnswerKeys(examId),
    enabled: canManage && validExamId,
  })

  const questions = keysQuery.data ?? []
  const nextSuggestedQ = questions.length > 0 ? Math.max(...questions.map((q) => q.question_number)) + 1 : 1
  const totalMarks = questions.reduce((sum, q) => sum + Number(q.marks), 0)
  const exam = examQuery.data
  const isEditable = Boolean(exam)
  const canSubmitForApproval = Boolean(exam && (exam.status === 'draft' || exam.status === 'rejected'))

  const addOneMutation = useMutation({
    mutationFn: () =>
      createAnswerKey(examId, {
        question_number: Number(questionNumber || nextSuggestedQ),
        correct_answer: correctAnswer.trim().toUpperCase(),
        marks: Number(marks),
        chapter: chapter.trim() || null,
        concept: concept.trim() || null,
      }),
    onSuccess: (created) => {
      toast.success(`Added Q${created.question_number} (${created.correct_answer}).`)
      setQuestionNumber('')
      setChapter('')
      setConcept('')
      queryClient.invalidateQueries({ queryKey: answerKeysQueryKey(examId) })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const bulkMutation = useMutation({
    mutationFn: (items: AnswerKeyCreateRequest[]) => createAnswerKeysBulk(examId, items),
    onSuccess: (created) => {
      toast.success(`Added ${created.length} question(s) to the answer key.`)
      setBulkText('')
      setBulkError(null)
      setShowBulk(false)
      queryClient.invalidateQueries({ queryKey: answerKeysQueryKey(examId) })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const updateMutation = useMutation({
    mutationFn: () =>
      updateAnswerKey(editing!.id, {
        question_number: Number(editQNum),
        correct_answer: editAnswer.trim().toUpperCase(),
        marks: Number(editMarks),
        chapter: editChapter.trim() || null,
        concept: editConcept.trim() || null,
      }),
    onSuccess: (updated) => {
      toast.success(`Updated Q${updated.question_number}.`)
      setEditing(null)
      queryClient.invalidateQueries({ queryKey: answerKeysQueryKey(examId) })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteAnswerKey(id),
    onSuccess: (_, deletedId) => {
      toast.success('Question deleted.')
      if (editing?.id === deletedId) setEditing(null)
      setDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: answerKeysQueryKey(examId) })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const submitMutation = useMutation({
    mutationFn: () => submitAnswerKeys(examId),
    onSuccess: (res) => {
      toast.success(`Submitted ${res.question_count} question(s) (${res.total_marks} marks) for admin approval.`)
      queryClient.invalidateQueries({ queryKey: examsQueryKey })
      queryClient.invalidateQueries({ queryKey: [...examsQueryKey, examId] })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  function openEdit(item: AnswerKeyRecord) {
    setEditing(item)
    setEditQNum(String(item.question_number))
    setEditAnswer(item.correct_answer)
    setEditMarks(String(item.marks))
    setEditChapter(item.chapter ?? '')
    setEditConcept(item.concept ?? '')
  }

  function handleBulkSubmit(e: React.FormEvent) {
    e.preventDefault()
    const { items, error } = parseBulkLines(bulkText)
    if (error) {
      setBulkError(error)
      return
    }
    setBulkError(null)
    bulkMutation.mutate(items)
  }

  function handleDelete(item: AnswerKeyRecord) {
    setDeleteTarget(item)
  }

  function handleSubmitApproval() {
    if (
      window.confirm(
        `Submit "${exam?.title}" with ${questions.length} question(s) (${totalMarks} total marks) for admin approval? You will not be able to edit while pending.`,
      )
    ) {
      submitMutation.mutate()
    }
  }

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
            OMR evaluation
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

          {meQuery.isSuccess && !canManage && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
              <div className="flex items-start gap-3">
                <LuShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <h2 className="font-semibold">Teacher or administrator access required</h2>
                  <p className="mt-1">Only teachers and administrators can manage master answer keys.</p>
                </div>
              </div>
            </section>
          )}

          {canManage && validExamId && (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-blue-700">
                    <LuKeyRound className="h-4 w-4" /> Master Answer Key
                  </p>
                  <h1 className="mt-1 text-2xl font-bold text-slate-900">
                    {exam ? `${exam.title}` : `Exam #${examId}`}
                  </h1>
                  {exam && (
                    <p className="mt-1 text-sm text-slate-600">
                      {exam.subject} · {exam.class_name}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {examsListQuery.data && examsListQuery.data.length > 1 && (
                    <select
                      aria-label="Switch exam"
                      value={examId}
                      onChange={(e) => {
                        setEditing(null)
                        navigate(`/exams/${e.target.value}/answer-keys`)
                      }}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {examsListQuery.data.map((e) => (
                        <option key={e.id} value={e.id}>
                          #{e.id} {e.title} ({e.status})
                        </option>
                      ))}
                    </select>
                  )}
                  {canSubmitForApproval && (
                    <Button
                      disabled={questions.length === 0}
                      isLoading={submitMutation.isPending}
                      onClick={handleSubmitApproval}
                    >
                      <LuSend className="h-4 w-4" />
                      Submit for approval
                    </Button>
                  )}
                </div>
              </div>

              {examQuery.isError && <ErrorAlert message={getErrorMessage(examQuery.error)} />}

              {exam && (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <StatCard label="Questions" value={String(questions.length)} />
                  <StatCard label="Total marks" value={String(totalMarks)} />
                  <div className="rounded-2xl border border-slate-200 bg-white p-5">
                    <p className="text-xs font-medium text-slate-500">Exam status</p>
                    <p className="mt-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS_STYLES[exam.status]}`}
                      >
                        {exam.status}
                      </span>
                    </p>
                  </div>
                  <StatCard label="Editing" value="Always unlocked" />
                </div>
              )}

              {isEditable && (
                <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-semibold text-slate-900">Add answer key question</h2>
                    <Button variant="outline" onClick={() => setShowBulk((v) => !v)}>
                      <LuLayers className="h-4 w-4" />
                      {showBulk ? 'Hide bulk add' : 'Bulk add'}
                    </Button>
                  </div>

                  <form
                    className="grid gap-4 md:grid-cols-6"
                    onSubmit={(e) => {
                      e.preventDefault()
                      addOneMutation.mutate()
                    }}
                  >
                    <FormInput
                      label="Q#"
                      type="number"
                      min={1}
                      max={500}
                      placeholder={String(nextSuggestedQ)}
                      value={questionNumber}
                      onChange={(e) => setQuestionNumber(e.target.value)}
                    />
                    <div className="space-y-1.5 md:col-span-2">
                      <label htmlFor="ak-answer" className="block text-sm font-medium text-slate-700">
                        Correct answer
                      </label>
                      <div className="flex gap-1.5">
                        {QUICK_OPTIONS.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => setCorrectAnswer(opt)}
                            className={`h-10 w-10 shrink-0 rounded-lg text-xs font-bold transition ${
                              correctAnswer.toUpperCase() === opt
                                ? 'bg-blue-600 text-white'
                                : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                        <input
                          id="ak-answer"
                          required
                          maxLength={10}
                          value={correctAnswer}
                          onChange={(e) => setCorrectAnswer(e.target.value.toUpperCase())}
                          placeholder="A or A,C"
                          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm font-semibold uppercase text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                    </div>
                    <FormInput
                      label="Marks"
                      type="number"
                      step="0.25"
                      min="0.25"
                      max="1000"
                      value={marks}
                      onChange={(e) => setMarks(e.target.value)}
                      required
                    />
                    <FormInput
                      label="Chapter"
                      placeholder="Algebra"
                      maxLength={150}
                      value={chapter}
                      onChange={(e) => setChapter(e.target.value)}
                    />
                    <FormInput
                      label="Concept"
                      placeholder="Linear equations"
                      maxLength={150}
                      value={concept}
                      onChange={(e) => setConcept(e.target.value)}
                    />
                    <div className="md:col-span-6">
                      <Button type="submit" isLoading={addOneMutation.isPending}>
                        <LuPlus className="h-4 w-4" />
                        Add question
                      </Button>
                    </div>
                  </form>

                  {showBulk && (
                    <form onSubmit={handleBulkSubmit} className="space-y-3 border-t border-slate-200 pt-5">
                      <div>
                        <label htmlFor="bulk-ak" className="block text-sm font-medium text-slate-700">
                          Bulk paste questions (one per line: <code className="text-xs">q_num, answer, marks, chapter, concept</code>)
                        </label>
                        <textarea
                          id="bulk-ak"
                          rows={5}
                          value={bulkText}
                          onChange={(e) => setBulkText(e.target.value)}
                          placeholder={'1, A, 2, Algebra, Linear equations\n2, C, 2, Algebra, Quadratics\n3, B, 1, Geometry, Triangles'}
                          className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      {bulkError && <ErrorAlert message={bulkError} />}
                      <div className="flex gap-2">
                        <Button type="submit" isLoading={bulkMutation.isPending}>
                          Add bulk questions
                        </Button>
                        <Button type="button" variant="outline" onClick={() => setShowBulk(false)}>
                          Cancel
                        </Button>
                      </div>
                    </form>
                  )}
                </section>
              )}

              {isEditable && editing && (
                <section className="rounded-2xl border border-blue-200 bg-blue-50/60 p-6">
                  <div className="flex items-center justify-between">
                    <h2 className="font-semibold text-slate-900">Edit question Q{editing.question_number}</h2>
                    <button
                      type="button"
                      onClick={() => setEditing(null)}
                      className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-slate-800"
                      aria-label="Close edit form"
                    >
                      <LuX className="h-4 w-4" />
                    </button>
                  </div>
                  <form
                    className="mt-4 grid gap-4 md:grid-cols-5"
                    onSubmit={(e) => {
                      e.preventDefault()
                      updateMutation.mutate()
                    }}
                  >
                    <FormInput
                      label="Q#"
                      type="number"
                      min={1}
                      max={500}
                      value={editQNum}
                      onChange={(e) => setEditQNum(e.target.value)}
                      required
                    />
                    <FormInput
                      label="Correct answer"
                      maxLength={10}
                      value={editAnswer}
                      onChange={(e) => setEditAnswer(e.target.value.toUpperCase())}
                      required
                    />
                    <FormInput
                      label="Marks"
                      type="number"
                      step="0.25"
                      min="0.25"
                      max="1000"
                      value={editMarks}
                      onChange={(e) => setEditMarks(e.target.value)}
                      required
                    />
                    <FormInput
                      label="Chapter"
                      maxLength={150}
                      value={editChapter}
                      onChange={(e) => setEditChapter(e.target.value)}
                    />
                    <FormInput
                      label="Concept"
                      maxLength={150}
                      value={editConcept}
                      onChange={(e) => setEditConcept(e.target.value)}
                    />
                    <div className="flex gap-2 md:col-span-5">
                      <Button type="submit" isLoading={updateMutation.isPending}>
                        Update question
                      </Button>
                      <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                        Cancel
                      </Button>
                    </div>
                  </form>
                </section>
              )}

              <section className="rounded-2xl border border-slate-200 bg-white p-6">
                <h2 className="font-semibold text-slate-900">Saved questions ({questions.length})</h2>
                <div className="mt-4">
                  {keysQuery.isPending && <Skeleton count={5} height={38} />}
                  {keysQuery.isError && (
                    <div className="space-y-3">
                      <ErrorAlert message={getErrorMessage(keysQuery.error)} />
                      <Button variant="outline" onClick={() => keysQuery.refetch()} isLoading={keysQuery.isFetching}>
                        Retry
                      </Button>
                    </div>
                  )}
                  {keysQuery.isSuccess && questions.length === 0 && (
                    <p className="py-8 text-center text-sm text-slate-500">
                      No answer key questions added yet. Add one above or use Bulk add.
                    </p>
                  )}
                  {keysQuery.isSuccess && questions.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-slate-200 text-sm">
                        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="px-3 py-2.5">Q#</th>
                            <th className="px-3 py-2.5">Correct Answer</th>
                            <th className="px-3 py-2.5">Marks</th>
                            <th className="px-3 py-2.5">Chapter</th>
                            <th className="px-3 py-2.5">Concept</th>
                            {isEditable && <th className="px-3 py-2.5 text-right">Actions</th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {questions.map((item) => (
                            <tr key={item.id} className="hover:bg-slate-50/70">
                              <td className="px-3 py-3 font-mono font-semibold text-slate-700">
                                Q{item.question_number}
                              </td>
                              <td className="px-3 py-3">
                                <span className="rounded-md bg-emerald-50 px-2.5 py-1 font-mono text-xs font-bold text-emerald-700">
                                  {item.correct_answer}
                                </span>
                              </td>
                              <td className="px-3 py-3 font-medium text-slate-800">{item.marks}</td>
                              <td className="px-3 py-3 text-slate-600">{item.chapter ?? '—'}</td>
                              <td className="px-3 py-3 text-slate-600">{item.concept ?? '—'}</td>
                              {isEditable && (
                                <td className="px-3 py-3 text-right">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => openEdit(item)}
                                      className="rounded-lg p-1.5 text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                                      aria-label={`Edit Q${item.question_number}`}
                                    >
                                      <LuPencil className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={deleteMutation.isPending}
                                      onClick={() => handleDelete(item)}
                                      className="rounded-lg p-1.5 text-slate-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                                      aria-label={`Delete Q${item.question_number}`}
                                    >
                                      <LuTrash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            </>
          )}
        </main>
      </div>

      <ConfirmDeleteModal
        open={deleteTarget !== null}
        title="Delete answer key question?"
        message={
          deleteTarget
            ? `Delete question Q${deleteTarget.question_number} (answer: ${deleteTarget.correct_answer}) from this exam?`
            : ''
        }
        isLoading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id)
        }}
      />
    </div>
  )
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
    </div>
  )
}
