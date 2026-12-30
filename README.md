# AI School OS (`ai_school_management_saas`)

AI-powered school management SaaS platform built with **React + TypeScript + Vite**, **FastAPI**, **SQLAlchemy**, **PostgreSQL (Supabase)**, and **OpenCV**.

## Features Implemented

### 1. Authentication & Role-Based Access Control (RBAC)
- JWT authentication with bcrypt password hashing (`POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`).
- Roles enforced on the backend: `admin`, `teacher`, and `student`.
- Automatic `401` expired-session handling in Axios (clears Zustand auth store & React Query cache and redirects to `/login`).

### 2. Student Directory (`/students`)
- Admin full CRUD (`POST/GET/PUT/DELETE /students`, `GET /students/available-users`); Teachers read-only (`GET /students`, `GET /students/{id}`).
- Search & class/section filtering, 4-digit roll-number mapping linked to `users.id`, and confirmation modal on delete.

### 3. Exam Management & Admin Approval (`/exams`)
- Create, list, view (modal dialog), edit, delete, and submit exams for approval (`draft` → `pending`).
- One-click **Admin Approval Queue** (`POST /exams/{exam_id}/approve`, `POST /exams/{exam_id}/reject`).
- Teachers can edit/delete only their own `draft`/`rejected` exams; admins oversee all exams.

### 4. Master Answer Key Management (`/exams/:examId/answer-keys`)
- Single-question and bulk CSV entry (`question_number`, `correct_answer`, `marks`, `chapter`, `concept`).
- Supports single options (`A`–`D`) and comma-separated multi-answer keys (e.g. `A,C`).
- Duplicate prevention per exam and positive value validation.
- **Always unlocked** for authorized teachers/admins across all exam statuses (`draft`, `pending`, `approved`, `rejected`).

### 5. OMR Bulk Upload, Preprocessing, Identification & Evaluation (`/omr`)
- **Bulk Upload**: `POST /exams/{exam_id}/omr/bulk-upload` — JPG, JPEG, PNG validation (extension + content-type + magic bytes, ≤ 10 MB per image), atomic DB save with rollback and disk cleanup.
- **OpenCV Preprocessing**: `POST /omr/submissions/{submission_id}/process` — grayscale, Gaussian blur, 4-corner sheet boundary perspective warp (with tilt deskew fallback), and adaptive Gaussian thresholding saved separately under `uploads/omr/processed/`.
- **Bubble Detection → Roll Number → Student Identification**: `POST /omr/submissions/{submission_id}/identify-student` — detects 10-row digit roll-number bubble grid, matches against the `students` table, links `student_id`, and flags blank/multiple/unmatched sheets as `needs_review`.
- **Answer Extraction & Master Key Evaluation**: `POST /omr/submissions/{submission_id}/evaluate` — extracts MCQ bubble selections, compares against `master_answer_keys`, saves `student_answers` and `exam_results`, and displays `✓` / `✕` / `—` question-wise breakdowns.
- **Bulk Controls**: **Process All**, **Identify All**, **Evaluate All**, and **Run All** (`Process → Identify → Evaluate`) with live progress bar.
- **Admin-Only Deletion**: `DELETE /omr/submissions/{submission_id}` with confirmation modal and disk cleanup.

### 6. Exam Intelligence & Learning Gap Analytics (`/exams/:examId/intelligence`)
- **Real-time backend analytics** (`GET /exams/{exam_id}/intelligence`) computed deterministically from `exam_results`, `student_answers`, and `master_answer_keys`:
  - **KPIs**: Students evaluated, average score/percentage, pass rate (`≥ 40%`), highest & lowest scores.
  - **Score Distribution Chart** (`Recharts`): `0–39%`, `40–59%`, `60–79%`, `80–100%`.
  - **Chapter Accuracy Chart** (`Recharts`): color-coded (`< 50%` High gap, `< 75%` Medium, `≥ 75%` Low).
  - **Concept-wise Learning Gaps**: ranked weakest-first with attempt counts and accuracy %.
  - **Question-wise Difficulty**: `Easy` (`≥ 75%`), `Medium` (`45–74.99%`), `Hard` (`< 45%`).
  - **Top Performers & Students Needing Support (`< 50%`)**.
  - **Rule-based Teacher Recommendations** derived directly from the weakest chapter, concept, hardest question, and students below `50%`.

