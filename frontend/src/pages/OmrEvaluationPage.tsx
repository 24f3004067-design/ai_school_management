import { Fragment, useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Form, Link, useNavigation } from 'react-router-dom'
import { toast } from 'react-toastify'
import {
  LuChartColumn,
  LuChevronDown,
  LuChevronUp,
  LuCircleAlert,
  LuCircleCheck,
  LuGraduationCap,
  LuHistory,
  LuKeyRound,
  LuLogOut,
  LuPlus,
  LuScanLine,
  LuShieldAlert,
  LuUpload,
  LuUsers,
} from 'react-icons/lu'
import { getErrorMessage } from '@/api/client'
import {
  confirmMasterKey,
  createClass,
  createExam,
  createSubject,
  fetchProtectedImageBlob,
  getCurrentProfile,
  getEvaluationHistory,
  getExamResults,
  getMasterKeyState,
  listClasses,
  listExams,
  listSubjects,
  uploadMasterSheet,
  uploadStudentSheets,
  type MasterAnswerKey,
  type StudentBatchUploadResponse,
} from '@/api/omrEvaluation'
import { Button } from '@/components/Button'
import { ErrorAlert } from '@/components/ErrorAlert'
import { FormInput } from '@/components/FormInput'

const ANSWER_OPTIONS = ['A', 'B', 'C', 'D', 'E', 'F']

