import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Form, Link, useNavigation } from 'react-router-dom'
import Skeleton from 'react-loading-skeleton'
import { toast } from 'react-toastify'
import {
  LuAward,
  LuBrainCircuit,
  LuChartColumn,
  LuCheckCheck,
  LuClipboardList,
  LuCpu,
  LuEye,
  LuGraduationCap,
  LuImage,
  LuLoaderCircle,
  LuLogOut,
  LuPlay,
  LuScanLine,
  LuShieldAlert,
  LuTrash2,
  LuUpload,
  LuUserCheck,
  LuUsers,
  LuX,
} from 'react-icons/lu'
import { currentUserQueryKey, getCurrentUser } from '@/api/auth'
import { getErrorMessage } from '@/api/client'
import { examsQueryKey, listExams, type ExamStatus } from '@/api/exams'
import {
  bulkUploadOmrSheets,
  deleteOmrSubmission,
  evaluateOmrSubmission,
  examResultsQueryKey,
  getOmrSubmission,
  getSubmissionEvaluation,
  identifyStudentFromOmr,
  listExamResults,
  listExamSubmissions,
  omrSubmissionsQueryKey,
  processOmrSubmission,
  type OMREvaluationResponse,
  type OMRIdentifyStudentResponse,
  type OMRProcessResponse,
} from '@/api/omrUpload'
import { Button } from '@/components/Button'
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal'
import { ErrorAlert } from '@/components/ErrorAlert'

const ALLOWED_EXTENSIONS = /\.(jpe?g|png)$/i
const MAX_FILE_BYTES = 10 * 1024 * 1024

const EXAM_STATUS_STYLES: Record<ExamStatus, string> = {
  draft: 'bg-slate-200 text-slate-800',
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800',
}

function submissionBadgeStyle(status: string) {
  switch (status) {
    case 'evaluated':
      return 'bg-emerald-600 text-white'
    case 'identified':
    case 'processed':
      return 'bg-emerald-100 text-emerald-800'
    case 'processing':
    case 'needs_review':
      return 'bg-amber-100 text-amber-800'
    case 'failed':
      return 'bg-red-100 text-red-800'
    default:
      return 'bg-blue-100 text-blue-800'
  }
}

