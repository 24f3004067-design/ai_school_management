import { api } from './client'

export interface SubjectAverageMark {
  subject: string
  averageMarks: number
  targetMarks: number
}

export interface TopicLearningGap {
  topic: string
  gapShare: number
}

export interface ExamPerformancePoint {
  exam: string
  averageScore: number
  passRate: number
}

export interface DashboardAnalyticsData {
  subjectMarks: SubjectAverageMark[]
  learningGaps: TopicLearningGap[]
  examPerformance: ExamPerformancePoint[]
}

export interface DashboardAnalyticsResult {
  data: DashboardAnalyticsData
  isSample: boolean
}

export const dashboardAnalyticsQueryKey = ['dashboard-analytics'] as const

// No analytics endpoint exists in backend/app/routers yet.
// Set this to the backend path (for example '/analytics/dashboard') once implemented.
const ANALYTICS_ENDPOINT: string | null = null

export const SAMPLE_DASHBOARD_ANALYTICS: DashboardAnalyticsData = {
  subjectMarks: [
    { subject: 'Mathematics', averageMarks: 74, targetMarks: 80 },
    { subject: 'Science', averageMarks: 81, targetMarks: 80 },
    { subject: 'English', averageMarks: 78, targetMarks: 75 },
    { subject: 'Social Studies', averageMarks: 72, targetMarks: 75 },
    { subject: 'Computer Sci', averageMarks: 86, targetMarks: 80 },
  ],
  learningGaps: [
    { topic: 'Trigonometry', gapShare: 30 },
    { topic: 'Organic Chemistry', gapShare: 24 },
    { topic: 'Grammar & Syntax', gapShare: 18 },
    { topic: 'Geometry Proofs', gapShare: 16 },
    { topic: 'Data Interpretation', gapShare: 12 },
  ],
  examPerformance: [
    { exam: 'Unit Test 1', averageScore: 68, passRate: 82 },
    { exam: 'Mid-Term', averageScore: 73, passRate: 86 },
    { exam: 'Unit Test 2', averageScore: 76, passRate: 89 },
    { exam: 'Pre-Board', averageScore: 80, passRate: 92 },
    { exam: 'Final Exam', averageScore: 84, passRate: 95 },
  ],
}

export async function fetchDashboardAnalytics(signal?: AbortSignal): Promise<DashboardAnalyticsResult> {
  if (!ANALYTICS_ENDPOINT) {
    return {
      data: SAMPLE_DASHBOARD_ANALYTICS,
      isSample: true,
    }
  }

  const response = await api.get<DashboardAnalyticsData>(ANALYTICS_ENDPOINT, { signal })
  return {
    data: response.data,
    isSample: false,
  }
}
