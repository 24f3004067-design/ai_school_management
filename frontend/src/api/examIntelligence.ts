import { api } from './client'

// These types mirror ExamIntelligenceResponse in backend/app/schemas/examschema.py

export interface ScoreBucket {
  range: string
  count: number
}

export interface ChapterGapItem {
  chapter: string
  questions_count: number
  correct_count: number
  total_attempts: number
  accuracy_percentage: number
  gap_level: string
}

export interface ConceptGapItem {
  concept: string
  chapter: string
  questions_count: number
  correct_count: number
  total_attempts: number
  accuracy_percentage: number
  gap_level: string
}

export interface QuestionAnalyticsItem {
  question_number: number
  correct_answer: string
  chapter: string
  concept: string
  marks: number
  attempts: number
  correct_count: number
  incorrect_count: number
  unanswered_count: number
  accuracy_percentage: number
  difficulty: string
}

export interface StudentPerformanceItem {
  student_id: number
  roll_number: string
  username: string
  email: string
  total_marks: number
  max_marks: number
  percentage: number
}

export interface ExamIntelligenceResponse {
  exam_id: number
  exam_title: string
  subject: string
  class_name: string
  exam_status: string
  question_count: number
  total_students_evaluated: number
  max_marks: number
  average_marks: number
  average_percentage: number
  highest_marks: number
  lowest_marks: number
  pass_count: number
  fail_count: number
  pass_rate: number
  score_distribution: ScoreBucket[]
  chapter_gaps: ChapterGapItem[]
  concept_gaps: ConceptGapItem[]
  question_analytics: QuestionAnalyticsItem[]
  top_performers: StudentPerformanceItem[]
  needs_support: StudentPerformanceItem[]
  recommendations: string[]
}

export const examIntelligenceQueryKey = (examId: number) =>
  ['exam-intelligence', examId] as const

// GET /exams/{exam_id}/intelligence -> ExamIntelligenceResponse
export async function getExamIntelligence(examId: number) {
  const response = await api.get<ExamIntelligenceResponse>(
    `/exams/${examId}/intelligence`,
  )
  return response.data
}
