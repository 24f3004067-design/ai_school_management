import { api } from './client'

// These types mirror backend/app/schemas/examschema.py

export type ExamStatus = 'draft' | 'pending' | 'approved' | 'rejected'

export interface ExamRecord {
  id: number
  title: string
  subject: string
  class_name: string
  created_by: number
  approved_by: number | null
  status: ExamStatus
  created_at: string | null
  updated_at: string | null
}

export interface ExamCreateRequest {
  title: string
  subject: string
  class_name: string
}

export interface ExamUpdateRequest {
  title?: string
  subject?: string
  class_name?: string
}

export const examsQueryKey = ['exams'] as const

// GET /exams -> ExamRecord[] (admin sees all, teacher sees own)
export async function listExams() {
  const response = await api.get<ExamRecord[]>('/exams')
  return response.data
}

// GET /exams/{exam_id} -> ExamRecord
export async function getExam(examId: number) {
  const response = await api.get<ExamRecord>(`/exams/${examId}`)
  return response.data
}

// POST /exams -> 201 ExamRecord
export async function createExam(data: ExamCreateRequest) {
  const response = await api.post<ExamRecord>('/exams', data)
  return response.data
}

// PUT /exams/{exam_id} -> ExamRecord (draft or rejected only)
export async function updateExam(examId: number, data: ExamUpdateRequest) {
  const response = await api.put<ExamRecord>(`/exams/${examId}`, data)
  return response.data
}

// DELETE /exams/{exam_id} -> 204
export async function deleteExam(examId: number) {
  await api.delete(`/exams/${examId}`)
}

// POST /exams/{exam_id}/submit -> ExamRecord (draft or rejected -> pending)
export async function submitExam(examId: number) {
  const response = await api.post<ExamRecord>(`/exams/${examId}/submit`)
  return response.data
}

// POST /exams/{exam_id}/approve -> ExamRecord (admin only: pending -> approved)
export async function approveExam(examId: number) {
  const response = await api.post<ExamRecord>(`/exams/${examId}/approve`)
  return response.data
}

// POST /exams/{exam_id}/reject -> ExamRecord (admin only: pending -> rejected)
export async function rejectExam(examId: number) {
  const response = await api.post<ExamRecord>(`/exams/${examId}/reject`)
  return response.data
}
