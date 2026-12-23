import { api } from './client'

export interface AssignedPair {
  class_id: number
  class_name: string
  section: string
  academic_year: string
  subject_id: number
  subject_name: string
  subject_code: string
}

export interface CurrentUserProfile {
  id: number
  username: string
  email: string
  role: string
  assignments: AssignedPair[]
}

export interface SchoolClass {
  id: number
  name: string
  section: string
  academic_year: string
}

export interface SubjectItem {
  id: number
  name: string
  code: string
}

export interface ExamItem {
  id: number
  class_id: number
  class_label: string
  subject_id: number
  subject_name: string
  subject_code: string
  name: string
  total_questions: number
  marks_per_correct: number
  negative_marks: number
  max_marks: number
  status: string
  has_verified_master_key: boolean
  active_master_key_version: number | null
  submission_count: number
  created_at: string
}

export interface MasterAnswerKey {
  id: number
  exam_id: number
  version: number
  status: 'pending_review' | 'verified' | 'superseded'
  is_active: boolean
  filename: string
  extraction_mode: string | null
  expected_subject_code: string
  detected_subject_code: string | null
  subject_code_matches: boolean
  master_marker_roll: string | null
  rotation_applied: number
  detected_answers: Record<string, string[]>
  verified_answers: Record<string, string> | null
  blank_questions: string[]
  multiple_marked_questions: string[]
  uncertain_questions: string[]
  issues: string[]
  can_auto_confirm: boolean
  has_existing_active_key: boolean
  existing_active_version: number | null
  update_reason: string | null
  verified_at: string | null
  created_at: string
  image_url: string
}

export interface ExamMasterKeyState {
  active_key: MasterAnswerKey | null
  pending_key: MasterAnswerKey | null
  versions: MasterAnswerKey[]
}

export interface SubmissionAnswerRow {
  question_number: number
  student_answer: string | null
  marked_options: string[]
  detected_status: string
  correct_answer: string | null
  is_correct: boolean | null
  result_symbol: string
  marks_awarded: number
}

export interface StudentSubmission {
  id: number
  exam_id: number
  batch_id: number
  student_profile_id: number | null
  filename: string
  page_number: number
  roll_number: string | null
  subject_code: string | null
  status: string
  evaluation_stopped: boolean
  rotation_applied: number
  issues: string[]
  total_questions: number
  correct_count: number
  incorrect_count: number
  unanswered_count: number
  marks_obtained: number
  max_marks: number
  percentage: number
  answers: SubmissionAnswerRow[]
  image_url: string | null
  created_at: string
}

export interface BatchUploadItemOutcome {
  filename: string
  page_number: number
  outcome: 'evaluated' | 'needs_review' | 'rejected' | 'skipped'
  roll_number: string | null
  subject_code: string | null
  evaluation_stopped: boolean
  message: string
  submission_id: number | null
}

export interface StudentBatchUploadResponse {
  batch_id: number
  exam_id: number
  total_files: number
  total_sheets: number
  processed_sheets: number
  failed_sheets: number
  items: BatchUploadItemOutcome[]
}

export interface ExamResultsResponse {
  exam: ExamItem
  active_master_key: MasterAnswerKey | null
  submissions: StudentSubmission[]
}

export interface EvaluationHistoryItem {
  id: number
  exam_id: number
  master_key_id: number
  master_key_version: number
  reason: string
  submissions_count: number
  archived_by: number
  archived_at: string
  snapshot: Array<{
    submission_id: number
    roll_number: string | null
    subject_code: string | null
    status: string
    correct_count: number
    incorrect_count: number
    unanswered_count: number
    marks_obtained: number
    max_marks: number
    percentage: number
  }>
}

export const getCurrentProfile = async () => (await api.get<CurrentUserProfile>('/academics/me')).data
export const listClasses = async () => (await api.get<SchoolClass[]>('/academics/classes')).data
export const createClass = async (data: Omit<SchoolClass, 'id'>) =>
  (await api.post<SchoolClass>('/academics/classes', data)).data
export const listSubjects = async () => (await api.get<SubjectItem[]>('/academics/subjects')).data
export const createSubject = async (data: Omit<SubjectItem, 'id'>) =>
  (await api.post<SubjectItem>('/academics/subjects', data)).data

export const listExams = async () => (await api.get<ExamItem[]>('/exams')).data
export const createExam = async (data: {
  class_id: number
  subject_id: number
  subject_code?: string
  name: string
  total_questions: number
  marks_per_correct: number
  negative_marks: number
}) => (await api.post<ExamItem>('/exams', data)).data

export const getMasterKeyState = async (examId: number) =>
  (await api.get<ExamMasterKeyState>(`/exams/${examId}/master-key`)).data

export const uploadMasterSheet = async (examId: number, file: File) => {
  const form = new FormData()
  form.append('file', file)
  const res = await api.post<MasterAnswerKey>(`/exams/${examId}/master-key/upload`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return res.data
}

export const confirmMasterKey = async (
  examId: number,
  keyId: number,
  payload: { verified_answers: Record<string, string>; confirm_replace: boolean; update_reason?: string },
) => (await api.post<MasterAnswerKey>(`/exams/${examId}/master-key/${keyId}/confirm`, payload)).data

export const uploadStudentSheets = async (examId: number, files: File[]) => {
  const form = new FormData()
  for (const file of files) form.append('files', file)
  const res = await api.post<StudentBatchUploadResponse>(`/exams/${examId}/submissions/upload`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return res.data
}

export const getExamResults = async (examId: number) =>
  (await api.get<ExamResultsResponse>(`/exams/${examId}/results`)).data

export const getEvaluationHistory = async (examId: number) =>
  (await api.get<EvaluationHistoryItem[]>(`/exams/${examId}/evaluation-history`)).data

export const fetchProtectedImageBlob = async (url: string) => {
  const res = await api.get<Blob>(url, { responseType: 'blob' })
  return res.data
}
