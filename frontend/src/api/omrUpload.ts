import { api } from './client'

// These types mirror backend/app/schemas/omr_schema.py

export interface OMRSubmissionItem {
  id: number
  exam_id: number
  uploaded_by: number
  filename: string
  image_path: string
  status: string
}

export interface OMRBulkUploadResponse {
  exam_id: number
  uploaded_count: number
  submissions: OMRSubmissionItem[]
}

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