## Tech Stack
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, React Router DOM 7, Zustand, TanStack Query, Axios, Recharts, React Hook Form, Zod, React Toastify, React Loading Skeleton, React Icons.
- **Backend**: FastAPI, SQLAlchemy 2, Psycopg 3, PostgreSQL (Supabase), Pydantic 2, PyJWT, bcrypt, OpenCV (`opencv-python-headless`), NumPy.

## Project Structure
```text
ai-school-management-saas/
├── backend/
│   ├── app/
│   │   ├── core/security.py
│   │   ├── models/          # authmodel, student, exam, master_answer_key, omr_submission, student_answer, exam_result
│   │   ├── schemas/         # authschema, studentschema, examschema, answer_key_schema, omr_schema
│   │   ├── services/        # auth, student, exam, exam_intelligence, answer_key, omr, omr_preprocessor, omr_roll_detector, omr_answer_detector, omr_evaluator
│   │   ├── routers/         # authrouter, studentrouter, exam, answer_key_routes, omr_routes
│   │   ├── config.py
│   │   ├── database.py
│   │   └── main.py
│   ├── scripts/             # idempotent verification & demo seed scripts
│   └── requirements.txt
└── frontend/
    └── src/
        ├── api/             # client, auth, students, exams, answerKeys, omrUpload, examIntelligence
        ├── components/      # Button, FormInput, ErrorAlert, ConfirmDeleteModal, charts/
        ├── pages/           # Landing, Login, Register, Dashboard, Students, Exams, AnswerKeys, OmrUpload, ExamIntelligence
        ├── store/authStore.ts
        └── router.tsx
```

## API Endpoints Overview
| Area | Endpoints |
|------|-----------|
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` |
| Students | `GET/POST /students`, `GET /students/available-users`, `GET/PUT/DELETE /students/{id}` |
| Exams | `GET/POST /exams`, `GET/PUT/DELETE /exams/{id}`, `POST /exams/{id}/submit`, `POST /exams/{id}/approve`, `POST /exams/{id}/reject`, `GET /exams/{id}/intelligence` |
| Master Answer Keys | `POST /exams/{id}/answer-keys`, `POST /exams/{id}/answer-keys/bulk`, `GET /exams/{id}/answer-keys`, `PUT/DELETE /answer-keys/{id}`, `POST /exams/{id}/answer-keys/submit` |
| OMR & Results | `POST /exams/{id}/omr/bulk-upload`, `GET /exams/{id}/omr/submissions`, `GET/DELETE /omr/submissions/{id}`, `POST /omr/submissions/{id}/process`, `POST /omr/submissions/{id}/identify-student`, `POST /omr/submissions/{id}/evaluate`, `GET /omr/submissions/{id}/evaluation`, `GET /exams/{id}/results` |

Interactive API docs are available at `http://localhost:8000/docs`.

## Run Locally

### Backend
```powershell
cd backend
.\venv\Scripts\python.exe -m uvicorn app.main:app --reload
```
Configure `backend/.env` with `DATABASE_URL`, `JWT_SECRET_KEY`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`, and `CORS_ORIGINS` (never commit `.env`).

### Frontend
```powershell
cd frontend
npm install
npm run dev
```
Configure `frontend/.env` with `VITE_API_URL=http://localhost:8000`.

### Demo Login Credentials (Local Testing Only)
- **Admin**: `admin@school.edu` / `admin1234`
- **Teacher**: `teacher@school.edu` / `teacher1234` (also `teacher2@school.edu` / `teacher1234`)
- **Student**: `student@school.edu` / `student1234`

> Remove or disable demo accounts and visible login credentials before production deployment.

## Current Limitations
- OpenCV bubble detection has been verified on synthetically rendered OMR sheets; real-world photographed/scanned sheets (shadows, folds, skewed camera angles) have not yet been tested.
- Uploaded images are stored locally under `backend/uploads/omr/` (consider adding `uploads/` to `backend/.gitignore` or migrating to object storage for production).
- Teacher recommendations are transparent rule-based insights derived from real database scores (no external LLM calls).
- Student-facing personal result portal and overview dashboard real-data chart binding are future enhancements.