interface SelectedFile {
  id: string
  file: File
  previewUrl: string
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatDate(value: string | null) {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
}

export function OmrUploadPage() {
  const queryClient = useQueryClient()
  const navigation = useNavigation()
  const isLoggingOut = navigation.state !== 'idle' && navigation.formAction === '/logout'
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [selectedExamId, setSelectedExamId] = useState<number | null>(null)
  const [selectedFiles, setSelectedFiles] = useState<SelectedFile[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [clientError, setClientError] = useState<string | null>(null)
  const [processingId, setProcessingId] = useState<number | null>(null)
  const [identifyingId, setIdentifyingId] = useState<number | null>(null)
  const [evaluatingId, setEvaluatingId] = useState<number | null>(null)
  const [processResults, setProcessResults] = useState<Record<number, OMRProcessResponse>>({})
  const [identifyResults, setIdentifyResults] = useState<Record<number, OMRIdentifyStudentResponse>>({})
  const [evalResults, setEvalResults] = useState<Record<number, OMREvaluationResponse>>({})
  const [detailId, setDetailId] = useState<number | null>(null)
  const [evalModalId, setEvalModalId] = useState<number | null>(null)
  const [deleteTargetId, setDeleteTargetId] = useState<number | null>(null)
  const [bulkProgress, setBulkProgress] = useState<{ label: string; current: number; total: number } | null>(null)

  // Clean up object URLs on unmount
  const filesRef = useRef<SelectedFile[]>([])
  useEffect(() => {
    filesRef.current = selectedFiles
  }, [selectedFiles])
  useEffect(() => {
    return () => {
      for (const item of filesRef.current) {
        URL.revokeObjectURL(item.previewUrl)
      }
    }
  }, [])

  // Close details/evaluation modals on Escape
  useEffect(() => {
    if (detailId === null && evalModalId === null) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setDetailId(null)
        setEvalModalId(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [detailId, evalModalId])

  const meQuery = useQuery({
    queryKey: currentUserQueryKey,
    queryFn: getCurrentUser,
  })
  const role = meQuery.data?.role?.toLowerCase() ?? ''
  const isAdmin = role === 'admin'
  const canAccess = role === 'admin' || role === 'teacher'

  const examsQuery = useQuery({
    queryKey: examsQueryKey,
    queryFn: listExams,
    enabled: canAccess,
  })

  const exams = useMemo(() => examsQuery.data ?? [], [examsQuery.data])
  const approvedExams = useMemo(() => exams.filter((e) => e.status === 'approved'), [exams])

  const effectiveExamId = selectedExamId ?? approvedExams[0]?.id ?? exams[0]?.id ?? null
  const selectedExam = exams.find((e) => e.id === effectiveExamId) ?? null
  const isApproved = selectedExam?.status === 'approved'

  const submissionsQuery = useQuery({
    queryKey: effectiveExamId ? omrSubmissionsQueryKey(effectiveExamId) : ['omr-submissions', 'none'],
    queryFn: () => listExamSubmissions(effectiveExamId!),
    enabled: canAccess && Boolean(effectiveExamId),
  })

  const detailQuery = useQuery({
    queryKey: ['omr-submission-detail', detailId],
    queryFn: () => getOmrSubmission(detailId!),
    enabled: canAccess && detailId !== null,
  })

  const evalDetailQuery = useQuery({
    queryKey: ['omr-submission-eval', evalModalId],
    queryFn: () => getSubmissionEvaluation(evalModalId!),
    enabled: canAccess && evalModalId !== null,
  })

  const examResultsQuery = useQuery({
    queryKey: effectiveExamId ? examResultsQueryKey(effectiveExamId) : ['exam-results', 'none'],
    queryFn: () => listExamResults(effectiveExamId!),
    enabled: canAccess && Boolean(effectiveExamId),
  })

  const uploadMutation = useMutation({
    mutationFn: () =>
      bulkUploadOmrSheets(
        effectiveExamId!,
        selectedFiles.map((item) => item.file),
      ),
    onSuccess: (resp) => {
      toast.success(`Uploaded ${resp.uploaded_count} OMR sheet(s) successfully.`)
      for (const item of selectedFiles) {
        URL.revokeObjectURL(item.previewUrl)
      }
      setSelectedFiles([])
      setClientError(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
      if (effectiveExamId) {
        queryClient.invalidateQueries({ queryKey: omrSubmissionsQueryKey(effectiveExamId) })
      }
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const processMutation = useMutation({
    mutationFn: (submissionId: number) => processOmrSubmission(submissionId),
    onMutate: (submissionId) => setProcessingId(submissionId),
    onSuccess: (result) => {
      setProcessResults((prev) => ({ ...prev, [result.submission_id]: result }))
      toast.success(
        `Submission #${result.submission_id} processed (${result.alignment_method}, ${result.image_width}×${result.image_height}).`,
      )
      if (effectiveExamId) {
        queryClient.invalidateQueries({ queryKey: omrSubmissionsQueryKey(effectiveExamId) })
      }
      queryClient.invalidateQueries({ queryKey: ['omr-submission-detail', result.submission_id] })
    },
    onError: (err, submissionId) => {
      toast.error(getErrorMessage(err))
      if (effectiveExamId) {
        queryClient.invalidateQueries({ queryKey: omrSubmissionsQueryKey(effectiveExamId) })
      }
      queryClient.invalidateQueries({ queryKey: ['omr-submission-detail', submissionId] })
    },
    onSettled: () => setProcessingId(null),
  })

  const identifyMutation = useMutation({
    mutationFn: (submissionId: number) => identifyStudentFromOmr(submissionId),
    onMutate: (submissionId) => setIdentifyingId(submissionId),
    onSuccess: (result) => {
      setIdentifyResults((prev) => ({ ...prev, [result.submission_id]: result }))
      if (result.student_identified && result.student) {
        toast.success(
          `Identified ${result.student.username} (Roll ${result.student.roll_number}).`,
        )
      } else {
        toast.warning(result.message)
      }
      if (effectiveExamId) {
        queryClient.invalidateQueries({ queryKey: omrSubmissionsQueryKey(effectiveExamId) })
      }
      queryClient.invalidateQueries({ queryKey: ['omr-submission-detail', result.submission_id] })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
    onSettled: () => setIdentifyingId(null),
  })

  const evaluateMutation = useMutation({
    mutationFn: (submissionId: number) => evaluateOmrSubmission(submissionId),
    onMutate: (submissionId) => setEvaluatingId(submissionId),
    onSuccess: (result) => {
      setEvalResults((prev) => ({ ...prev, [result.submission_id]: result }))
      toast.success(result.message)
      if (effectiveExamId) {
        queryClient.invalidateQueries({ queryKey: omrSubmissionsQueryKey(effectiveExamId) })
        queryClient.invalidateQueries({ queryKey: examResultsQueryKey(effectiveExamId) })
      }
      queryClient.invalidateQueries({ queryKey: ['omr-submission-eval', result.submission_id] })
      setEvalModalId(result.submission_id)
    },
    onError: (err) => toast.error(getErrorMessage(err)),
    onSettled: () => setEvaluatingId(null),
  })

  const deleteMutation = useMutation({
    mutationFn: (submissionId: number) => deleteOmrSubmission(submissionId),
    onSuccess: (_, deletedId) => {
      toast.success(`OMR submission #${deletedId} deleted.`)
      setProcessResults((prev) => {
        const next = { ...prev }
        delete next[deletedId]
        return next
      })
      setIdentifyResults((prev) => {
        const next = { ...prev }
        delete next[deletedId]
        return next
      })
      if (detailId === deletedId) setDetailId(null)
      setDeleteTargetId(null)
      if (effectiveExamId) {
        queryClient.invalidateQueries({ queryKey: omrSubmissionsQueryKey(effectiveExamId) })
      }
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  function handleDeleteSubmission(submissionId: number) {
    setDeleteTargetId(submissionId)
  }

  function addFiles(incoming: FileList | File[]) {
    const valid: SelectedFile[] = []
    const rejected: string[] = []

    for (const file of Array.from(incoming)) {
      if (!ALLOWED_EXTENSIONS.test(file.name)) {
        rejected.push(`"${file.name}" (only JPG, JPEG, PNG allowed)`)
        continue
      }
      if (file.size === 0) {
        rejected.push(`"${file.name}" (file is empty)`)
        continue
      }
      if (file.size > MAX_FILE_BYTES) {
        rejected.push(`"${file.name}" (exceeds 10 MB limit)`)
        continue
      }
      valid.push({
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
        file,
        previewUrl: URL.createObjectURL(file),
      })
    }

    if (rejected.length > 0) {
      setClientError(`Skipped invalid file(s): ${rejected.join(', ')}.`)
    } else {
      setClientError(null)
    }

    if (valid.length > 0) {
      setSelectedFiles((prev) => [...prev, ...valid])
    }
  }

  function removeFile(id: string) {
    setSelectedFiles((prev) => {
      const target = prev.find((item) => item.id === id)
      if (target) URL.revokeObjectURL(target.previewUrl)
      return prev.filter((item) => item.id !== id)
    })
  }

  function clearAllFiles() {
    for (const item of selectedFiles) URL.revokeObjectURL(item.previewUrl)
    setSelectedFiles([])
    setClientError(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const submissions = submissionsQuery.data ?? []
  const examResults = examResultsQuery.data ?? []
  const processedCount = submissions.filter(
    (s) => s.status === 'processed' || s.status === 'identified' || s.status === 'evaluated',
  ).length
  const identifiedCount = submissions.filter(
    (s) => s.status === 'identified' || s.status === 'evaluated',
  ).length
  const evaluatedCount = submissions.filter((s) => s.status === 'evaluated').length
  const failedCount = submissions.filter((s) => s.status === 'failed').length
  const readyForEval = submissions.filter(
    (s) =>
      s.status === 'processed' ||
      s.status === 'identified' ||
      s.status === 'evaluated' ||
      s.status === 'needs_review',
  )
  const isBusyAny =
    processingId !== null || identifyingId !== null || evaluatingId !== null || bulkProgress !== null
  const activeProcessResult = detailId !== null ? processResults[detailId] : undefined
  const activeIdentifyResult = detailId !== null ? identifyResults[detailId] : undefined

  async function refreshSubmissions() {
    if (effectiveExamId) {
      await queryClient.invalidateQueries({ queryKey: omrSubmissionsQueryKey(effectiveExamId) })
      await queryClient.invalidateQueries({ queryKey: examResultsQueryKey(effectiveExamId) })
    }
  }

  async function handleProcessAll() {
    if (submissions.length === 0 || isBusyAny) return
    let ok = 0
    let failed = 0
    for (let i = 0; i < submissions.length; i++) {
      const row = submissions[i]
      setBulkProgress({ label: 'Processing / re-processing', current: i + 1, total: submissions.length })
      try {
        const res = await processOmrSubmission(row.id)
        setProcessResults((prev) => ({ ...prev, [res.submission_id]: res }))
        ok++
      } catch {
        failed++
      }
    }
    setBulkProgress(null)
    await refreshSubmissions()
    if (failed === 0) {
      toast.success(`Processed ${ok} submission(s).`)
    } else {
      toast.warning(`Processed ${ok} submission(s); ${failed} failed.`)
    }
  }

  async function handleIdentifyAll() {
    if (readyForEval.length === 0 || isBusyAny) return
    let matched = 0
    let review = 0
    let failed = 0
    for (let i = 0; i < readyForEval.length; i++) {
      const row = readyForEval[i]
      setBulkProgress({ label: 'Identifying students', current: i + 1, total: readyForEval.length })
      try {
        const res = await identifyStudentFromOmr(row.id)
        setIdentifyResults((prev) => ({ ...prev, [res.submission_id]: res }))
        if (res.student_identified) matched++
        else review++
      } catch {
        failed++
      }
    }
    setBulkProgress(null)
    await refreshSubmissions()
    if (failed === 0 && review === 0) {
      toast.success(`Identified ${matched} student(s).`)
    } else {
      toast.warning(`Identified ${matched}, needs review ${review}, failed ${failed}.`)
    }
  }

  async function handleEvaluateAll() {
    if (readyForEval.length === 0 || isBusyAny) return
    let done = 0
    let failed = 0
    for (let i = 0; i < readyForEval.length; i++) {
      const row = readyForEval[i]
      setBulkProgress({ label: 'Extracting answers & evaluating', current: i + 1, total: readyForEval.length })
      try {
        const res = await evaluateOmrSubmission(row.id)
        setEvalResults((prev) => ({ ...prev, [res.submission_id]: res }))
        done++
      } catch {
        failed++
      }
    }
    setBulkProgress(null)
    await refreshSubmissions()
    if (failed === 0) {
      toast.success(`Evaluated ${done} submission(s) against master answer key.`)
    } else {
      toast.warning(`Evaluated ${done} submission(s); ${failed} failed (check master answer key exists).`)
    }
  }

  async function handleProcessAndIdentifyAll() {
    if (submissions.length === 0 || isBusyAny) return
    let evaluated = 0
    let review = 0
    let failed = 0
    for (let i = 0; i < submissions.length; i++) {
      const row = submissions[i]
      setBulkProgress({ label: 'Process → Identify → Evaluate', current: i + 1, total: submissions.length })
      try {
        const proc = await processOmrSubmission(row.id)
        setProcessResults((prev) => ({ ...prev, [proc.submission_id]: proc }))
        const idRes = await identifyStudentFromOmr(row.id)
        setIdentifyResults((prev) => ({ ...prev, [idRes.submission_id]: idRes }))
        const ev = await evaluateOmrSubmission(row.id)
        setEvalResults((prev) => ({ ...prev, [ev.submission_id]: ev }))
        if (ev.status === 'evaluated') evaluated++
        else review++
      } catch {
        failed++
      }
    }
    setBulkProgress(null)
    await refreshSubmissions()
    if (failed === 0 && review === 0) {
      toast.success(`Processed, identified & evaluated all ${evaluated} submission(s).`)
    } else {
      toast.warning(`Done: ${evaluated} evaluated, ${review} needs review, ${failed} failed.`)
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
            className="inline-flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-900 hover:text-white"
          >
            <LuClipboardList className="h-4 w-4" />
            Exams
          </Link>
          <Link
            to="/omr"
            className="inline-flex shrink-0 items-center gap-3 rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white"
          >
            <LuScanLine className="h-4 w-4" />
            OMR upload
          </Link>
        </nav>
      </aside>

      <div className="min-w-0 flex-1 lg:ml-64">
        <header className="border-b border-slate-200 bg-white">
          <div className="flex items-center justify-between px-4 py-3 sm:px-6">
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium text-slate-500">OMR Upload &amp; Preprocessing</p>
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
          <div>
            <p className="text-sm font-semibold text-blue-700">OMR Sheets</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Upload &amp; Preprocess OMR Images</h1>
            <p className="mt-1 text-sm text-slate-600">
              Bulk-upload JPG, JPEG, or PNG OMR sheets for an approved exam, view submissions, and run OpenCV
              preprocessing.
            </p>
          </div>

          {meQuery.isPending && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <Skeleton count={4} />
            </div>
          )}

          {meQuery.isError && <ErrorAlert message={getErrorMessage(meQuery.error)} />}

          {meQuery.isSuccess && !canAccess && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
              <div className="flex items-start gap-3">
                <LuShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <h2 className="font-semibold">Teacher or administrator access required</h2>
                  <p className="mt-1">
                    Your account role is <span className="font-semibold">{role || 'student'}</span>. Only teachers and
                    administrators can upload and preprocess OMR sheets.
                  </p>
                </div>
              </div>
            </section>
          )}

          {canAccess && (
            <>
              {/* Step 1: Select exam */}
              <section className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold text-slate-900">1. Select exam</h2>
                  <span className="text-xs text-slate-500">
                    {approvedExams.length} approved of {exams.length} exam(s)
                  </span>
                </div>

                {examsQuery.isPending && (
                  <div className="mt-4">
                    <Skeleton count={3} height={56} />
                  </div>
                )}

                {examsQuery.isError && (
                  <div className="mt-4 space-y-3">
                    <ErrorAlert message={getErrorMessage(examsQuery.error)} />
                    <Button variant="outline" onClick={() => examsQuery.refetch()} isLoading={examsQuery.isFetching}>
                      Retry
                    </Button>
                  </div>
                )}

                {examsQuery.isSuccess && exams.length === 0 && (
                  <p className="mt-3 text-sm text-slate-500">
                    No exams found yet.{' '}
                    <Link to="/exams" className="font-semibold text-blue-600 hover:underline">
                      Create an exam
                    </Link>{' '}
                    and get it approved first.
                  </p>
                )}

                {examsQuery.isSuccess && exams.length > 0 && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {exams.map((exam) => {
                      const selected = exam.id === effectiveExamId
                      return (
                        <button
                          key={exam.id}
                          type="button"
                          onClick={() => setSelectedExamId(exam.id)}
                          className={`rounded-xl border p-4 text-left transition ${
                            selected
                              ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600'
                              : 'border-slate-200 bg-white hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-slate-900">
                              #{exam.id} {exam.title}
                            </p>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${EXAM_STATUS_STYLES[exam.status]}`}
                            >
                              {exam.status}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600">
                            {exam.subject} · {exam.class_name}
                          </p>
                        </button>
                      )
                    })}
                  </div>
                )}
              </section>

              {/* Step 2: Upload files */}
              {selectedExam && (
                <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                  <h2 className="font-semibold text-slate-900">
                    2. Bulk upload OMR images for {selectedExam.title}
                  </h2>

                  {!isApproved ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                      This exam is currently{' '}
                      <span className="font-semibold capitalize">{selectedExam.status}</span>. An administrator must
                      approve it before OMR sheets can be uploaded.{' '}
                      <Link to="/exams" className="font-semibold underline">
                        Go to Exams
                      </Link>
                    </div>
                  ) : (
                    <>
                      <div
                        onDragOver={(e) => {
                          e.preventDefault()
                          setIsDragging(true)
                        }}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={(e) => {
                          e.preventDefault()
                          setIsDragging(false)
                          if (e.dataTransfer.files.length > 0) addFiles(e.dataTransfer.files)
                        }}
                        className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition ${
                          isDragging
                            ? 'border-blue-500 bg-blue-50'
                            : 'border-slate-300 bg-slate-50 hover:border-slate-400'
                        }`}
                      >
                        <LuUpload className="h-8 w-8 text-blue-600" />
                        <p className="mt-3 text-sm font-semibold text-slate-900">
                          Drag &amp; drop OMR images here, or browse files
                        </p>
                        <p className="mt-1 text-xs text-slate-500">JPG, JPEG, or PNG only · Max 10 MB per image</p>
                        <input
                          ref={fileInputRef}
                          type="file"
                          multiple
                          accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                          onChange={(e) => {
                            if (e.target.files && e.target.files.length > 0) addFiles(e.target.files)
                          }}
                          className="mt-4 block text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-600 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-blue-500"
                        />
                      </div>

                      {clientError && <ErrorAlert message={clientError} />}

                      {selectedFiles.length > 0 && (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-medium text-slate-700">
                              {selectedFiles.length} image(s) ready to upload
                            </p>
                            <button
                              type="button"
                              onClick={clearAllFiles}
                              className="text-xs font-semibold text-slate-500 hover:text-red-600"
                            >
                              Clear all
                            </button>
                          </div>

                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            {selectedFiles.map((item) => (
                              <div
                                key={item.id}
                                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                              >
                                <img
                                  src={item.previewUrl}
                                  alt={item.file.name}
                                  className="h-32 w-full bg-slate-100 object-cover"
                                />
                                <div className="flex items-center justify-between gap-2 p-2.5 text-xs">
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-slate-900">{item.file.name}</p>
                                    <p className="text-slate-500">{formatFileSize(item.file.size)}</p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => removeFile(item.id)}
                                    className="rounded-lg p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                    aria-label={`Remove ${item.file.name}`}
                                  >
                                    <LuTrash2 className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>

                          <Button isLoading={uploadMutation.isPending} onClick={() => uploadMutation.mutate()}>
                            <LuUpload className="h-4 w-4" />
                            Upload {selectedFiles.length} OMR sheet{selectedFiles.length === 1 ? '' : 's'}
                          </Button>
                        </div>
                      )}
                    </>
                  )}
                </section>
              )}

              {/* Step 3: Persisted submissions & preprocessing */}
              {selectedExam && (
                <section className="rounded-2xl border border-slate-200 bg-white p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-semibold text-slate-900">
                        3. Uploaded submissions ({submissions.length})
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {processedCount} processed · {identifiedCount} identified · {evaluatedCount} evaluated · {failedCount} failed
                      </p>
                    </div>
                    {submissions.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isBusyAny}
                          onClick={handleProcessAll}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 transition hover:bg-teal-100 disabled:opacity-50"
                        >
                          <LuCpu className="h-3.5 w-3.5" />
                          Process All
                        </button>
                        <button
                          type="button"
                          disabled={isBusyAny || readyForEval.length === 0}
                          onClick={handleIdentifyAll}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 transition hover:bg-blue-100 disabled:opacity-50"
                        >
                          <LuUserCheck className="h-3.5 w-3.5" />
                          Identify All
                        </button>
                        <button
                          type="button"
                          disabled={isBusyAny || readyForEval.length === 0}
                          onClick={handleEvaluateAll}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
                        >
                          <LuCheckCheck className="h-3.5 w-3.5" />
                          Evaluate All
                        </button>
                        <button
                          type="button"
                          disabled={isBusyAny}
                          onClick={handleProcessAndIdentifyAll}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
                        >
                          {bulkProgress ? (
                            <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <LuPlay className="h-3.5 w-3.5" />
                          )}
                          Run All
                        </button>
                      </div>
                    )}
                  </div>

                  {bulkProgress && (
                    <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-900">
                      <div className="flex items-center justify-between font-medium">
                        <span className="inline-flex items-center gap-2">
                          <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
                          {bulkProgress.label}...
                        </span>
                        <span>
                          {bulkProgress.current} / {bulkProgress.total}
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-blue-200">
                        <div
                          className="h-full rounded-full bg-blue-600 transition-all"
                          style={{ width: `${Math.round((bulkProgress.current / bulkProgress.total) * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  <div className="mt-4">
                    {submissionsQuery.isPending && <Skeleton count={4} height={40} />}

                    {submissionsQuery.isError && (
                      <div className="space-y-3">
                        <ErrorAlert message={getErrorMessage(submissionsQuery.error)} />
                        <Button
                          variant="outline"
                          onClick={() => submissionsQuery.refetch()}
                          isLoading={submissionsQuery.isFetching}
                        >
                          Retry
                        </Button>
                      </div>
                    )}

                    {submissionsQuery.isSuccess && submissions.length === 0 && (
                      <p className="py-8 text-center text-sm text-slate-500">
                        No OMR submissions uploaded for this exam yet.
                      </p>
                    )}

                    {submissionsQuery.isSuccess && submissions.length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-200 text-sm">
                          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                            <tr>
                              <th className="px-3 py-2.5">ID</th>
                              <th className="px-3 py-2.5">Image Path</th>
                              <th className="px-3 py-2.5">Status</th>
                              <th className="px-3 py-2.5">Student / Roll</th>
                              <th className="px-3 py-2.5">Uploaded</th>
                              <th className="px-3 py-2.5 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 bg-white">
                            {submissions.map((row) => {
                              const idRes = identifyResults[row.id]
                              const evRes = evalResults[row.id]
                              const isProcBusy = processingId === row.id
                              const isIdBusy = identifyingId === row.id
                              const isEvBusy = evaluatingId === row.id
                              const canIdentify =
                                row.status === 'processed' ||
                                row.status === 'identified' ||
                                row.status === 'evaluated' ||
                                row.status === 'needs_review'
                              return (
                                <tr key={row.id} className="hover:bg-slate-50/70">
                                  <td className="px-3 py-3 font-mono font-semibold text-slate-800">#{row.id}</td>
                                  <td className="px-3 py-3">
                                    <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-600">
                                      <LuImage className="h-4 w-4 shrink-0 text-slate-400" />
                                      <span className="max-w-[200px] truncate">{row.image_path}</span>
                                    </span>
                                  </td>
                                  <td className="px-3 py-3">
                                    <span
                                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${submissionBadgeStyle(row.status)}`}
                                    >
                                      {row.status.replace('_', ' ')}
                                    </span>
                                  </td>
                                  <td className="px-3 py-3 text-xs text-slate-700">
                                    {idRes?.student ? (
                                      <span className="font-semibold text-emerald-700">
                                        Roll {idRes.student.roll_number} — {idRes.student.username}
                                      </span>
                                    ) : row.student_id ? (
                                      <span className="font-medium text-emerald-700">Student #{row.student_id}</span>
                                    ) : idRes?.detected_roll_number ? (
                                      <span className="text-amber-700">Roll {idRes.detected_roll_number} (unmatched)</span>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                    {evRes && (
                                      <p className="mt-0.5 font-semibold text-slate-900">
                                        {evRes.total_marks}/{evRes.max_marks} ({evRes.percentage}%)
                                      </p>
                                    )}
                                  </td>
                                  <td className="px-3 py-3 text-xs text-slate-500">{formatDate(row.created_at)}</td>
                                  <td className="px-3 py-3 text-right">
                                    <div className="inline-flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={isBusyAny}
                                        onClick={() => processMutation.mutate(row.id)}
                                        className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-500 disabled:opacity-50"
                                      >
                                        {isProcBusy ? (
                                          <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                          <LuCpu className="h-3.5 w-3.5" />
                                        )}
                                        {canIdentify ? 'Re-process' : 'Process'}
                                      </button>
                                      {canIdentify && (
                                        <>
                                          <button
                                            type="button"
                                            disabled={isBusyAny}
                                            onClick={() => identifyMutation.mutate(row.id)}
                                            className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50"
                                          >
                                            {isIdBusy ? (
                                              <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                              <LuUserCheck className="h-3.5 w-3.5" />
                                            )}
                                            Identify
                                          </button>
                                          <button
                                            type="button"
                                            disabled={isBusyAny}
                                            onClick={() => evaluateMutation.mutate(row.id)}
                                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                                          >
                                            {isEvBusy ? (
                                              <LuLoaderCircle className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                              <LuCheckCheck className="h-3.5 w-3.5" />
                                            )}
                                            Evaluate
                                          </button>
                                        </>
                                      )}
                                      {row.status === 'evaluated' && (
                                        <button
                                          type="button"
                                          onClick={() => setEvalModalId(row.id)}
                                          className="rounded-lg p-1.5 text-emerald-700 hover:bg-emerald-50"
                                          aria-label={`View evaluation for submission #${row.id}`}
                                          title="View ✓/✕ breakdown"
                                        >
                                          <LuAward className="h-4 w-4" />
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => setDetailId(row.id)}
                                        className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                        aria-label={`View submission #${row.id}`}
                                        title="View details"
                                      >
                                        <LuEye className="h-4 w-4" />
                                      </button>
                                      {isAdmin && (
                                        <button
                                          type="button"
                                          disabled={deleteMutation.isPending}
                                          onClick={() => handleDeleteSubmission(row.id)}
                                          className="rounded-lg p-1.5 text-slate-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                                          aria-label={`Delete submission #${row.id}`}
                                          title="Delete submission (admin only)"
                                        >
                                          <LuTrash2 className="h-4 w-4" />
                                        </button>
                                      )}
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
              )}

              {/* Details modal */}
              {detailId !== null && (
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
                  onClick={() => setDetailId(null)}
                >
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="omr-detail-modal-title"
                    className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                      <h2 id="omr-detail-modal-title" className="font-semibold text-slate-900">
                        OMR submission details (#{detailId})
                      </h2>
                      <button
                        type="button"
                        onClick={() => setDetailId(null)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                        aria-label="Close submission details"
                      >
                        <LuX className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="space-y-4 p-6">
                      {detailQuery.isPending && <Skeleton count={4} />}
                      {detailQuery.isError && <ErrorAlert message={getErrorMessage(detailQuery.error)} />}
                      {detailQuery.isSuccess && (
                        <dl className="grid gap-4 text-sm sm:grid-cols-2">
                          <DetailItem label="Submission ID" value={`#${detailQuery.data.id}`} />
                          <DetailItem label="Exam ID" value={`#${detailQuery.data.exam_id}`} />
                          <DetailItem label="Uploaded by" value={`User #${detailQuery.data.uploaded_by}`} />
                          <DetailItem
                            label="Student ID"
                            value={detailQuery.data.student_id ? `#${detailQuery.data.student_id}` : 'Not linked yet'}
                          />
                          <div>
                            <dt className="text-xs font-medium text-slate-500">Status</dt>
                            <dd className="mt-1">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${submissionBadgeStyle(detailQuery.data.status)}`}
                              >
                                {detailQuery.data.status}
                              </span>
                            </dd>
                          </div>
                          <DetailItem label="Uploaded at" value={formatDate(detailQuery.data.created_at)} />
                          <div className="sm:col-span-2">
                            <dt className="text-xs font-medium text-slate-500">Original image path</dt>
                            <dd className="mt-1 break-all rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono text-xs text-slate-700">
                              {detailQuery.data.image_path}
                            </dd>
                          </div>
                        </dl>
                      )}

                      {activeProcessResult && (
                        <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950">
                          <p className="font-semibold">Latest preprocessing result</p>
                          <p>
                            Alignment: <span className="font-semibold">{activeProcessResult.alignment_method}</span>
                            {activeProcessResult.boundary_detected ? ' (sheet boundary detected)' : ''}
                          </p>
                          <p>
                            Dimensions: {activeProcessResult.image_width} × {activeProcessResult.image_height} px ·
                            Rotation: {activeProcessResult.rotation_angle}°
                          </p>
                          <p className="break-all font-mono text-[11px] text-emerald-800">
                            {activeProcessResult.processed_image_path}
                          </p>
                        </div>
                      )}

                      {activeIdentifyResult && (
                        <div
                          className={`space-y-2 rounded-xl border p-4 text-xs ${
                            activeIdentifyResult.student_identified
                              ? 'border-blue-200 bg-blue-50 text-blue-950'
                              : 'border-amber-200 bg-amber-50 text-amber-950'
                          }`}
                        >
                          <p className="font-semibold">
                            Roll Detection: {activeIdentifyResult.detected_roll_number ?? 'Unreadable'} (
                            {activeIdentifyResult.bubbles_detected} bubbles · {activeIdentifyResult.digit_columns} digits)
                          </p>
                          {activeIdentifyResult.student ? (
                            <p>
                              Matched Student: <span className="font-semibold">{activeIdentifyResult.student.username}</span>{' '}
                              ({activeIdentifyResult.student.email}) · {activeIdentifyResult.student.class_name}
                              {activeIdentifyResult.student.section ? ` - ${activeIdentifyResult.student.section}` : ''}
                            </p>
                          ) : (
                            <p>{activeIdentifyResult.message}</p>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
                      {isAdmin && (
                        <button
                          type="button"
                          disabled={deleteMutation.isPending}
                          onClick={() => handleDeleteSubmission(detailId)}
                          className="mr-auto inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
                        >
                          <LuTrash2 className="h-4 w-4" />
                          Delete
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={processingId !== null || identifyingId !== null}
                        onClick={() => processMutation.mutate(detailId)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-teal-500 disabled:opacity-60"
                      >
                        {processingId === detailId ? (
                          <LuLoaderCircle className="h-4 w-4 animate-spin" />
                        ) : (
                          <LuCpu className="h-4 w-4" />
                        )}
                        Process image
                      </button>
                      <button
                        type="button"
                        disabled={processingId !== null || identifyingId !== null}
                        onClick={() => identifyMutation.mutate(detailId)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-60"
                      >
                        {identifyingId === detailId ? (
                          <LuLoaderCircle className="h-4 w-4 animate-spin" />
                        ) : (
                          <LuUserCheck className="h-4 w-4" />
                        )}
                        Identify student
                      </button>
                      <button
                        type="button"
                        disabled={isBusyAny}
                        onClick={() => evaluateMutation.mutate(detailId)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-60"
                      >
                        {evaluatingId === detailId ? (
                          <LuLoaderCircle className="h-4 w-4 animate-spin" />
                        ) : (
                          <LuCheckCheck className="h-4 w-4" />
                        )}
                        Evaluate
                      </button>
                      <Button variant="outline" onClick={() => setDetailId(null)}>
                        Close
                      </Button>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 4: Saved Exam Results */}
              {selectedExam && (
                <section className="rounded-2xl border border-slate-200 bg-white p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <LuAward className="h-5 w-5 text-emerald-600" />
                      <h2 className="font-semibold text-slate-900">
                        4. Exam results ({examResults.length})
                      </h2>
                    </div>
                    <span className="text-xs text-slate-500">Saved in exam_results</span>
                    <Link
                      to={`/exams/${selectedExam.id}/intelligence`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                    >
                      <LuBrainCircuit className="h-3.5 w-3.5" />
                      Exam Intelligence
                    </Link>
                  </div>

                  <div className="mt-4">
                    {examResultsQuery.isPending && <Skeleton count={3} height={38} />}
                    {examResultsQuery.isError && (
                      <ErrorAlert message={getErrorMessage(examResultsQuery.error)} />
                    )}
                    {examResultsQuery.isSuccess && examResults.length === 0 && (
                      <p className="py-6 text-center text-sm text-slate-500">
                        No evaluated results saved yet. Identify students and click Evaluate All above.
                      </p>
                    )}
                    {examResultsQuery.isSuccess && examResults.length > 0 && (
                      <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-200 text-sm">
                          <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                            <tr>
                              <th className="px-3 py-2.5">Roll No.</th>
                              <th className="px-3 py-2.5">Student</th>
                              <th className="px-3 py-2.5">Class</th>
                              <th className="px-3 py-2.5">Total Marks</th>
                              <th className="px-3 py-2.5">Percentage</th>
                              <th className="px-3 py-2.5">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 bg-white">
                            {examResults.map((res) => (
                              <tr key={res.id} className="hover:bg-slate-50/70">
                                <td className="px-3 py-3 font-mono font-semibold text-blue-700">
                                  {res.roll_number}
                                </td>
                                <td className="px-3 py-3">
                                  <p className="font-medium text-slate-900">{res.username}</p>
                                  <p className="text-xs text-slate-500">{res.email}</p>
                                </td>
                                <td className="px-3 py-3 text-slate-700">
                                  {res.class_name}
                                  {res.section ? ` - ${res.section}` : ''}
                                </td>
                                <td className="px-3 py-3 font-semibold text-slate-900">{res.total_marks}</td>
                                <td className="px-3 py-3 font-semibold text-emerald-700">{res.percentage}%</td>
                                <td className="px-3 py-3">
                                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-emerald-800">
                                    {res.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* Evaluation breakdown modal */}
              {evalModalId !== null && (
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
                  onClick={() => setEvalModalId(null)}
                >
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="omr-eval-modal-title"
                    className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                      <h2 id="omr-eval-modal-title" className="font-semibold text-slate-900">
                        Evaluation breakdown (Submission #{evalModalId})
                      </h2>
                      <button
                        type="button"
                        onClick={() => setEvalModalId(null)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                        aria-label="Close evaluation breakdown"
                      >
                        <LuX className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-6 space-y-4">
                      {evalDetailQuery.isPending && <Skeleton count={6} height={34} />}
                      {evalDetailQuery.isError && (
                        <ErrorAlert message={getErrorMessage(evalDetailQuery.error)} />
                      )}
                      {evalDetailQuery.isSuccess && (
                        <>
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-center">
                            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                              <p className="text-xs text-emerald-700">Correct</p>
                              <p className="text-xl font-bold text-emerald-800">
                                {evalDetailQuery.data.correct_count}
                              </p>
                            </div>
                            <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                              <p className="text-xs text-red-700">Incorrect</p>
                              <p className="text-xl font-bold text-red-800">
                                {evalDetailQuery.data.incorrect_count}
                              </p>
                            </div>
                            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                              <p className="text-xs text-slate-600">Unanswered</p>
                              <p className="text-xl font-bold text-slate-800">
                                {evalDetailQuery.data.unanswered_count}
                              </p>
                            </div>
                            <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
                              <p className="text-xs text-blue-700">Score</p>
                              <p className="text-lg font-bold text-blue-900">
                                {evalDetailQuery.data.total_marks}/{evalDetailQuery.data.max_marks}
                              </p>
                            </div>
                          </div>

                          {evalDetailQuery.data.student && (
                            <p className="text-xs text-slate-600">
                              Student:{' '}
                              <span className="font-semibold text-slate-900">
                                {evalDetailQuery.data.student.username}
                              </span>{' '}
                              (Roll {evalDetailQuery.data.student.roll_number}) ·{' '}
                              <span className="font-semibold text-emerald-700">
                                {evalDetailQuery.data.percentage}%
                              </span>
                            </p>
                          )}

                          <div className="overflow-x-auto rounded-xl border border-slate-200">
                            <table className="min-w-full divide-y divide-slate-200 text-xs">
                              <thead className="bg-slate-50 text-left font-semibold text-slate-600">
                                <tr>
                                  <th className="px-3 py-2">Q#</th>
                                  <th className="px-3 py-2">Student</th>
                                  <th className="px-3 py-2">Master Key</th>
                                  <th className="px-3 py-2 text-center">Result</th>
                                  <th className="px-3 py-2 text-right">Marks</th>
                                  <th className="px-3 py-2">Chapter / Concept</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 bg-white">
                                {evalDetailQuery.data.answers.map((ans) => (
                                  <tr key={ans.answer_key_id}>
                                    <td className="px-3 py-2 font-mono font-semibold text-slate-800">
                                      Q{ans.question_number}
                                    </td>
                                    <td className="px-3 py-2 font-medium text-slate-700">
                                      {ans.selected_answer ?? 'Blank'}
                                    </td>
                                    <td className="px-3 py-2 font-semibold text-slate-900">
                                      {ans.correct_answer}
                                    </td>
                                    <td className="px-3 py-2 text-center">
                                      <span
                                        className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-sm font-bold ${
                                          ans.is_correct === true
                                            ? 'bg-emerald-100 text-emerald-700'
                                            : ans.is_correct === false
                                              ? 'bg-red-100 text-red-700'
                                              : 'bg-slate-100 text-slate-500'
                                        }`}
                                      >
                                        {ans.result_symbol}
                                      </span>
                                    </td>
                                    <td className="px-3 py-2 text-right font-medium text-slate-800">
                                      {ans.marks_obtained} / {ans.max_marks}
                                    </td>
                                    <td className="px-3 py-2 text-slate-500">
                                      {[ans.chapter, ans.concept].filter(Boolean).join(' · ') || '—'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="flex justify-end border-t border-slate-200 bg-slate-50 px-6 py-3.5">
                      <Button variant="outline" onClick={() => setEvalModalId(null)}>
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
        open={deleteTargetId !== null}
        title="Delete OMR submission?"
        message={`Submission #${deleteTargetId} and both its uploaded and processed image files will be permanently removed.`}
        isLoading={deleteMutation.isPending}
        onCancel={() => setDeleteTargetId(null)}
        onConfirm={() => {
          if (deleteTargetId !== null) deleteMutation.mutate(deleteTargetId)
        }}
      />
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
