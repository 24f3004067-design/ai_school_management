import { api } from './client'

// These types mirror backend/app/schemas/answer_key_schema.py

export interface AnswerKeyRecord {
  id: number
  exam_id: number
  question_number: number
  correct_answer: string
  marks: number
  chapter: string | null
  concept: string | null
  created_at: string | null
  updated_at: string | null
}

export interface AnswerKeyCreateRequest {
  question_number: number
  correct_answer: string
  marks: number
  chapter?: string | null
  concept?: string | null
}

export interface AnswerKeyUpdateRequest {
  question_number?: number
  correct_answer?: string
  marks?: number
  chapter?: string | null
  concept?: string | null
}

export interface AnswerKeySubmitResponse {
  exam_id: number
  status: string
  question_count: number
  total_marks: number
}

export const answerKeysQueryKey = (examId: number) => ['answer-keys', examId] as const

// GET /exams/{exam_id}/answer-keys -> AnswerKeyRecord[]
export async function listAnswerKeys(examId: number) {
  const response = await api.get<AnswerKeyRecord[]>(`/exams/${examId}/answer-keys`)
  return response.data
}

// POST /exams/{exam_id}/answer-keys -> 201 AnswerKeyRecord
export async function createAnswerKey(examId: number, data: AnswerKeyCreateRequest) {
  const response = await api.post<AnswerKeyRecord>(`/exams/${examId}/answer-keys`, data)
  return response.data
}

// POST /exams/{exam_id}/answer-keys/bulk -> 201 AnswerKeyRecord[]
export async function createAnswerKeysBulk(examId: number, questions: AnswerKeyCreateRequest[]) {
  const response = await api.post<AnswerKeyRecord[]>(`/exams/${examId}/answer-keys/bulk`, { questions })
  return response.data
}

// PUT /answer-keys/{id} -> AnswerKeyRecord
export async function updateAnswerKey(answerKeyId: number, data: AnswerKeyUpdateRequest) {
  const response = await api.put<AnswerKeyRecord>(`/answer-keys/${answerKeyId}`, data)
  return response.data
}

// DELETE /answer-keys/{id} -> 204
export async function deleteAnswerKey(answerKeyId: number) {
  await api.delete(`/answer-keys/${answerKeyId}`)
}

// POST /exams/{exam_id}/answer-keys/submit -> AnswerKeySubmitResponse
export async function submitAnswerKeys(examId: number) {
  const response = await api.post<AnswerKeySubmitResponse>(`/exams/${examId}/answer-keys/submit`)
  return response.data
}
