import { api } from './client'

// These types mirror backend/app/schemas/omr_schema.py

export interface OMRSubmissionItem {
  id: number
  filename: string
  status: string
}

export interface OMRBulkUploadResponse {
  message: string
  uploaded_count: number
  submissions: OMRSubmissionItem[]
}

export interface OMRSubmissionRecord {
  id: number
  exam_id: number
  student_id: number | null
  uploaded_by: number
  image_path: string
  status: string
  created_at: string | null
}

export interface OMRProcessResponse {
  submission_id: number
  exam_id: number
  status: string
  original_image_path: string
  processed_image_path: string
  boundary_detected: boolean
  alignment_method: string
  rotation_angle: number
  image_width: number
  image_height: number
  message: string
}

export interface IdentifiedStudentInfo {
  id: number
  user_id: number
  username: string
  email: string
  roll_number: string
  class_name: string
  section: string | null
}

export interface RollColumnDetail {
  position: number
  detected_digit: string | null
  status: string
  filled_options: string[]
  uncertain_options: string[]
}

export interface OMRIdentifyStudentResponse {
  submission_id: number
  exam_id: number
  status: string
  processed_image_path: string
  bubbles_detected: number
  digit_columns: number
  detected_roll_number: string | null
  student_identified: boolean
  student: IdentifiedStudentInfo | null
  column_details: RollColumnDetail[]
  issues: string[]
  message: string
}

export interface EvaluatedAnswerItem {
  answer_key_id: number
  question_number: number
  selected_answer: string | null
  correct_answer: string
  is_correct: boolean | null
  result_symbol: string
  marks_obtained: number
  max_marks: number
  chapter: string | null
  concept: string | null
}

export interface OMREvaluationResponse {
  submission_id: number
  exam_id: number
  student_id: number | null
  student: IdentifiedStudentInfo | null
  status: string
  exam_result_saved: boolean
  total_questions: number
  correct_count: number
  incorrect_count: number
  unanswered_count: number
  total_marks: number
  max_marks: number
  percentage: number
  issues: string[]
  answers: EvaluatedAnswerItem[]
  message: string
}

export interface ExamResultRow {
  id: number
  exam_id: number
  student_id: number
  roll_number: string
  username: string
  email: string
  class_name: string
  section: string | null
  total_marks: number
  percentage: number
  status: string
  updated_at: string | null
}

export const omrSubmissionsQueryKey = (examId: number) => ['omr-submissions', examId] as const
export const examResultsQueryKey = (examId: number) => ['exam-results', examId] as const

// POST /exams/{exam_id}/omr/bulk-upload -> 201 OMRBulkUploadResponse
export async function bulkUploadOmrSheets(examId: number, files: File[]) {
  const formData = new FormData()
  for (const file of files) {
    formData.append('files', file)
  }
  const response = await api.post<OMRBulkUploadResponse>(
    `/exams/${examId}/omr/bulk-upload`,
    formData,
    { headers: { 'Content-Type': 'multipart/form-data' } },
  )
  return response.data
}

// GET /exams/{exam_id}/omr/submissions -> OMRSubmissionRecord[]
export async function listExamSubmissions(examId: number) {
  const response = await api.get<OMRSubmissionRecord[]>(`/exams/${examId}/omr/submissions`)
  return response.data
}

// GET /omr/submissions/{submission_id} -> OMRSubmissionRecord
export async function getOmrSubmission(submissionId: number) {
  const response = await api.get<OMRSubmissionRecord>(`/omr/submissions/${submissionId}`)
  return response.data
}

// POST /omr/submissions/{submission_id}/process -> OMRProcessResponse
export async function processOmrSubmission(submissionId: number) {
  const response = await api.post<OMRProcessResponse>(`/omr/submissions/${submissionId}/process`)
  return response.data
}

// POST /omr/submissions/{submission_id}/identify-student -> OMRIdentifyStudentResponse
export async function identifyStudentFromOmr(submissionId: number) {
  const response = await api.post<OMRIdentifyStudentResponse>(
    `/omr/submissions/${submissionId}/identify-student`,
  )
  return response.data
}

// POST /omr/submissions/{submission_id}/evaluate -> OMREvaluationResponse
export async function evaluateOmrSubmission(submissionId: number) {
  const response = await api.post<OMREvaluationResponse>(
    `/omr/submissions/${submissionId}/evaluate`,
  )
  return response.data
}

// GET /omr/submissions/{submission_id}/evaluation -> OMREvaluationResponse
export async function getSubmissionEvaluation(submissionId: number) {
  const response = await api.get<OMREvaluationResponse>(
    `/omr/submissions/${submissionId}/evaluation`,
  )
  return response.data
}

// GET /exams/{exam_id}/results -> ExamResultRow[]
export async function listExamResults(examId: number) {
  const response = await api.get<ExamResultRow[]>(`/exams/${examId}/results`)
  return response.data
}

// DELETE /omr/submissions/{submission_id} -> 204 (admin only)
export async function deleteOmrSubmission(submissionId: number) {
  await api.delete(`/omr/submissions/${submissionId}`)
}
