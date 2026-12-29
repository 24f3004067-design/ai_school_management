import { api } from './client'

// These types mirror backend/app/schemas/studentschema.py

export interface StudentRecord {
  id: number
  user_id: number
  username: string
  email: string
  roll_number: string
  class_name: string
  section: string | null
  created_at: string | null
  updated_at: string | null
}

export interface AvailableStudentUser {
  id: number
  username: string
  email: string
  role: string
}

export interface StudentCreateRequest {
  user_id: number
  roll_number: string
  class_name: string
  section?: string | null
}

export interface StudentUpdateRequest {
  roll_number: string
  class_name: string
  section?: string | null
}

export const studentsQueryKey = ['students'] as const
export const availableStudentUsersQueryKey = ['available-student-users'] as const

// GET /students -> StudentRecord[] (admin, teacher)
export async function listStudents() {
  const response = await api.get<StudentRecord[]>('/students')
  return response.data
}

// GET /students/{id} -> StudentRecord (admin, teacher)
export async function getStudent(studentId: number) {
  const response = await api.get<StudentRecord>(`/students/${studentId}`)
  return response.data
}

// GET /students/available-users -> AvailableStudentUser[] (admin)
export async function listAvailableStudentUsers() {
  const response = await api.get<AvailableStudentUser[]>('/students/available-users')
  return response.data
}

// POST /students -> 201 StudentRecord (admin)
export async function createStudent(data: StudentCreateRequest) {
  const response = await api.post<StudentRecord>('/students', data)
  return response.data
}

// PUT /students/{id} -> StudentRecord (admin)
export async function updateStudent(studentId: number, data: StudentUpdateRequest) {
  const response = await api.put<StudentRecord>(`/students/${studentId}`, data)
  return response.data
}

// DELETE /students/{id} -> 204 (admin)
export async function deleteStudent(studentId: number) {
  await api.delete(`/students/${studentId}`)
}
