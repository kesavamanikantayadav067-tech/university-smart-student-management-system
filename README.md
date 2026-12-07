# UNIVERSITY SMART STUDENT MANAGEMENT SYSTEM

Production-grade, multi-university Student Management System & Higher-Education ERP built with **Next.js 16 App Router**, **TypeScript**, **Tailwind CSS**, **Prisma ORM (`@prisma/client` 6.19.3)**, **Auth.js v5 (`next-auth`)**, and **PostgreSQL**.

---

## Key Architecture & Capabilities

- **Multi-Tenant University Isolation:** Supports unlimited universities on a single shared codebase with strict database-level (`universityId`) and server-side RBAC enforcement (`src/lib/rbac.ts`), isolated data queries, university-scoped unique identifiers, and cross-university access rejection.
- **Platform Setup & University Onboarding:**
  - First-launch Platform Super Admin provisioning via `/setup` (locked automatically once a `SUPER_ADMIN` exists) or environment variables (`SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD`).
  - Self-service University Registration (`/universities/register`) with Super Admin review, approval/rejection, custom branding/theme colors, unique university code, and dedicated university login portal (`/u/[code]/login`).
  - Audited, time-boxed support access grants (`SupportRequest` + `SupportAccessGrant`) so platform engineers only enter a university workspace with institutional consent and full audit trail.
- **16-Role RBAC & Account Security:** `SUPER_ADMIN`, `COLLEGE_ADMIN`, `PRINCIPAL`, `DEPARTMENT_HEAD`, `FACULTY`, `EXAM_CONTROLLER`, `FINANCE_OFFICER`, `ADMISSION_OFFICER`, `LIBRARIAN`, `RECEPTIONIST`, `STUDENT`, `PARENT`, `TRANSPORT_MANAGER`, `HOSTEL_WARDEN`, `HR_MANAGER`, and `PLACEMENT_OFFICER`. Includes bcrypt password hashing, strong password validation, account lockout after repeated failed attempts, suspicious activity logging, password reset tokens, and email OTP verification.
- **Real Media Uploads & Camera Capture:** Validated image/document storage backed by PostgreSQL (`UploadedAsset`) with file magic-byte inspection (`/api/uploads`, `/api/files/[id]`), gallery/camera capture & canvas cropping for university logos and student photographs.
- **End-to-End Academic & Campus Modules:**
  - University Hierarchy (Schools, Departments, Programs, Batches, Semesters, Sections, L-T-P Courses, Course Offerings)
  - Admissions & Merit Pipeline (`/apply`, `/admissions`)
  - Student Lifecycle, Digital ID Cards, Records & Promotion (`/students`)
  - Clash-Free Timetable, Academic Calendar & Lesson Plans (`/timetable`, `/academics`)
  - Lecture Attendance, 75% Shortage Engine, Medical Condonation & Corrections (`/attendance`)
  - LMS Materials, Assignments & Timed Quizzes (`/lms`)
  - Examination Schedules, Marks, GPA/CGPA, Hall Tickets & Transcripts (`/exams`)
  - Fee Structures, Invoices, Ledger, Receipts & Payment Gateway Integration (`/fees`)
  - Hostel, Transport, Library Circulation, Placement Drives, Certificates, Grievances, HR & Staff Operations, Announcements, Delivery Logs, Privacy/DPDP Compliance, and Audit Logs.
- **Tamper-Evident Documents & QR Verification:** Server-side PDF generation (`pdf-lib`) for Fee Receipts, Admit Cards, Official Transcripts, and Certificates with university branding, student photographs, and HMAC-SHA256 QR verification at `/verify/student/[enrollmentNo]` and `/verify/transcript/[transcriptId]`.

---

## Local Setup & Quick Start

### 1. Environment Variables
Copy `.env.example` to `.env` and configure `DATABASE_URL`, `AUTH_SECRET`, and `QR_SIGNING_SECRET`:

```bash
cp .env.example .env
```

Optional external provider keys (leave blank unless configuring live integrations):
- **Payments:** `PAYMENT_GATEWAY_PROVIDER` (`razorpay` or `stripe`), `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` / `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
- **Email / WhatsApp Notifications:** `RESEND_API_KEY`, `EMAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `WHATSAPP_PROVIDER`, `WHATSAPP_CLOUD_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM`
- **AI Assistant (`/api/ai/assistant`):** `GEMINI_API_KEY` (`gemini-2.0-flash`) or `OPENAI_API_KEY` (`gpt-4o-mini`); falls back to deterministic PostgreSQL analytics when unconfigured.

### 2. Start PostgreSQL
Option A — Local embedded PostgreSQL (development without Docker):
```bash
npm run db:local
```
Option B — External / Cloud PostgreSQL (recommended for production: Neon, Supabase, RDS, or Docker):
Set `DATABASE_URL` in `.env`.

### 3. Apply Database Migrations & Bootstrap Platform Settings
```bash
npx prisma migrate deploy
npm run db:seed
```
`prisma/seed.ts` initializes `PlatformSetting` only and does **not** create demo institutions or fake users. Open `/setup` on first run (or set `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` before seeding) to create the initial Super Admin account.

### 4. Run Application
Development:
```bash
npm run dev
```
Production build & start:
```bash
npm run build
npm start
```

---

## Verification & Deployment
- Typecheck: `npx tsc --noEmit`
- Lint: `npm run lint`
- Production Build: `npm run build`
- Cloud Deployment (Vercel): Connect a managed PostgreSQL database (`DATABASE_URL`), configure required secrets (`AUTH_SECRET`, `QR_SIGNING_SECRET`) in Vercel Project Environment Variables, run `npx prisma migrate deploy`, and deploy with `vercel --prod`.
