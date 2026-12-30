import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Form, Link, useNavigation } from 'react-router-dom'
import Skeleton from 'react-loading-skeleton'
import { toast } from 'react-toastify'
import {
  LuChartColumn,
  LuCircleCheck,
  LuClipboardList,
  LuGraduationCap,
  LuImage,
  LuLogOut,
  LuScanLine,
  LuShieldAlert,
  LuTrash2,
  LuUpload,
  LuUsers,
} from 'react-icons/lu'
import { currentUserQueryKey, getCurrentUser } from '@/api/auth'
import { getErrorMessage } from '@/api/client'
import { examsQueryKey, listExams, type ExamStatus } from '@/api/exams'
import { bulkUploadOmrSheets, type OMRSubmissionItem } from '@/api/omrUpload'
import { Button } from '@/components/Button'
import { ErrorAlert } from '@/components/ErrorAlert'

const ALLOWED_EXTENSIONS = /\.(jpe?g|png)$/i
const MAX_FILE_BYTES = 10 * 1024 * 1024

const STATUS_STYLES: Record<ExamStatus, string> = {
  draft: 'bg-slate-200 text-slate-800',
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-emerald-100 text-emerald-800',
  rejected: 'bg-red-100 text-red-800',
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

export function OmrUploadPage() {
  const navigation = useNavigation()
  const isLoggingOut = navigation.state !== 'idle' && navigation.formAction === '/logout'
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [selectedExamId, setSelectedExamId] = useState<number | null>(null)
  const [selectedFiles, setSelectedFiles] = useState<SelectedFile[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [uploadedRows, setUploadedRows] = useState<OMRSubmissionItem[]>([])
  const [clientError, setClientError] = useState<string | null>(null)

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

  const meQuery = useQuery({
    queryKey: currentUserQueryKey,
    queryFn: getCurrentUser,
  })
  const role = meQuery.data?.role?.toLowerCase() ?? ''
  const canUpload = role === 'admin' || role === 'teacher'

  const examsQuery = useQuery({
    queryKey: examsQueryKey,
    queryFn: listExams,
    enabled: canUpload,
  })

  const exams = useMemo(() => examsQuery.data ?? [], [examsQuery.data])
  const approvedExams = useMemo(() => exams.filter((e) => e.status === 'approved'), [exams])

  const effectiveExamId =
    selectedExamId ?? approvedExams[0]?.id ?? exams[0]?.id ?? null
  const selectedExam = exams.find((e) => e.id === effectiveExamId) ?? null
  const isApproved = selectedExam?.status === 'approved'

  const uploadMutation = useMutation({
    mutationFn: () =>
      bulkUploadOmrSheets(
        effectiveExamId!,
        selectedFiles.map((item) => item.file),
      ),
    onSuccess: (resp) => {
      toast.success(`Uploaded ${resp.uploaded_count} OMR sheet(s) successfully.`)
      setUploadedRows((prev) => [...resp.submissions, ...prev])
      for (const item of selectedFiles) {
        URL.revokeObjectURL(item.previewUrl)
      }
      setSelectedFiles([])
      setClientError(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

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
              <p className="text-sm font-medium text-slate-500">OMR Bulk Upload</p>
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
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Bulk Upload OMR Images</h1>
            <p className="mt-1 text-sm text-slate-600">
              Select an approved exam and upload JPG, JPEG, or PNG OMR sheets to{' '}
              <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">POST /exams/{'{exam_id}'}/omr/bulk-upload</code>.
            </p>
          </div>

          {meQuery.isPending && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <Skeleton count={4} />
            </div>
          )}

          {meQuery.isError && <ErrorAlert message={getErrorMessage(meQuery.error)} />}

          {meQuery.isSuccess && !canUpload && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
              <div className="flex items-start gap-3">
                <LuShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <h2 className="font-semibold">Teacher or administrator access required</h2>
                  <p className="mt-1">
                    Your account role is <span className="font-semibold">{role || 'student'}</span>. Only teachers and
                    administrators can upload OMR sheets.
                  </p>
                </div>
              </div>
            </section>
          )}

          {canUpload && (
            <>
              {/* Step 1: Select exam */}
              <section className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold text-slate-900">1. Select approved exam</h2>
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
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${STATUS_STYLES[exam.status]}`}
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
                    2. Upload OMR images for {selectedExam.title}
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

                          <Button
                            isLoading={uploadMutation.isPending}
                            onClick={() => uploadMutation.mutate()}
                          >
                            <LuUpload className="h-4 w-4" />
                            Upload {selectedFiles.length} OMR sheet{selectedFiles.length === 1 ? '' : 's'}
                          </Button>
                        </div>
                      )}
                    </>
                  )}
                </section>
              )}

              {/* Step 3: Uploaded receipts */}
              {uploadedRows.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-6">
                  <div className="flex items-center gap-2">
                    <LuCircleCheck className="h-5 w-5 text-emerald-600" />
                    <h2 className="font-semibold text-slate-900">
                      Uploaded submissions ({uploadedRows.length})
                    </h2>
                  </div>
                  <div className="mt-4 overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                      <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-3 py-2.5">Submission ID</th>
                          <th className="px-3 py-2.5">Exam ID</th>
                          <th className="px-3 py-2.5">Filename</th>
                          <th className="px-3 py-2.5">Stored Path</th>
                          <th className="px-3 py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 bg-white">
                        {uploadedRows.map((row) => (
                          <tr key={row.id} className="hover:bg-slate-50/70">
                            <td className="px-3 py-3 font-mono font-semibold text-slate-800">#{row.id}</td>
                            <td className="px-3 py-3 font-mono text-slate-600">#{row.exam_id}</td>
                            <td className="px-3 py-3">
                              <span className="inline-flex items-center gap-1.5 font-medium text-slate-900">
                                <LuImage className="h-4 w-4 text-slate-400" />
                                {row.filename}
                              </span>
                            </td>
                            <td className="px-3 py-3 font-mono text-xs text-slate-500">{row.image_path}</td>
                            <td className="px-3 py-3">
                              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold capitalize text-emerald-800">
                                {row.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  )
}