function AuthImage({ url, alt }: { url: string; alt: string }) {
  const [result, setResult] = useState<{ url: string; src: string | null; failed: boolean } | null>(null)

  useEffect(() => {
    let active = true
    let objectUrl: string | null = null

    fetchProtectedImageBlob(url)
      .then((blob) => {
        if (!active) return
        objectUrl = URL.createObjectURL(blob)
        setResult({ url, src: objectUrl, failed: false })
      })
      .catch(() => {
        if (active) setResult({ url, src: null, failed: true })
      })

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [url])

  const failed = result?.url === url && result.failed
  const src = result?.url === url ? result.src : null

  if (failed) {
    return (
      <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-500">
        Preview unavailable
      </div>
    )
  }
  if (!src) {
    return (
      <div className="flex h-48 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-500">
        Loading sheet image...
      </div>
    )
  }
  return <img src={src} alt={alt} className="max-h-[540px] w-full rounded-xl border border-slate-200 bg-white object-contain" />
}

function buildInitialMasterEdits(key: MasterAnswerKey, totalQuestions: number): Record<string, string> {
  const map: Record<string, string> = {}
  for (let q = 1; q <= totalQuestions; q++) {
    const k = String(q)
    const detected = key.detected_answers[k] ?? []
    map[k] = detected.length === 1 ? detected[0] : ''
  }
  return map
}

export function OmrEvaluationPage() {
  const queryClient = useQueryClient()
  const navigation = useNavigation()
  const isLoggingOut = navigation.state !== 'idle' && navigation.formAction === '/logout'

  const [selectedExamId, setSelectedExamId] = useState<number | null>(null)
  const [showCreateExam, setShowCreateExam] = useState(false)
  const [showAdminSetup, setShowAdminSetup] = useState(false)

  // Quick setup (admin only)
  const [newClassName, setNewClassName] = useState('')
  const [newClassSection, setNewClassSection] = useState('A')
  const [newClassYear, setNewClassYear] = useState('2026-27')
  const [newSubjectName, setNewSubjectName] = useState('')
  const [newSubjectCode, setNewSubjectCode] = useState('')

  // Exam creation state
  const [examClassId, setExamClassId] = useState('')
  const [examSubjectId, setExamSubjectId] = useState('')
  const [examSubjectCode, setExamSubjectCode] = useState('')
  const [examName, setExamName] = useState('')
  const [totalQuestions, setTotalQuestions] = useState('20')
  const [marksPerCorrect, setMarksPerCorrect] = useState('1')
  const [negativeMarks, setNegativeMarks] = useState('0')

  // Master sheet upload & review state
  const [masterFile, setMasterFile] = useState<File | null>(null)
  const [editsByKeyId, setEditsByKeyId] = useState<Record<number, Record<string, string>>>({})
  const [confirmReplace, setConfirmReplace] = useState(false)
  const [updateReason, setUpdateReason] = useState('')
  const [showUpdateUploader, setShowUpdateUploader] = useState(false)

  // Student upload state
  const [studentFiles, setStudentFiles] = useState<File[]>([])
  const [lastBatchResult, setLastBatchResult] = useState<StudentBatchUploadResponse | null>(null)

  // UI expansion state
  const [expandedSubmissionId, setExpandedSubmissionId] = useState<number | null>(null)
  const [showHistory, setShowHistory] = useState(false)

  const profileQuery = useQuery({ queryKey: ['academics-me'], queryFn: getCurrentProfile })
  const role = profileQuery.data?.role ?? ''
  const isStaff = role === 'admin' || role === 'superadmin' || role === 'teacher'
  const isAdmin = role === 'admin' || role === 'superadmin'

  const classesQuery = useQuery({
    queryKey: ['academics-classes'],
    queryFn: listClasses,
    enabled: isStaff,
  })
  const subjectsQuery = useQuery({
    queryKey: ['academics-subjects'],
    queryFn: listSubjects,
    enabled: isStaff,
  })
  const examsQuery = useQuery({
    queryKey: ['exams'],
    queryFn: listExams,
    enabled: isStaff,
  })

  const effectiveExamId = selectedExamId ?? examsQuery.data?.[0]?.id ?? null
  const selectedExam = examsQuery.data?.find((e) => e.id === effectiveExamId) ?? null

  const masterKeyQuery = useQuery({
    queryKey: ['master-key', effectiveExamId],
    queryFn: () => getMasterKeyState(effectiveExamId!),
    enabled: isStaff && Boolean(effectiveExamId),
  })

  const resultsQuery = useQuery({
    queryKey: ['exam-results', effectiveExamId],
    queryFn: () => getExamResults(effectiveExamId!),
    enabled: isStaff && Boolean(effectiveExamId),
  })

  const historyQuery = useQuery({
    queryKey: ['evaluation-history', effectiveExamId],
    queryFn: () => getEvaluationHistory(effectiveExamId!),
    enabled: isStaff && Boolean(effectiveExamId),
  })

  const pendingKey = masterKeyQuery.data?.pending_key ?? null
  const activeKey = masterKeyQuery.data?.active_key ?? null

  const masterEdits: Record<string, string> =
    pendingKey && selectedExam
      ? (editsByKeyId[pendingKey.id] ?? buildInitialMasterEdits(pendingKey, selectedExam.total_questions))
      : {}

  const createClassMut = useMutation({
    mutationFn: () =>
      createClass({
        name: newClassName.trim(),
        section: newClassSection.trim(),
        academic_year: newClassYear.trim(),
      }),
    onSuccess: () => {
      toast.success('Class created.')
      setNewClassName('')
      queryClient.invalidateQueries({ queryKey: ['academics-classes'] })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const createSubjectMut = useMutation({
    mutationFn: () =>
      createSubject({
        name: newSubjectName.trim(),
        code: newSubjectCode.trim().toUpperCase(),
      }),
    onSuccess: () => {
      toast.success('Subject created.')
      setNewSubjectName('')
      setNewSubjectCode('')
      queryClient.invalidateQueries({ queryKey: ['academics-subjects'] })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const createExamMut = useMutation({
    mutationFn: () =>
      createExam({
        class_id: Number(examClassId),
        subject_id: Number(examSubjectId),
        subject_code: examSubjectCode.trim().toUpperCase() || undefined,
        name: examName.trim(),
        total_questions: Number(totalQuestions),
        marks_per_correct: Number(marksPerCorrect),
        negative_marks: Number(negativeMarks),
      }),
    onSuccess: (exam) => {
      toast.success(`Exam "${exam.name}" created. Upload one master OMR sheet next.`)
      setExamName('')
      setShowCreateExam(false)
      setSelectedExamId(exam.id)
      queryClient.invalidateQueries({ queryKey: ['exams'] })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const uploadMasterMut = useMutation({
    mutationFn: () => uploadMasterSheet(effectiveExamId!, masterFile!),
    onSuccess: (draft) => {
      setMasterFile(null)
      setShowUpdateUploader(false)
      setConfirmReplace(false)
      setUpdateReason('')
      queryClient.invalidateQueries({ queryKey: ['master-key', effectiveExamId] })
      if (draft.can_auto_confirm) {
        toast.success('Master sheet extracted cleanly. Verify and save it as the answer key.')
      } else {
        toast.warning('Master sheet extracted with items flagged for verification.')
      }
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const confirmMasterMut = useMutation({
    mutationFn: () =>
      confirmMasterKey(effectiveExamId!, pendingKey!.id, {
        verified_answers: masterEdits,
        confirm_replace: confirmReplace,
        update_reason: updateReason.trim() || undefined,
      }),
    onSuccess: (saved) => {
      toast.success(`Master answer key v${saved.version} verified and saved.`)
      setConfirmReplace(false)
      setUpdateReason('')
      queryClient.invalidateQueries({ queryKey: ['exams'] })
      queryClient.invalidateQueries({ queryKey: ['master-key', effectiveExamId] })
      queryClient.invalidateQueries({ queryKey: ['exam-results', effectiveExamId] })
      queryClient.invalidateQueries({ queryKey: ['evaluation-history', effectiveExamId] })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const uploadStudentsMut = useMutation({
    mutationFn: () => uploadStudentSheets(effectiveExamId!, studentFiles),
    onSuccess: (resp) => {
      setLastBatchResult(resp)
      setStudentFiles([])
      queryClient.invalidateQueries({ queryKey: ['exams'] })
      queryClient.invalidateQueries({ queryKey: ['exam-results', effectiveExamId] })
      if (resp.failed_sheets > 0 && resp.processed_sheets === 0) {
        toast.error('No student sheets were evaluated. Check the mismatch or error messages below.')
      } else if (resp.failed_sheets > 0) {
        toast.warning(`Evaluated ${resp.processed_sheets} sheet(s); ${resp.failed_sheets} skipped or stopped.`)
      } else {
        toast.success(`Evaluated ${resp.processed_sheets} student sheet(s).`)
      }
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const submissions = resultsQuery.data?.submissions ?? []
  const evaluatedCount = submissions.filter((s) => s.status === 'evaluated' || s.status === 'verified').length
  const reviewCount = submissions.filter((s) => s.status === 'needs_review').length
  const rejectedCount = submissions.filter((s) => s.status === 'rejected').length

  const visibleOptionChoices = (pendingKey?.detected_answers
    ? Object.values(pendingKey.detected_answers).some((opts) => opts.some((o) => o === 'E' || o === 'F'))
    : false)
    ? ANSWER_OPTIONS
    : ANSWER_OPTIONS.slice(0, 4)

  const missingKeyEdits = selectedExam
    ? Array.from({ length: selectedExam.total_questions }, (_, idx) => String(idx + 1)).filter(
        (q) => !masterEdits[q],
      )
    : []

  const canSubmitConfirm =
    Boolean(pendingKey) &&
    Boolean(pendingKey?.subject_code_matches) &&
    missingKeyEdits.length === 0 &&
    (!pendingKey?.has_existing_active_key || (confirmReplace && updateReason.trim().length > 0))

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
            to="/omr"
            className="inline-flex shrink-0 items-center gap-3 rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white"
          >
            <LuScanLine className="h-4 w-4" />
            OMR evaluation
          </Link>
        </nav>
      </aside>

      <div className="min-w-0 flex-1 lg:ml-64">
        <header className="border-b border-slate-200 bg-white">
          <div className="flex items-center justify-between px-4 py-3 sm:px-6">
            <p className="text-sm font-medium text-slate-500">Master OMR Answer Key & Evaluation</p>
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
              <p className="text-sm font-semibold text-blue-700">Automatic OMR Evaluation</p>
              <h1 className="mt-1 text-2xl font-bold text-slate-900">Master Answer Key Workflow</h1>
              <p className="mt-1 text-sm text-slate-600">
                Upload one master OMR sheet, verify the extracted answer key, then bulk-evaluate student sheets.
              </p>
            </div>
            {isStaff && (
              <div className="flex flex-wrap gap-2">
                {isAdmin && (
                  <Button variant="outline" onClick={() => setShowAdminSetup((v) => !v)}>
                    {showAdminSetup ? 'Hide setup' : 'Manage classes & subjects'}
                  </Button>
                )}
                <Button onClick={() => setShowCreateExam((v) => !v)}>
                  <LuPlus className="h-4 w-4" />
                  {showCreateExam ? 'Close form' : 'Create exam'}
                </Button>
              </div>
            )}
          </div>

          {profileQuery.isError && <ErrorAlert message={getErrorMessage(profileQuery.error)} />}

          {profileQuery.isSuccess && !isStaff && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
              <div className="flex items-start gap-3">
                <LuShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <h2 className="font-semibold">Teacher or administrator access required</h2>
                  <p className="mt-1">
                    Your account role is <span className="font-semibold">{role || 'student'}</span>. Only assigned
                    teachers and administrators can manage master OMR answer keys and evaluate student sheets.
                  </p>
                </div>
              </div>
            </section>
          )}

          {isAdmin && showAdminSetup && (
            <section className="grid gap-6 rounded-2xl border border-slate-200 bg-white p-6 md:grid-cols-2">
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  createClassMut.mutate()
                }}
              >
                <h2 className="font-semibold text-slate-900">Add class</h2>
                <div className="grid gap-3 sm:grid-cols-3">
                  <FormInput
                    label="Class"
                    placeholder="Grade 10"
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    required
                  />
                  <FormInput
                    label="Section"
                    placeholder="A"
                    value={newClassSection}
                    onChange={(e) => setNewClassSection(e.target.value)}
                    required
                  />
                  <FormInput
                    label="Year"
                    placeholder="2026-27"
                    value={newClassYear}
                    onChange={(e) => setNewClassYear(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" isLoading={createClassMut.isPending}>
                  Save class
                </Button>
              </form>

              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  createSubjectMut.mutate()
                }}
              >
                <h2 className="font-semibold text-slate-900">Add subject</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormInput
                    label="Subject name"
                    placeholder="Mathematics"
                    value={newSubjectName}
                    onChange={(e) => setNewSubjectName(e.target.value)}
                    required
                  />
                  <FormInput
                    label="Subject code"
                    placeholder="MAT01"
                    value={newSubjectCode}
                    onChange={(e) => setNewSubjectCode(e.target.value.toUpperCase())}
                    maxLength={10}
                    required
                  />
                </div>
                <Button type="submit" isLoading={createSubjectMut.isPending}>
                  Save subject
                </Button>
              </form>
            </section>
          )}

          {isStaff && showCreateExam && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="font-semibold text-slate-900">1. Create an exam</h2>
              <form
                className="mt-4 grid gap-4 md:grid-cols-3"
                onSubmit={(e) => {
                  e.preventDefault()
                  createExamMut.mutate()
                }}
              >
                <div className="space-y-1.5">
                  <label htmlFor="exam-class" className="block text-sm font-medium text-slate-700">
                    Class
                  </label>
                  <select
                    id="exam-class"
                    required
                    value={examClassId}
                    onChange={(e) => setExamClassId(e.target.value)}
                    className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select class...</option>
                    {classesQuery.data?.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} - {c.section} ({c.academic_year})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="exam-subject" className="block text-sm font-medium text-slate-700">
                    Subject
                  </label>
                  <select
                    id="exam-subject"
                    required
                    value={examSubjectId}
                    onChange={(e) => {
                      const val = e.target.value
                      setExamSubjectId(val)
                      const found = subjectsQuery.data?.find((s) => String(s.id) === val)
                      setExamSubjectCode(found?.code ?? '')
                    }}
                    className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Select subject...</option>
                    {subjectsQuery.data?.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>

                <FormInput
                  label="Subject code"
                  placeholder="MAT01"
                  value={examSubjectCode}
                  onChange={(e) => setExamSubjectCode(e.target.value.toUpperCase())}
                  required
                />
                <FormInput
                  label="Exam name"
                  placeholder="Midterm Exam 1"
                  value={examName}
                  onChange={(e) => setExamName(e.target.value)}
                  required
                />
                <FormInput
                  label="Total questions"
                  type="number"
                  min={1}
                  max={200}
                  value={totalQuestions}
                  onChange={(e) => setTotalQuestions(e.target.value)}
                  required
                />
                <div className="grid grid-cols-2 gap-3">
                  <FormInput
                    label="Marks / correct"
                    type="number"
                    step="0.25"
                    min="0.25"
                    value={marksPerCorrect}
                    onChange={(e) => setMarksPerCorrect(e.target.value)}
                    required
                  />
                  <FormInput
                    label="Negative marks"
                    type="number"
                    step="0.25"
                    min="0"
                    value={negativeMarks}
                    onChange={(e) => setNegativeMarks(e.target.value)}
                    required
                  />
                </div>
                <div className="flex items-end md:col-span-3">
                  <Button type="submit" isLoading={createExamMut.isPending}>
                    Create exam
                  </Button>
                </div>
              </form>
            </section>
          )}

          {isStaff && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold text-slate-900">1. Select exam</h2>
                <span className="text-xs text-slate-500">{examsQuery.data?.length ?? 0} exam(s)</span>
              </div>

              {examsQuery.data && examsQuery.data.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  No exams yet. {isAdmin ? 'Create a class and subject first, then create an exam.' : 'Create an exam for your assigned class and subject.'}
                </p>
              ) : (
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {examsQuery.data?.map((exam) => {
                    const selected = exam.id === effectiveExamId
                    return (
                      <button
                        key={exam.id}
                        type="button"
                        onClick={() => {
                          setSelectedExamId(exam.id)
                          setLastBatchResult(null)
                          setExpandedSubmissionId(null)
                          setShowUpdateUploader(false)
                        }}
                        className={`rounded-xl border p-4 text-left transition ${
                          selected
                            ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="font-semibold text-slate-900">{exam.name}</p>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              exam.has_verified_master_key
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {exam.has_verified_master_key
                              ? `Key v${exam.active_master_key_version}`
                              : 'No master key'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">
                          {exam.class_label} · {exam.subject_name} ({exam.subject_code})
                        </p>
                        <p className="mt-2 text-xs text-slate-500">
                          {exam.total_questions} Q · {exam.max_marks} marks · {exam.submission_count} evaluated sheet(s)
                        </p>
                      </button>
                    )
                  })}
                </div>
              )}
            </section>
          )}

          {isStaff && selectedExam && (
            <>
              {/* Step 2: Master OMR Answer Key */}
              <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <LuKeyRound className="h-5 w-5 text-blue-600" />
                    <h2 className="font-semibold text-slate-900">
                      2. Master OMR Answer Key — {selectedExam.subject_code}
                    </h2>
                  </div>
                  {activeKey && !pendingKey && (
                    <Button variant="outline" onClick={() => setShowUpdateUploader((v) => !v)}>
                      {showUpdateUploader ? 'Cancel update' : 'Upload updated master key'}
                    </Button>
                  )}
                </div>

                {activeKey && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="flex items-center gap-2 text-sm font-semibold text-emerald-900">
                        <LuCircleCheck className="h-4 w-4" />
                        Active Verified Master Key (v{activeKey.version}) — {activeKey.filename}
                      </p>
                      {activeKey.master_marker_roll && (
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          Master roll mark “{activeKey.master_marker_roll}” ignored
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {Array.from({ length: selectedExam.total_questions }, (_, i) => {
                        const q = String(i + 1)
                        return (
                          <span
                            key={q}
                            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-white px-2 py-1 text-xs font-medium text-slate-800"
                          >
                            <span className="text-slate-400">Q{q}</span>
                            <span className="font-bold text-emerald-700">{activeKey.verified_answers?.[q] ?? '—'}</span>
                          </span>
                        )
                      })}
                    </div>
                  </div>
                )}

                {(!activeKey || showUpdateUploader) && !pendingKey && (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5">
                    <p className="text-sm font-medium text-slate-900">
                      {activeKey
                        ? 'Upload a replacement master OMR sheet (will require confirmation before replacing active key)'
                        : 'Upload ONE master OMR answer sheet containing the correct answers'}
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      Supports PNG, JPG, JPEG, WEBP, BMP, TIFF, or a single-page PDF. Subject code must match{' '}
                      <span className="font-semibold">{selectedExam.subject_code}</span>.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <input
                        type="file"
                        accept=".png,.jpg,.jpeg,.webp,.bmp,.tiff,.tif,.pdf,image/*,application/pdf"
                        onChange={(e) => setMasterFile(e.target.files?.[0] ?? null)}
                        className="block text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-blue-700 hover:file:bg-blue-100"
                      />
                      <Button
                        disabled={!masterFile}
                        isLoading={uploadMasterMut.isPending}
                        onClick={() => uploadMasterMut.mutate()}
                      >
                        <LuUpload className="h-4 w-4" />
                        Extract master answers
                      </Button>
                    </div>
                  </div>
                )}

                {pendingKey && (
                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Uploaded Master Sheet (v{pendingKey.version} — Pending Verification)
                      </p>
                      <AuthImage url={pendingKey.image_url} alt={`Master answer key ${pendingKey.filename}`} />
                    </div>

                    <div className="space-y-4">
                      <div className="flex flex-wrap gap-2">
                        <span
                          className={`rounded-full px-3 py-1 text-xs font-semibold ${
                            pendingKey.subject_code_matches
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          Subject code: {pendingKey.detected_subject_code ?? 'Unreadable'}{' '}
                          {pendingKey.subject_code_matches
                            ? `= ${pendingKey.expected_subject_code}`
                            : `≠ ${pendingKey.expected_subject_code}`}
                        </span>
                        {pendingKey.master_marker_roll && (
                          <span className="rounded-full bg-slate-200 px-3 py-1 text-xs font-medium text-slate-700">
                            Roll mark “{pendingKey.master_marker_roll}” ignored (master sheet)
                          </span>
                        )}
                      </div>

                      {pendingKey.issues.length > 0 && (
                        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                          <p className="flex items-center gap-1.5 font-semibold">
                            <LuCircleAlert className="h-4 w-4" />
                            Review items flagged on master sheet
                          </p>
                          <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                            {pendingKey.issues.map((issue, idx) => (
                              <li key={idx}>{issue}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="max-h-[380px] space-y-2 overflow-y-auto pr-1">
                        {Array.from({ length: selectedExam.total_questions }, (_, i) => {
                          const q = String(i + 1)
                          const detected = pendingKey.detected_answers[q] ?? []
                          const isFlagged =
                            pendingKey.blank_questions.includes(q) ||
                            pendingKey.multiple_marked_questions.includes(q) ||
                            pendingKey.uncertain_questions.includes(q)
                          return (
                            <div
                              key={q}
                              className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm ${
                                isFlagged
                                  ? 'border-amber-300 bg-amber-50'
                                  : 'border-slate-200 bg-slate-50'
                              }`}
                            >
                              <div>
                                <span className="font-semibold text-slate-900">Q{q}</span>
                                <span className="ml-2 text-xs text-slate-500">
                                  Detected: {detected.length > 0 ? detected.join(', ') : 'Blank'}
                                </span>
                              </div>
                              <div className="flex gap-1">
                                {visibleOptionChoices.map((opt) => {
                                  const active = masterEdits[q] === opt
                                  return (
                                    <button
                                      key={opt}
                                      type="button"
                                      onClick={() =>
                                        setEditsByKeyId((prev) => ({
                                          ...prev,
                                          [pendingKey.id]: { ...masterEdits, [q]: opt },
                                        }))
                                      }
                                      className={`h-8 w-8 rounded-md text-xs font-bold transition ${
                                        active
                                          ? 'bg-blue-600 text-white'
                                          : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                                      }`}
                                    >
                                      {opt}
                                    </button>
                                  )
                                })}
                              </div>
                            </div>
                          )
                        })}
                      </div>

                      {pendingKey.has_existing_active_key && (
                        <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
                          <label className="flex items-start gap-2 font-medium">
                            <input
                              type="checkbox"
                              checked={confirmReplace}
                              onChange={(e) => setConfirmReplace(e.target.checked)}
                              className="mt-0.5 rounded border-amber-400"
                            />
                            <span>
                              I confirm replacing active Master Answer Key v{pendingKey.existing_active_version}. Previous
                              student evaluation history will be preserved and sheets re-evaluated.
                            </span>
                          </label>
                          <FormInput
                            label="Reason for updating master key"
                            placeholder="e.g. Corrected Q7 answer on printed master sheet"
                            value={updateReason}
                            onChange={(e) => setUpdateReason(e.target.value)}
                          />
                        </div>
                      )}

                      {missingKeyEdits.length > 0 && (
                        <p className="text-xs text-red-600">
                          Select one correct answer for: Q{missingKeyEdits.join(', Q')}
                        </p>
                      )}

                      <Button
                        disabled={!canSubmitConfirm}
                        isLoading={confirmMasterMut.isPending}
                        onClick={() => confirmMasterMut.mutate()}
                      >
                        <LuCircleCheck className="h-4 w-4" />
                        Confirm & save master answer key
                      </Button>
                    </div>
                  </div>
                )}
              </section>

              {/* Step 3: Bulk upload student OMR sheets */}
              <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <LuUpload className="h-5 w-5 text-teal-600" />
                  <h2 className="font-semibold text-slate-900">3. Bulk Upload Student OMR Sheets</h2>
                </div>

                {!activeKey ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                    Upload and confirm the master OMR answer key above before evaluating student sheets.
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        type="file"
                        multiple
                        accept=".png,.jpg,.jpeg,.webp,.bmp,.tiff,.tif,.pdf,image/*,application/pdf"
                        onChange={(e) => setStudentFiles(Array.from(e.target.files ?? []))}
                        className="block text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-teal-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-teal-700 hover:file:bg-teal-100"
                      />
                      <Button
                        disabled={studentFiles.length === 0}
                        isLoading={uploadStudentsMut.isPending}
                        onClick={() => uploadStudentsMut.mutate()}
                      >
                        Evaluate {studentFiles.length || ''} student sheet{studentFiles.length === 1 ? '' : 's'}
                      </Button>
                    </div>

                    {lastBatchResult && (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                        <p className="font-semibold text-slate-800">
                          Batch #{lastBatchResult.batch_id}: {lastBatchResult.processed_sheets} evaluated,{' '}
                          {lastBatchResult.failed_sheets} skipped/stopped
                        </p>
                        <ul className="mt-2 space-y-1.5">
                          {lastBatchResult.items.map((item, idx) => (
                            <li key={idx} className="flex flex-wrap items-center gap-2">
                              <span
                                className={`rounded-full px-2 py-0.5 font-semibold ${
                                  item.outcome === 'evaluated'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : item.outcome === 'needs_review'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-red-100 text-red-800'
                                }`}
                              >
                                {item.outcome}
                              </span>
                              <span className="font-medium text-slate-700">
                                {item.filename} (p.{item.page_number})
                              </span>
                              <span className="text-slate-600">{item.message}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}
              </section>

              {/* Step 4: Evaluation results */}
              <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-semibold text-slate-900">4. Evaluation Results</h2>
                  {historyQuery.data && historyQuery.data.length > 0 && (
                    <Button variant="outline" onClick={() => setShowHistory((v) => !v)}>
                      <LuHistory className="h-4 w-4" />
                      {showHistory ? 'Hide' : 'View'} history ({historyQuery.data.length})
                    </Button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <StatCard label="Total sheets" value={submissions.length} tone="slate" />
                  <StatCard label="Evaluated" value={evaluatedCount} tone="emerald" />
                  <StatCard label="Needs review" value={reviewCount} tone="amber" />
                  <StatCard label="Stopped / rejected" value={rejectedCount} tone="red" />
                </div>

                {submissions.length === 0 ? (
                  <p className="text-sm text-slate-500">No student OMR submissions uploaded for this exam yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                      <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-3 py-2.5">Roll No.</th>
                          <th className="px-3 py-2.5">Subject Code</th>
                          <th className="px-3 py-2.5">Correct</th>
                          <th className="px-3 py-2.5">Incorrect</th>
                          <th className="px-3 py-2.5">Unanswered</th>
                          <th className="px-3 py-2.5">Marks</th>
                          <th className="px-3 py-2.5">Status</th>
                          <th className="px-3 py-2.5 text-right">Details</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {submissions.map((sub) => {
                          const expanded = expandedSubmissionId === sub.id
                          return (
                            <Fragment key={sub.id}>
                              <tr>
                                <td className="px-3 py-3 font-semibold text-slate-900">
                                  {sub.roll_number ?? 'Unreadable'}
                                </td>
                                <td className="px-3 py-3 text-slate-700">{sub.subject_code ?? '—'}</td>
                                <td className="px-3 py-3 font-semibold text-emerald-700">{sub.correct_count}</td>
                                <td className="px-3 py-3 font-semibold text-red-700">{sub.incorrect_count}</td>
                                <td className="px-3 py-3 text-slate-600">{sub.unanswered_count}</td>
                                <td className="px-3 py-3 font-semibold text-slate-900">
                                  {sub.marks_obtained} / {sub.max_marks}{' '}
                                  <span className="text-xs font-normal text-slate-500">({sub.percentage}%)</span>
                                </td>
                                <td className="px-3 py-3">
                                  <span
                                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                      sub.status === 'evaluated'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : sub.status === 'needs_review'
                                          ? 'bg-amber-100 text-amber-800'
                                          : 'bg-red-100 text-red-800'
                                    }`}
                                  >
                                    {sub.evaluation_stopped ? 'Stopped' : sub.status.replace('_', ' ')}
                                  </span>
                                </td>
                                <td className="px-3 py-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => setExpandedSubmissionId(expanded ? null : sub.id)}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                                  >
                                    {expanded ? 'Hide' : 'Breakdown'}
                                    {expanded ? <LuChevronUp className="h-3.5 w-3.5" /> : <LuChevronDown className="h-3.5 w-3.5" />}
                                  </button>
                                </td>
                              </tr>
                              {expanded && (
                                <tr className="bg-slate-50">
                                  <td colSpan={8} className="p-4">
                                    {sub.issues.length > 0 && (
                                      <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                                        {sub.issues.map((issue, idx) => (
                                          <p key={idx}>• {issue}</p>
                                        ))}
                                      </div>
                                    )}
                                    <div className="grid gap-5 lg:grid-cols-2">
                                      <div>
                                        {sub.answers.length === 0 ? (
                                          <p className="text-sm font-medium text-red-700">
                                            Evaluation was stopped for this sheet; no marks were awarded.
                                          </p>
                                        ) : (
                                          <table className="min-w-full divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white text-xs">
                                            <thead className="bg-slate-100 text-left font-semibold text-slate-600">
                                              <tr>
                                                <th className="px-3 py-2">Question</th>
                                                <th className="px-3 py-2">Student Answer</th>
                                                <th className="px-3 py-2">Correct Answer</th>
                                                <th className="px-3 py-2 text-center">Result</th>
                                                <th className="px-3 py-2 text-right">Marks</th>
                                              </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                              {sub.answers.map((ans) => {
                                                const displayStudent =
                                                  ans.detected_status === 'multiple_marked'
                                                    ? `Multiple (${ans.marked_options.join(', ')})`
                                                    : ans.student_answer ?? 'Blank'
                                                return (
                                                  <tr key={ans.question_number}>
                                                    <td className="px-3 py-2 font-semibold text-slate-800">
                                                      Q{ans.question_number}
                                                    </td>
                                                    <td className="px-3 py-2 text-slate-700">{displayStudent}</td>
                                                    <td className="px-3 py-2 font-semibold text-slate-800">
                                                      {ans.correct_answer ?? '—'}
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
                                                    <td className="px-3 py-2 text-right font-medium text-slate-700">
                                                      {ans.marks_awarded}
                                                    </td>
                                                  </tr>
                                                )
                                              })}
                                            </tbody>
                                          </table>
                                        )}
                                      </div>
                                      {sub.image_url && (
                                        <div>
                                          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                                            Student OMR Sheet ({sub.filename})
                                          </p>
                                          <AuthImage url={sub.image_url} alt={`Student sheet ${sub.roll_number ?? sub.filename}`} />
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </Fragment>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {showHistory && historyQuery.data && historyQuery.data.length > 0 && (
                  <div className="space-y-3 border-t border-slate-200 pt-5">
                    <h3 className="text-sm font-semibold text-slate-900">Previous Evaluation History</h3>
                    {historyQuery.data.map((entry) => (
                      <div key={entry.id} className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="font-semibold text-slate-900">
                            Archived snapshot for Master Key v{entry.master_key_version}
                          </p>
                          <span className="text-slate-500">
                            {new Date(entry.archived_at).toLocaleString()}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-600">{entry.reason}</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {entry.snapshot.map((s) => (
                            <span
                              key={s.submission_id}
                              className="rounded-md border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700"
                            >
                              Roll {s.roll_number ?? '?'}: {s.marks_obtained}/{s.max_marks} ({s.correct_count}✓{' '}
                              {s.incorrect_count}✕ {s.unanswered_count}—)
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </main>
      </div>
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
  tone: 'slate' | 'emerald' | 'amber' | 'red'
}) {
  const styles = {
    slate: 'bg-slate-50 border-slate-200 text-slate-900',
    emerald: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    amber: 'bg-amber-50 border-amber-200 text-amber-800',
    red: 'bg-red-50 border-red-200 text-red-800',
  }
  return (
    <div className={`rounded-xl border p-4 ${styles[tone]}`}>
      <p className="text-xs font-medium opacity-80">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value}</p>
    </div>
  )
}
