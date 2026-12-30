import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Form, Link, useNavigation } from 'react-router-dom'
import Skeleton from 'react-loading-skeleton'
import { toast } from 'react-toastify'
import {
  LuChartColumn,
  LuClipboardList,
  LuGraduationCap,
  LuLogOut,
  LuPencil,
  LuPlus,
  LuScanLine,
  LuSearch,
  LuShieldAlert,
  LuTrash2,
  LuUsers,
  LuX,
} from 'react-icons/lu'
import { currentUserQueryKey, getCurrentUser } from '@/api/auth'
import { getErrorMessage } from '@/api/client'
import {
  availableStudentUsersQueryKey,
  createStudent,
  deleteStudent,
  listAvailableStudentUsers,
  listStudents,
  studentsQueryKey,
  updateStudent,
  type StudentRecord,
} from '@/api/students'
import { Button } from '@/components/Button'
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal'
import { ErrorAlert } from '@/components/ErrorAlert'
import { FormInput } from '@/components/FormInput'

export function StudentsPage() {
  const queryClient = useQueryClient()
  const navigation = useNavigation()
  const isLoggingOut = navigation.state !== 'idle' && navigation.formAction === '/logout'

  const [search, setSearch] = useState('')
  const [classFilter, setClassFilter] = useState('ALL')

  // Add student state (admin only)
  const [showAddForm, setShowAddForm] = useState(false)
  const [newUserId, setNewUserId] = useState('')
  const [newRollNumber, setNewRollNumber] = useState('')
  const [newClassName, setNewClassName] = useState('Grade 10')
  const [newSection, setNewSection] = useState('A')

  // Edit student state (admin only)
  const [editing, setEditing] = useState<StudentRecord | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<StudentRecord | null>(null)
  const [editRollNumber, setEditRollNumber] = useState('')
  const [editClassName, setEditClassName] = useState('')
  const [editSection, setEditSection] = useState('')

  const meQuery = useQuery({
    queryKey: currentUserQueryKey,
    queryFn: getCurrentUser,
  })
  const role = meQuery.data?.role?.toLowerCase() ?? ''
  const isAdmin = role === 'admin'
  const canViewStudents = role === 'admin' || role === 'teacher'

  const studentsQuery = useQuery({
    queryKey: studentsQueryKey,
    queryFn: listStudents,
    enabled: canViewStudents,
  })

  const availableUsersQuery = useQuery({
    queryKey: availableStudentUsersQueryKey,
    queryFn: listAvailableStudentUsers,
    enabled: isAdmin && showAddForm,
  })

  const createMutation = useMutation({
    mutationFn: () =>
      createStudent({
        user_id: Number(newUserId),
        roll_number: newRollNumber.trim(),
        class_name: newClassName.trim(),
        section: newSection.trim() || null,
      }),
    onSuccess: (created) => {
      toast.success(`Added student ${created.username} (Roll ${created.roll_number}).`)
      setNewUserId('')
      setNewRollNumber('')
      setShowAddForm(false)
      queryClient.invalidateQueries({ queryKey: studentsQueryKey })
      queryClient.invalidateQueries({ queryKey: availableStudentUsersQueryKey })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const updateMutation = useMutation({
    mutationFn: () =>
      updateStudent(editing!.id, {
        roll_number: editRollNumber.trim(),
        class_name: editClassName.trim(),
        section: editSection.trim() || null,
      }),
    onSuccess: (updated) => {
      toast.success(`Updated student ${updated.username}.`)
      setEditing(null)
      queryClient.invalidateQueries({ queryKey: studentsQueryKey })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  const deleteMutation = useMutation({
    mutationFn: (studentId: number) => deleteStudent(studentId),
    onSuccess: () => {
      toast.success('Student record deleted.')
      setDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: studentsQueryKey })
      queryClient.invalidateQueries({ queryKey: availableStudentUsersQueryKey })
    },
    onError: (err) => toast.error(getErrorMessage(err)),
  })

  function openEdit(student: StudentRecord) {
    setEditing(student)
    setEditRollNumber(student.roll_number)
    setEditClassName(student.class_name)
    setEditSection(student.section ?? '')
  }

  function handleDelete(student: StudentRecord) {
    setDeleteTarget(student)
  }

  const allStudents = studentsQuery.data ?? []
  const classOptions = Array.from(
    new Set(allStudents.map((s) => (s.section ? `${s.class_name} - ${s.section}` : s.class_name))),
  ).sort()

  const queryText = search.trim().toLowerCase()
  const filteredStudents = allStudents.filter((s) => {
    const label = s.section ? `${s.class_name} - ${s.section}` : s.class_name
    if (classFilter !== 'ALL' && label !== classFilter) return false
    if (!queryText) return true
    return (
      s.username.toLowerCase().includes(queryText) ||
      s.email.toLowerCase().includes(queryText) ||
      s.roll_number.toLowerCase().includes(queryText) ||
      s.class_name.toLowerCase().includes(queryText) ||
      (s.section ?? '').toLowerCase().includes(queryText)
    )
  })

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
            className="inline-flex shrink-0 items-center gap-3 rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white"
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
            className="inline-flex shrink-0 items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-900 hover:text-white"
          >
            <LuScanLine className="h-4 w-4" />
            OMR evaluation
          </Link>
        </nav>
      </aside>

      <div className="min-w-0 flex-1 lg:ml-64">
        <header className="border-b border-slate-200 bg-white">
          <div className="flex items-center justify-between px-4 py-3 sm:px-6">
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium text-slate-500">Student Directory</p>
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
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-blue-700">Students</p>
              <h1 className="mt-1 text-2xl font-bold text-slate-900">Student Records</h1>
              <p className="mt-1 text-sm text-slate-600">
                Connected directly to the FastAPI <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">/students</code> endpoints.
              </p>
            </div>
            {isAdmin && (
              <Button
                onClick={() => {
                  setEditing(null)
                  setShowAddForm((prev) => !prev)
                }}
              >
                {showAddForm ? <LuX className="h-4 w-4" /> : <LuPlus className="h-4 w-4" />}
                {showAddForm ? 'Close form' : 'Add student'}
              </Button>
            )}
          </div>

          {meQuery.isPending && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <Skeleton count={4} />
            </div>
          )}

          {meQuery.isError && <ErrorAlert message={getErrorMessage(meQuery.error)} />}

          {meQuery.isSuccess && !canViewStudents && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
              <div className="flex items-start gap-3">
                <LuShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <h2 className="font-semibold">Admin or teacher access required</h2>
                  <p className="mt-1">
                    Your account role is <span className="font-semibold">{role || 'student'}</span>. Only teachers and
                    administrators can view student directory records.
                  </p>
                </div>
              </div>
            </section>
          )}

          {isAdmin && showAddForm && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="font-semibold text-slate-900">Add student record</h2>
              {availableUsersQuery.isError && (
                <div className="mt-3">
                  <ErrorAlert message={getErrorMessage(availableUsersQuery.error)} />
                </div>
              )}
              <form
                className="mt-4 grid gap-4 md:grid-cols-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  createMutation.mutate()
                }}
              >
                <div className="space-y-1.5 md:col-span-2">
                  <label htmlFor="student-user-id" className="block text-sm font-medium text-slate-700">
                    Student user account
                  </label>
                  <select
                    id="student-user-id"
                    required
                    value={newUserId}
                    onChange={(e) => {
                      const val = e.target.value
                      setNewUserId(val)
                      if (val) setNewRollNumber(val.padStart(4, '0'))
                    }}
                    className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">
                      {availableUsersQuery.isPending ? 'Loading available users...' : 'Select a student user...'}
                    </option>
                    {availableUsersQuery.data?.map((u) => (
                      <option key={u.id} value={u.id}>
                        #{u.id} — {u.username} ({u.email})
                      </option>
                    ))}
                  </select>
                </div>
                <FormInput
                  label="Roll number"
                  placeholder="0019"
                  value={newRollNumber}
                  onChange={(e) => setNewRollNumber(e.target.value)}
                  maxLength={50}
                  required
                />
                <FormInput
                  label="Class name"
                  placeholder="Grade 10"
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  maxLength={30}
                  required
                />
                <FormInput
                  label="Section"
                  placeholder="A"
                  value={newSection}
                  onChange={(e) => setNewSection(e.target.value)}
                  maxLength={20}
                />
                <div className="flex items-end gap-2 md:col-span-3">
                  <Button type="submit" isLoading={createMutation.isPending} disabled={!newUserId}>
                    Save student
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setShowAddForm(false)}>
                    Cancel
                  </Button>
                </div>
              </form>
            </section>
          )}

          {isAdmin && editing && (
            <section className="rounded-2xl border border-blue-200 bg-blue-50/60 p-6">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-slate-900">
                  Edit student — {editing.username} ({editing.email})
                </h2>
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-slate-800"
                  aria-label="Close edit form"
                >
                  <LuX className="h-4 w-4" />
                </button>
              </div>
              <form
                className="mt-4 grid gap-4 md:grid-cols-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  updateMutation.mutate()
                }}
              >
                <FormInput
                  label="Roll number"
                  value={editRollNumber}
                  onChange={(e) => setEditRollNumber(e.target.value)}
                  maxLength={50}
                  required
                />
                <FormInput
                  label="Class name"
                  value={editClassName}
                  onChange={(e) => setEditClassName(e.target.value)}
                  maxLength={30}
                  required
                />
                <FormInput
                  label="Section"
                  value={editSection}
                  onChange={(e) => setEditSection(e.target.value)}
                  maxLength={20}
                />
                <div className="flex items-end gap-2">
                  <Button type="submit" isLoading={updateMutation.isPending}>
                    Update
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setEditing(null)}>
                    Cancel
                  </Button>
                </div>
              </form>
            </section>
          )}

          {canViewStudents && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <StatCard label="Total students" value={allStudents.length} />
                <StatCard label="Classes / sections" value={classOptions.length} />
                <StatCard label="Showing" value={filteredStudents.length} />
              </div>

              <section className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <LuSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search by roll, name, email, or class..."
                      className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <select
                    aria-label="Filter by class"
                    value={classFilter}
                    onChange={(e) => setClassFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="ALL">All classes</option>
                    {classOptions.map((label) => (
                      <option key={label} value={label}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mt-5">
                  {studentsQuery.isPending && <Skeleton count={5} height={40} />}

                  {studentsQuery.isError && (
                    <div className="space-y-3">
                      <ErrorAlert message={getErrorMessage(studentsQuery.error)} />
                      <Button
                        variant="outline"
                        onClick={() => studentsQuery.refetch()}
                        isLoading={studentsQuery.isFetching}
                      >
                        Retry
                      </Button>
                    </div>
                  )}

                  {studentsQuery.isSuccess && filteredStudents.length === 0 && (
                    <p className="py-8 text-center text-sm text-slate-500">
                      {allStudents.length === 0 ? 'No students found yet.' : 'No students match your search filter.'}
                    </p>
                  )}

                  {studentsQuery.isSuccess && filteredStudents.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-slate-200 text-sm">
                        <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                          <tr>
                            <th className="px-3 py-2.5">Roll No.</th>
                            <th className="px-3 py-2.5">Name</th>
                            <th className="px-3 py-2.5">Email</th>
                            <th className="px-3 py-2.5">Class</th>
                            <th className="px-3 py-2.5">Section</th>
                            <th className="px-3 py-2.5">User ID</th>
                            {isAdmin && <th className="px-3 py-2.5 text-right">Actions</th>}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 bg-white">
                          {filteredStudents.map((student) => (
                            <tr key={student.id} className="hover:bg-slate-50/70">
                              <td className="px-3 py-3 font-mono font-semibold text-blue-700">
                                {student.roll_number}
                              </td>
                              <td className="px-3 py-3 font-medium text-slate-900">{student.username}</td>
                              <td className="px-3 py-3 text-slate-600">{student.email}</td>
                              <td className="px-3 py-3 text-slate-700">{student.class_name}</td>
                              <td className="px-3 py-3 text-slate-700">{student.section ?? '—'}</td>
                              <td className="px-3 py-3 font-mono text-slate-500">#{student.user_id}</td>
                              {isAdmin && (
                                <td className="px-3 py-3 text-right">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setShowAddForm(false)
                                        openEdit(student)
                                      }}
                                      className="rounded-lg p-1.5 text-slate-600 hover:bg-blue-50 hover:text-blue-700"
                                      aria-label={`Edit ${student.username}`}
                                    >
                                      <LuPencil className="h-4 w-4" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDelete(student)}
                                      disabled={deleteMutation.isPending}
                                      className="rounded-lg p-1.5 text-slate-600 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                                      aria-label={`Delete ${student.username}`}
                                    >
                                      <LuTrash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            </>
          )}
        </main>
      </div>

      <ConfirmDeleteModal
        open={deleteTarget !== null}
        title="Delete student record?"
        message={
          deleteTarget
            ? `Remove student "${deleteTarget.username}" (Roll ${deleteTarget.roll_number}) from the students directory?`
            : ''
        }
        isLoading={deleteMutation.isPending}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id)
        }}
      />
    </div>
  )
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
    </div>
  )
}
