# Vanguard University ERP & Student Management System

Production-ready, full-stack Higher-Education Enterprise Resource Planning (ERP) & Student Management System built with Next.js App Router, TypeScript, Tailwind CSS, Prisma ORM, and PostgreSQL.

## Quick Start

### 1. Start PostgreSQL
Option A — Docker:
```bash
docker compose up -d
```
Option B — Local Embedded PostgreSQL (no Docker required):
```bash
npm run db:local
```

### 2. Environment, Migrations & Seed
```bash
cp .env.example .env
npx prisma migrate deploy
npm run db:seed
```

### 3. Run Development or Production Server
```bash
npm run dev
# or
npm run build && npm start
```

## 5-Tier RBAC Demo Accounts (Password: `Password123!`)
- **Super Admin / Registrar:** `registrar@vanguard.edu.in`
- **HOD / Faculty (CSE):** `hod.cse@vanguard.edu.in`
- **Accounts & Finance Officer:** `finance@vanguard.edu.in`
- **Placement & Campus Ops:** `placement@vanguard.edu.in`
- **Student (Good Standing):** `student1@vanguard.edu.in`
- **Student (Detention Risk & Overdue Fees):** `student2@vanguard.edu.in`

## Key Production Features
- **University Hierarchy:** University → Schools → Departments → Programs → Batches → Semesters → Sections → Credit Courses (L-T-P)
- **Cryptographic Payments:** Razorpay Checkout + Stripe-compatible adapter, server-side paise order creation, `crypto.timingSafeEqual` HMAC-SHA256 verification, and idempotent `/api/webhooks/payments`
- **Multi-Channel Messaging Engine:** Event-driven `NotificationService` (Resend/SMTP with PDF attachments + Meta WhatsApp Cloud/Twilio) with a built-in **Notification Sandbox & Delivery Logs Console** (`/notifications`)
- **Tamper-Evident QR Verification:** Public endpoints `/verify/student/[enrollmentNo]` and `/verify/transcript/[transcriptId]`
- **PDF Document Generation:** Server-side PDFs (`pdf-lib`) for Fee Receipts, Admit Cards, Official Transcripts, and Certificates
