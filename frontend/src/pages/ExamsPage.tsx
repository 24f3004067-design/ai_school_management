import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Form, Link, useNavigation } from 'react-router-dom'
import Skeleton from 'react-loading-skeleton'
import { toast } from 'react-toastify'
import {
  LuBan,
  LuBrainCircuit,
  LuChartColumn,
  LuCheck,
  LuClipboardList,
  LuEye,
  LuGraduationCap,
  LuKeyRound,
  LuLogOut,
  LuPencil,
  LuPlus,
  LuScanLine,
  LuSearch,
  LuSend,
  LuShieldAlert,
  LuTrash2,
  LuUsers,
  LuX,
} from 'react-icons/lu'
import { currentUserQueryKey, getCurrentUser } from '@/api/auth'
import { getErrorMessage } from '@/api/client'
import {
  approveExam,
  createExam,
  deleteExam,
  examsQueryKey,
  getExam,
  listExams,
  rejectExam,
  submitExam,
  updateExam,
  type ExamRecord,
  type ExamStatus,
} from '@/api/exams'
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

function formatDate(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
}

export function ExamsPage() {
  const queryClient = useQueryClient()
  const navigation = useNavigation()
  const isLoggingOut = navigation.state !== 'idle' && navigation.formAction === '/logout'

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'ALL' | ExamStatus>('ALL')

  // Create form state
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newSubject, setNewSubject] = useState('')
  const [newClassName, setNewClassName] = useState('Grade 10 - A')

  // Edit form state
  const [editing, setEditing] = useState<ExamRecord | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ExamRecord | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editSubject, setEditSubject] = useState('')
  const [editClassName, setEditClassName] = useState('')

  // Single exam viewer state (GET /exams/{exam_id})
  const [selectedExamId, setSelectedExamId] = useState<number | null>(null)

  useEffect(() => {
    if (selectedExamId === null) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setSelectedExamId(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedExamId])

  const meQuery = useQuery({
    queryKey: currentUserQueryKey,
    queryFn: getCurrentUser,
  })
  const role = meQuery.data?.role?.toLowerCase() ?? ''
  const isAdmin = role === 'admin'
  const canManageExams = role === 'admin' || role === 'teacher'

  const examsQuery = useQuery({
    queryKey: examsQueryKey,
    queryFn: listExams,
    enabled: canManageExams,
  })

  const detailQuery = useQuery({
    queryKey: [...examsQueryKey, selectedExamId],
    queryFn: () => getExam(selectedExamId!),
    enabled: canManageExams && selectedExamId !== null,
  })

  const createMutation = useMutation({
    mutationFn: () =>
      createExam({
        title: newTitle.trim(),
        subject: newSubject.trim(),
        class_name: newClassName.trim(),
      }),
    onSuccess: (created) => {
      toast.success(`Exam "${created.title}" created as draft.`)
      setNewTitle('')
      setNewSubject('')
      setShowCreateForm(false)
      queryClient.invalidateQueries({ queryKey: examsQueryKey })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const updateMutation = useMutation({
    mutationFn: () =>
      updateExam(editing!.id, {
        title: editTitle.trim(),
        subject: editSubject.trim(),
        class_name: editClassName.trim(),
      }),
    onSuccess: (updated) => {
      toast.success(`Exam "${updated.title}" updated.`)
      setEditing(null)
      queryClient.invalidateQueries({ queryKey: examsQueryKey })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const submitMutation = useMutation({
    mutationFn: (examId: number) => submitExam(examId),
    onSuccess: (updated) => {
      toast.success(`Exam "${updated.title}" submitted for approval.`)
      queryClient.invalidateQueries({ queryKey: examsQueryKey })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const approveMutation = useMutation({
    mutationFn: (examId: number) => approveExam(examId),
    onSuccess: (updated) => {
      toast.success(`Exam "${updated.title}" approved.`)
      queryClient.invalidateQueries({ queryKey: examsQueryKey })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const rejectMutation = useMutation({
    mutationFn: (examId: number) => rejectExam(examId),
    onSuccess: (updated) => {
      toast.info(`Exam "${updated.title}" rejected — teacher can edit and resubmit.`)
      queryClient.invalidateQueries({ queryKey: examsQueryKey })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const isReviewBusy = approveMutation.isPending || rejectMutation.isPending

  const deleteMutation = useMutation({
    mutationFn: (examId: number) => deleteExam(examId),
    onSuccess: (_, deletedId) => {
      toast.success('Exam deleted.')
      if (selectedExamId === deletedId) setSelectedExamId(null)
      if (editing?.id === deletedId) setEditing(null)
      setDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: examsQueryKey })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  function openEdit(exam: ExamRecord) {
    setShowCreateForm(false)
    setEditing(exam)
    setEditTitle(exam.title)
    setEditSubject(exam.subject)
    setEditClassName(exam.class_name)
  }

  function handleSubmitForApproval(exam: ExamRecord) {
    if (window.confirm(`Submit "${exam.title}" for admin approval? You will not be able to edit it while pending.`)) {
      submitMutation.mutate(exam.id)
    }
  }

  function handleDelete(exam: ExamRecord) {
    setDeleteTarget(exam)
  }

  const allExams = examsQuery.data ?? []
  const draftCount = allExams.filter((e) => e.status === 'draft').length
  const pendingExams = allExams.filter((e) => e.status === 'pending')
  const pendingCount = pendingExams.length
  const decidedCount = allExams.filter((e) => e.status === 'approved' || e.status === 'rejected').length

  const queryText = search.trim().toLowerCase()
  const filteredExams = allExams.filter((exam) => {
    if (statusFilter !== 'ALL' && exam.status !== statusFilter) return false
    if (!queryText) return true
    return (
      exam.title.toLowerCase().includes(queryText) ||
      exam.subject.toLowerCase().includes(queryText) ||
      exam.class_name.toLowerCase().includes(queryText) ||
      String(exam.id).includes(queryText)
    )
  })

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
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium text-slate-500">Exam Management</p>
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
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-blue-700">Exams</p>
              <h1 className="mt-1 text-2xl font-bold text-slate-900">Exams &amp; Approval Workflow</h1>
              <p className="mt-1 text-sm text-slate-600">
                Create, edit, submit for approval, and manage exams via{' '}
                <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">/exams</code>.
              </p>
            </div>
            {canManageExams && (
              <Button
                onClick={() => {
                  setEditing(null)
                  setShowCreateForm((prev) => !prev)
                }}
              >
                {showCreateForm ? <LuX className="h-4 w-4" /> : <LuPlus className="h-4 w-4" />}
                {showCreateForm ? 'Close form' : 'Create exam'}
              </Button>
            )}
          </div>

          {meQuery.isPending && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <Skeleton count={4} />
            </div>
          )}

          {meQuery.isError && <ErrorAlert message={getErrorMessage(meQuery.error)} />}

          {meQuery.isSuccess && !canManageExams && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
              <div className="flex items-start gap-3">
                <LuShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <h2 className="font-semibold">Teacher or administrator access required</h2>
                  <p className="mt-1">
                    Your account role is <span className="font-semibold">{role || 'student'}</span>. Only teachers and
                    administrators can create and manage exams.
                  </p>
                </div>
              </div>
            </section>
          )}

          {canManageExams && showCreateForm && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="font-semibold text-slate-900">Create new exam</h2>
              <form
                className="mt-4 grid gap-4 md:grid-cols-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  createMutation.mutate()
                }}
              >
                <FormInput
                  label="Exam title"
                  placeholder="Midterm Math Exam"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  maxLength={150}
                  required
                />
                <FormInput
                  label="Subject"
                  placeholder="Mathematics"
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  maxLength={100}
                  required
                />
                <FormInput
                  label="Class name"
                  placeholder="Grade 10 - A"
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  maxLength={30}
                  required
                />
                <div className="flex items-end gap-2 md:col-span-3">
                  <Button type="submit" isLoading={createMutation.isPending}>
                    Save as draft
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setShowCreateForm(false)}>
                    Cancel
                  </Button>
                </div>
              </form>
            </section>
          )}

          {canManageExams && editing && (
            <section className="rounded-2xl border border-blue-200 bg-blue-50/60 p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-slate-900">
                  Edit exam #{editing.id} — {editing.title}
                </h2>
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
                className="mt-4 grid gap-4 md:grid-cols-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  updateMutation.mutate()
                }}
              >
                <FormInput
                  label="Exam title"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  maxLength={150}
                  required
                />
                <FormInput
                  label="Subject"
                  value={editSubject}
                  onChange={(e) => setEditSubject(e.target.value)}
                  maxLength={100}
                  required
                />
                <FormInput
                  label="Class name"
                  value={editClassName}
                  onChange={(e) => setEditClassName(e.target.value)}
                  maxLength={30}
                  required
                />
                <div className="flex items-end gap-2 md:col-span-3">
                  <Button type="submit" isLoading={updateMutation.isPending}>
                    Update exam
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                </div>
              </form>
            </section>
          )}

          {canManageExams && (
            <>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <StatCard label="Total exams" value={allExams.length} tone="slate" />
                <StatCard label="Draft" value={draftCount} tone="blue" />
                <StatCard label="Pending approval" value={pendingCount} tone="amber" />
                <StatCard label="Approved / Rejected" value={decidedCount} tone="emerald" />
              </div>

              {isAdmin && pendingExams.length > 0 && (
                <section className="rounded-2xl border border-amber-300 bg-amber-50 p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-semibold text-amber-950">
                      Pending Approvals ({pendingExams.length})
                    </h2>
                    <span className="text-xs font-medium text-amber-800">
                      One-click admin review
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {pendingExams.map((exam) => (
                      <div
                        key={exam.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">
                            #{exam.id} {exam.title}
                          </p>
                          <p className="text-xs text-slate-600">
                            {exam.subject} · {exam.class_name} · Created by user #{exam.created_by}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            disabled={isReviewBusy}
                            onClick={() => approveMutation.mutate(exam.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
                          >
                            <LuCheck className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={isReviewBusy}
                            onClick={() => rejectMutation.mutate(exam.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
                          >
                            <LuBan className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative min-w-[220px] flex-1 max-w-sm">
                    <LuSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search by ID, title, subject, or class..."
                      className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <select
                    aria-label="Filter by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'ALL' | ExamStatus)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="ALL">All statuses</option>
                    <option value="draft">Draft</option>
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>

                <div className="mt-5">
                  {examsQuery.isPending && <Skeleton count={5} height={42} />}

                  {examsQuery.isError && (
                    <div className="space-y-3">
                      <ErrorAlert message={getErrorMessage(examsQuery.error)} />
                      <Button variant="outline" onClick={() => examsQuery.refetch()} isLoading={examsQuery.isFetching}>
                        Retry
                      </Button>
                    </div>
                  )}

                  {examsQuery.isSuccess && filteredExams.length === 0 && (
                    <p className="py-8 text-center text-sm text-slate-500">
                      {allExams.length === 0 ? 'No exams created yet.' : 'No exams match your filter.'}
                    </p>
                  )}

                  {examsQuery.isSuccess && filteredExams.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-slate-200 text-sm">
                        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="px-3 py-2.5">ID</th>
                            <th className="px-3 py-2.5">Title</th>
                            <th className="px-3 py-2.5">Subject</th>
                            <th className="px-3 py-2.5">Class</th>
                            <th className="px-3 py-2.5">Status</th>
                            <th className="px-3 py-2.5">Updated</th>
                            <th className="px-3 py-2.5 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {filteredExams.map((exam) => {
                            const canEditOrSubmit = exam.status === 'draft' || exam.status === 'rejected'
                            const canDelete = isAdmin || canEditOrSubmit
                            return (
                              <tr key={exam.id} className="hover:bg-slate-50/70">
                                <td className="px-3 py-3 font-mono text-slate-500">#{exam.id}</td>
                                <td className="px-3 py-3 font-medium text-slate-900">{exam.title}</td>
                                <td className="px-3 py-3 text-slate-700">{exam.subject}</td>
                                <td className="px-3 py-3 text-slate-700">{exam.class_name}</td>
                                <td className="px-3 py-3">
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS_STYLES[exam.status]}`}
                                  >
                                    {exam.status}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-xs text-slate-500">{formatDate(exam.updated_at)}</td>
                                <td className="px-3 py-3 text-right">
                                  <div className="inline-flex items-center gap-1">
                                    {isAdmin && exam.status === 'pending' && (
                                      <>
                                        <button
                                          type="button"
                                          disabled={isReviewBusy}
                                          onClick={() => approveMutation.mutate(exam.id)}
                                          className="rounded-lg bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-100 disabled:opacity-40"
                                          aria-label={`Approve ${exam.title}`}
                                          title="Approve exam"
                                        >
                                          <LuCheck className="h-4 w-4" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isReviewBusy}
                                          onClick={() => rejectMutation.mutate(exam.id)}
                                          className="rounded-lg bg-red-50 p-1.5 text-red-700 hover:bg-red-100 disabled:opacity-40"
                                          aria-label={`Reject ${exam.title}`}
                                          title="Reject exam"
                                        >
                                          <LuBan className="h-4 w-4" />
                                        </button>
                                      </>
                                    )}
                                    <Link
                                      to={`/exams/${exam.id}/intelligence`}
                                      className="rounded-lg p-1.5 text-slate-600 hover:bg-purple-50 hover:text-purple-700"
                                      aria-label={`Exam intelligence for ${exam.title}`}
                                      title="Exam intelligence"
                                    >
                                      <LuBrainCircuit className="h-4 w-4" />
                                    </Link>
                                    <Link
                                      to={`/exams/${exam.id}/answer-keys`}
                                      className="rounded-lg p-1.5 text-slate-600 hover:bg-teal-50 hover:text-teal-700"
                                      aria-label={`Answer keys for ${exam.title}`}
                                      title="Manage answer keys"
                                    >
                                      <LuKeyRound className="h-4 w-4" />
                                    </Link>
                                    <button
                                      type="button"
                                      onClick={() => setSelectedExamId(exam.id)}
                                      className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                      aria-label={`View ${exam.title}`}
                                      title="View details"
                                    >
                                      <LuEye className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEdit(exam)}
                                      disabled={!canEditOrSubmit}
                                      className="rounded-lg p-1.5 text-slate-600 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                                      aria-label={`Edit ${exam.title}`}
                                      title={canEditOrSubmit ? 'Edit exam' : 'Locked while pending/approved'}
                                    >
                                      <LuPencil className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSubmitForApproval(exam)}
                                      disabled={!canEditOrSubmit || submitMutation.isPending}
                                      className="rounded-lg p-1.5 text-slate-600 hover:bg-amber-50 hover:text-amber-700 disabled:cursor-not-allowed disabled:opacity-40"
                                      aria-label={`Submit ${exam.title}`}
                                      title={canEditOrSubmit ? 'Submit for approval' : 'Already submitted'}
                                    >
                                      <LuSend className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDelete(exam)}
                                      disabled={!canDelete || deleteMutation.isPending}
                                      className="rounded-lg p-1.5 text-slate-600 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40"
                                      aria-label={`Delete ${exam.title}`}
                                      title={canDelete ? 'Delete exam' : 'Teachers cannot delete pending/approved exams'}
                                    >
                                      <LuTrash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>

              {selectedExamId !== null && (
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
                  onClick={() => setSelectedExamId(null)}
                >
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="exam-detail-modal-title"
                    className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                      <h2 id="exam-detail-modal-title" className="font-semibold text-slate-900">
                        Exam details (#{selectedExamId})
                      </h2>
                      <button
                        type="button"
                        onClick={() => setSelectedExamId(null)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                        aria-label="Close exam details"
                      >
                        <LuX className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="p-6">
                      {detailQuery.isPending && <Skeleton count={4} />}
                      {detailQuery.isError && <ErrorAlert message={getErrorMessage(detailQuery.error)} />}
                      {detailQuery.isSuccess && (
                        <dl className="grid gap-4 text-sm sm:grid-cols-2">
                          <DetailItem label="Title" value={detailQuery.data.title} />
                          <DetailItem label="Subject" value={detailQuery.data.subject} />
                          <DetailItem label="Class" value={detailQuery.data.class_name} />
                          <div>
                            <dt className="text-xs font-medium text-slate-500">Status</dt>
                            <dd className="mt-1">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STATUS_STYLES[detailQuery.data.status]}`}
                              >
                                {detailQuery.data.status}
                              </span>
                            </dd>
                          </div>
                          <DetailItem label="Created by (user ID)" value={`#${detailQuery.data.created_by}`} />
                          <DetailItem
                            label="Approved by (user ID)"
                            value={detailQuery.data.approved_by ? `#${detailQuery.data.approved_by}` : 'Not approved yet'}
                          />
                          <DetailItem label="Created at" value={formatDate(detailQuery.data.created_at)} />
                          <DetailItem label="Last updated" value={formatDate(detailQuery.data.updated_at)} />
                        </dl>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
                      {detailQuery.isSuccess && (
                        <>
                          <Link
                            to={`/exams/${detailQuery.data.id}/answer-keys`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3.5 py-2 text-sm font-semibold text-teal-700 transition hover:bg-teal-100"
                          >
                            <LuKeyRound className="h-4 w-4" />
                            Answer keys
                          </Link>
                          <Link
                            to={`/exams/${detailQuery.data.id}/intelligence`}
                            className="mr-auto inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-100"
                          >
                            <LuBrainCircuit className="h-4 w-4" />
                            Intelligence
                          </Link>
                        </>
                      )}
                      {detailQuery.isSuccess && isAdmin && detailQuery.data.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            disabled={isReviewBusy}
                            onClick={() => approveMutation.mutate(detailQuery.data.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
                          >
                            <LuCheck className="h-4 w-4" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={isReviewBusy}
                            onClick={() => rejectMutation.mutate(detailQuery.data.id)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
                          >
                            <LuBan className="h-4 w-4" />
                            Reject
                          </button>
                        </>
                      )}
                      <Button variant="outline" onClick={() => setSelectedExamId(null)}>
                        Close
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      <ConfirmDeleteModal
        open={deleteTarget !== null}
        title="Delete exam?"
        message={
          deleteTarget
            ? `Delete exam "${deleteTarget.title}" (${deleteTarget.subject})? This action cannot be undone.`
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

function StatCard({
  label,
  value,
  tone,
}: {
  label: string
  value: number
  tone: 'slate' | 'blue' | 'amber' | 'emerald'
}) {
  const styles = {
    slate: 'bg-white border-slate-200 text-slate-900',
    blue: 'bg-blue-50 border-blue-200 text-blue-900',
    amber: 'bg-amber-50 border-amber-200 text-amber-900',
    emerald: 'bg-emerald-50 border-emerald-200 text-emerald-900',
  }
  return (
    <div className={`rounded-2xl border p-5 ${styles[tone]}`}>
      <p className="text-xs font-medium opacity-80">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </div>
  )
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-1 font-medium text-slate-900">{value}</dd>
    </div>
  )
}
