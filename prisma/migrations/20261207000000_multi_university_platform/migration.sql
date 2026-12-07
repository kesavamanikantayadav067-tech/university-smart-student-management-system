-- CreateEnum
CREATE TYPE "UniversityStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED', 'REJECTED', 'DELETED');

-- CreateEnum
CREATE TYPE "GrievanceStatus" AS ENUM ('OPEN', 'UNDER_INVESTIGATION', 'RESOLVED', 'ESCALATED');

-- CreateEnum
CREATE TYPE "AlertSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- AlterEnum
ALTER TYPE "CertificateType" ADD VALUE 'PROVISIONAL_DEGREE';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ExamType" ADD VALUE 'PRACTICAL';
ALTER TYPE "ExamType" ADD VALUE 'EXTERNAL';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "Role" ADD VALUE 'ADMISSION_OFFICER';
ALTER TYPE "Role" ADD VALUE 'RECEPTIONIST';
ALTER TYPE "Role" ADD VALUE 'HR_MANAGER';

-- AlterEnum
ALTER TYPE "StudentStatus" ADD VALUE 'TRANSFERRED';

-- AlterEnum
ALTER TYPE "TicketStatus" ADD VALUE 'CLOSED';

-- DropIndex
DROP INDEX "AuditLog_actorId_action_createdAt_idx";

-- DropIndex
DROP INDEX "Course_code_key";

-- DropIndex
DROP INDEX "Department_code_key";

-- DropIndex
DROP INDEX "Department_name_key";

-- DropIndex
DROP INDEX "FacultyProfile_employeeId_key";

-- DropIndex
DROP INDEX "FacultySchool_code_key";

-- DropIndex
DROP INDEX "FeeInvoice_studentId_status_idx";

-- DropIndex
DROP INDEX "HostelBlock_name_key";

-- DropIndex
DROP INDEX "InstitutionSetting_key_key";

-- DropIndex
DROP INDEX "LectureAttendance_studentId_courseOfferingId_idx";

-- DropIndex
DROP INDEX "LibraryBook_isbn_key";

-- DropIndex
DROP INDEX "NotificationLog_channel_eventType_createdAt_idx";

-- DropIndex
DROP INDEX "Program_code_key";

-- DropIndex
DROP INDEX "Scholarship_code_key";

-- DropIndex
DROP INDEX "Scholarship_name_key";

-- DropIndex
DROP INDEX "Student_apaarAbcId_key";

-- DropIndex
DROP INDEX "Student_rollNumber_key";

-- DropIndex
DROP INDEX "TimetableSlot_roomNumber_dayOfWeek_startTime_key";

-- DropIndex
DROP INDEX "TransportRoute_routeCode_key";

-- AlterTable
ALTER TABLE "AcademicBatch" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "AcademicEvent" ADD COLUMN     "location" TEXT,
ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "AdmissionApplication" ADD COLUMN     "consentGivenAt" TIMESTAMP(3),
ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Announcement" ADD COLUMN     "universityId" TEXT;

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "universityId" TEXT;

-- AlterTable
ALTER TABLE "CertificateRequest" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Course" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "CourseOffering" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Department" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "ExamMark" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "ExamSchedule" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "FacultyProfile" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "FeeInvoice" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "FeeStructure" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "HallTicket" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "HelpdeskTicket" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "HostelBlock" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "InstitutionSetting" DROP COLUMN "key",
ADD COLUMN     "universityId" TEXT NOT NULL,
ALTER COLUMN "institutionName" DROP DEFAULT,
ALTER COLUMN "shortName" DROP DEFAULT,
ALTER COLUMN "address" DROP DEFAULT,
ALTER COLUMN "contactEmail" DROP DEFAULT,
ALTER COLUMN "contactPhone" DROP DEFAULT;

-- AlterTable
ALTER TABLE "LectureAttendance" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "LibraryBook" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "LoginHistory" ADD COLUMN     "universityId" TEXT;

-- AlterTable
ALTER TABLE "NotificationLog" ADD COLUMN     "universityId" TEXT;

-- AlterTable
ALTER TABLE "ParentProfile" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "PaymentOrder" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "PlacementDrive" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Program" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Scholarship" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Section" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Semester" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Student" ADD COLUMN     "consentGivenAt" TIMESTAMP(3),
ADD COLUMN     "erasureRequestedAt" TIMESTAMP(3),
ADD COLUMN     "graduatedAt" TIMESTAMP(3),
ADD COLUMN     "retentionUntil" TIMESTAMP(3),
ADD COLUMN     "transferDetails" TEXT,
ADD COLUMN     "universityId" TEXT NOT NULL,
ADD COLUMN     "withdrawalReason" TEXT;

-- AlterTable
ALTER TABLE "TimetableSlot" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "Transcript" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "TransportRoute" ADD COLUMN     "universityId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "University" ADD COLUMN     "academicYearLabel" TEXT NOT NULL DEFAULT '2026-2027',
ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "approvedById" TEXT,
ADD COLUMN     "city" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "country" TEXT NOT NULL DEFAULT 'India',
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "deletionReason" TEXT,
ADD COLUMN     "email" TEXT NOT NULL,
ADD COLUMN     "faviconUrl" TEXT,
ADD COLUMN     "gradingRulesJson" JSONB,
ADD COLUMN     "headerImageUrl" TEXT,
ADD COLUMN     "logoUrl" TEXT,
ADD COLUMN     "minAttendancePct" INTEGER NOT NULL DEFAULT 75,
ADD COLUMN     "notificationsEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "phone" TEXT NOT NULL,
ADD COLUMN     "primaryColor" TEXT NOT NULL DEFAULT '#1d4ed8',
ADD COLUMN     "razorpayKeyId" TEXT,
ADD COLUMN     "razorpayKeySecret" TEXT,
ADD COLUMN     "rejectedReason" TEXT,
ADD COLUMN     "rolePermissionsJson" JSONB,
ADD COLUMN     "secondaryColor" TEXT NOT NULL DEFAULT '#0f172a',
ADD COLUMN     "slug" TEXT NOT NULL,
ADD COLUMN     "state" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "status" "UniversityStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "stripePublishableKey" TEXT,
ADD COLUMN     "stripeSecretKey" TEXT,
ADD COLUMN     "subscriptionPlan" TEXT NOT NULL DEFAULT 'STANDARD',
ADD COLUMN     "subscriptionStatus" TEXT NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "suspendedReason" TEXT,
ALTER COLUMN "website" SET DEFAULT '',
ALTER COLUMN "accreditation" SET DEFAULT 'UGC Recognized';

-- AlterTable
ALTER TABLE "UploadedFile" ADD COLUMN     "isPublic" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "universityId" TEXT;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "consentGivenAt" TIMESTAMP(3),
ADD COLUMN     "customPermissionsJson" JSONB,
ADD COLUMN     "emailVerificationExp" TIMESTAMP(3),
ADD COLUMN     "emailVerificationToken" TEXT,
ADD COLUMN     "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastLoginIp" TEXT,
ADD COLUMN     "lockedUntil" TIMESTAMP(3),
ADD COLUMN     "privacyPolicyVersion" TEXT,
ADD COLUMN     "universityId" TEXT;

-- CreateTable
CREATE TABLE "PlatformSetting" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL DEFAULT 'DEFAULT',
    "platformName" TEXT NOT NULL DEFAULT 'UNIVERSITY SMART STUDENT MANAGEMENT SYSTEM',
    "shortName" TEXT NOT NULL DEFAULT 'UniSmart SMS',
    "tagline" TEXT NOT NULL DEFAULT 'Enterprise Multi-University Academic & Institutional Operating System',
    "logoUrl" TEXT,
    "faviconUrl" TEXT,
    "primaryColor" TEXT NOT NULL DEFAULT '#2563eb',
    "secondaryColor" TEXT NOT NULL DEFAULT '#0f172a',
    "supportEmail" TEXT NOT NULL DEFAULT 'support@unismart.edu',
    "supportPhone" TEXT NOT NULL DEFAULT '+91-0000-000000',
    "privacyPolicyVersion" TEXT NOT NULL DEFAULT '2026.1',
    "dpdpNoticeText" TEXT NOT NULL DEFAULT 'Personal data is processed strictly for institutional education administration in accordance with the Digital Personal Data Protection Act, 2023.',
    "allowUniversitySignup" BOOLEAN NOT NULL DEFAULT true,
    "maintenanceMode" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SecurityAlert" (
    "id" TEXT NOT NULL,
    "universityId" TEXT,
    "userId" TEXT,
    "email" TEXT,
    "severity" "AlertSeverity" NOT NULL DEFAULT 'MEDIUM',
    "alertType" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "resolvedById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SecurityAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportRequest" (
    "id" TEXT NOT NULL,
    "ticketNumber" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "submittedById" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'TECHNICAL',
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "subject" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "TicketStatus" NOT NULL DEFAULT 'OPEN',
    "resolution" TEXT,
    "resolvedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupportRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupportAccessGrant" (
    "id" TEXT NOT NULL,
    "superAdminId" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "supportTicketNo" TEXT,
    "reason" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportAccessGrant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DataPrivacyRequest" (
    "id" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "requestType" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "notes" TEXT NOT NULL,
    "processedById" TEXT,
    "processedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DataPrivacyRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffProfile" (
    "id" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "departmentName" TEXT NOT NULL DEFAULT 'Administration',
    "designation" TEXT NOT NULL,
    "staffCategory" TEXT NOT NULL DEFAULT 'ADMIN',
    "phone" TEXT NOT NULL,
    "basicSalary" INTEGER NOT NULL DEFAULT 45000,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "joiningDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StaffProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffAttendance" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "status" "AttendanceStatus" NOT NULL DEFAULT 'PRESENT',
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffAttendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffSalaryRecord" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "monthLabel" TEXT NOT NULL,
    "basicPay" INTEGER NOT NULL,
    "allowances" INTEGER NOT NULL,
    "deductions" INTEGER NOT NULL,
    "netSalary" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PAID',
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffSalaryRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentRecordHistory" (
    "id" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "actorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentRecordHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentLeaveRequest" (
    "id" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "leaveType" TEXT NOT NULL DEFAULT 'CASUAL',
    "fromDate" TIMESTAMP(3) NOT NULL,
    "toDate" TIMESTAMP(3) NOT NULL,
    "reason" TEXT NOT NULL,
    "documentRef" TEXT,
    "status" "LeaveStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" TEXT,
    "remarks" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentLeaveRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AlumniProfile" (
    "id" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "graduationYear" INTEGER NOT NULL,
    "degreeAwarded" TEXT NOT NULL,
    "finalCgpa" DOUBLE PRECISION NOT NULL,
    "currentCompany" TEXT,
    "currentRole" TEXT,
    "city" TEXT,
    "linkedInUrl" TEXT,
    "isMentorAvailable" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AlumniProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Grievance" (
    "id" TEXT NOT NULL,
    "universityId" TEXT NOT NULL,
    "grievanceNo" TEXT NOT NULL,
    "studentId" TEXT,
    "submittedById" TEXT,
    "isAnonymous" BOOLEAN NOT NULL DEFAULT false,
    "category" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "status" "GrievanceStatus" NOT NULL DEFAULT 'OPEN',
    "assignedToName" TEXT,
    "resolutionNotes" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Grievance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSetting_key_key" ON "PlatformSetting"("key");

-- CreateIndex
CREATE INDEX "SecurityAlert_universityId_resolved_createdAt_idx" ON "SecurityAlert"("universityId", "resolved", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "SupportRequest_ticketNumber_key" ON "SupportRequest"("ticketNumber");

-- CreateIndex
CREATE INDEX "SupportRequest_universityId_status_createdAt_idx" ON "SupportRequest"("universityId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "SupportAccessGrant_superAdminId_universityId_expiresAt_idx" ON "SupportAccessGrant"("superAdminId", "universityId", "expiresAt");

-- CreateIndex
CREATE INDEX "DataPrivacyRequest_universityId_status_idx" ON "DataPrivacyRequest"("universityId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "StaffProfile_userId_key" ON "StaffProfile"("userId");

-- CreateIndex
CREATE INDEX "StaffProfile_universityId_idx" ON "StaffProfile"("universityId");

-- CreateIndex
CREATE UNIQUE INDEX "StaffProfile_universityId_employeeId_key" ON "StaffProfile"("universityId", "employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "StaffAttendance_staffId_date_key" ON "StaffAttendance"("staffId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "StaffSalaryRecord_staffId_monthLabel_key" ON "StaffSalaryRecord"("staffId", "monthLabel");

-- CreateIndex
CREATE INDEX "StudentRecordHistory_universityId_studentId_createdAt_idx" ON "StudentRecordHistory"("universityId", "studentId", "createdAt");

-- CreateIndex
CREATE INDEX "StudentLeaveRequest_universityId_status_idx" ON "StudentLeaveRequest"("universityId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AlumniProfile_studentId_key" ON "AlumniProfile"("studentId");

-- CreateIndex
CREATE INDEX "AlumniProfile_universityId_graduationYear_idx" ON "AlumniProfile"("universityId", "graduationYear");

-- CreateIndex
CREATE UNIQUE INDEX "Grievance_grievanceNo_key" ON "Grievance"("grievanceNo");

-- CreateIndex
CREATE INDEX "Grievance_universityId_status_idx" ON "Grievance"("universityId", "status");

-- CreateIndex
CREATE INDEX "AcademicBatch_universityId_idx" ON "AcademicBatch"("universityId");

-- CreateIndex
CREATE INDEX "AcademicEvent_universityId_startDate_idx" ON "AcademicEvent"("universityId", "startDate");

-- CreateIndex
CREATE INDEX "AdmissionApplication_universityId_status_idx" ON "AdmissionApplication"("universityId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AdmissionApplication_universityId_email_programId_key" ON "AdmissionApplication"("universityId", "email", "programId");

-- CreateIndex
CREATE INDEX "Announcement_universityId_createdAt_idx" ON "Announcement"("universityId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_universityId_actorId_action_createdAt_idx" ON "AuditLog"("universityId", "actorId", "action", "createdAt");

-- CreateIndex
CREATE INDEX "CertificateRequest_universityId_status_idx" ON "CertificateRequest"("universityId", "status");

-- CreateIndex
CREATE INDEX "Course_universityId_idx" ON "Course"("universityId");

-- CreateIndex
CREATE UNIQUE INDEX "Course_universityId_code_key" ON "Course"("universityId", "code");

-- CreateIndex
CREATE INDEX "CourseOffering_universityId_idx" ON "CourseOffering"("universityId");

-- CreateIndex
CREATE INDEX "Department_universityId_idx" ON "Department"("universityId");

-- CreateIndex
CREATE UNIQUE INDEX "Department_universityId_name_key" ON "Department"("universityId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Department_universityId_code_key" ON "Department"("universityId", "code");

-- CreateIndex
CREATE INDEX "ExamMark_universityId_idx" ON "ExamMark"("universityId");

-- CreateIndex
CREATE INDEX "ExamSchedule_universityId_idx" ON "ExamSchedule"("universityId");

-- CreateIndex
CREATE INDEX "FacultyProfile_universityId_idx" ON "FacultyProfile"("universityId");

-- CreateIndex
CREATE UNIQUE INDEX "FacultyProfile_universityId_employeeId_key" ON "FacultyProfile"("universityId", "employeeId");

-- CreateIndex
CREATE INDEX "FacultySchool_universityId_idx" ON "FacultySchool"("universityId");

-- CreateIndex
CREATE UNIQUE INDEX "FacultySchool_universityId_code_key" ON "FacultySchool"("universityId", "code");

-- CreateIndex
CREATE INDEX "FeeInvoice_universityId_studentId_status_idx" ON "FeeInvoice"("universityId", "studentId", "status");

-- CreateIndex
CREATE INDEX "FeeStructure_universityId_idx" ON "FeeStructure"("universityId");

-- CreateIndex
CREATE INDEX "HallTicket_universityId_idx" ON "HallTicket"("universityId");

-- CreateIndex
CREATE INDEX "HelpdeskTicket_universityId_status_idx" ON "HelpdeskTicket"("universityId", "status");

-- CreateIndex
CREATE INDEX "HostelBlock_universityId_idx" ON "HostelBlock"("universityId");

-- CreateIndex
CREATE UNIQUE INDEX "HostelBlock_universityId_name_key" ON "HostelBlock"("universityId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "InstitutionSetting_universityId_key" ON "InstitutionSetting"("universityId");

-- CreateIndex
CREATE INDEX "LectureAttendance_universityId_studentId_courseOfferingId_idx" ON "LectureAttendance"("universityId", "studentId", "courseOfferingId");

-- CreateIndex
CREATE INDEX "LibraryBook_universityId_idx" ON "LibraryBook"("universityId");

-- CreateIndex
CREATE UNIQUE INDEX "LibraryBook_universityId_isbn_key" ON "LibraryBook"("universityId", "isbn");

-- CreateIndex
CREATE INDEX "LoginHistory_universityId_createdAt_idx" ON "LoginHistory"("universityId", "createdAt");

-- CreateIndex
CREATE INDEX "NotificationLog_universityId_channel_eventType_createdAt_idx" ON "NotificationLog"("universityId", "channel", "eventType", "createdAt");

-- CreateIndex
CREATE INDEX "ParentProfile_universityId_idx" ON "ParentProfile"("universityId");

-- CreateIndex
CREATE INDEX "PaymentOrder_universityId_status_idx" ON "PaymentOrder"("universityId", "status");

-- CreateIndex
CREATE INDEX "PlacementDrive_universityId_status_idx" ON "PlacementDrive"("universityId", "status");

-- CreateIndex
CREATE INDEX "Program_universityId_idx" ON "Program"("universityId");

-- CreateIndex
CREATE UNIQUE INDEX "Program_universityId_code_key" ON "Program"("universityId", "code");

-- CreateIndex
CREATE INDEX "Scholarship_universityId_idx" ON "Scholarship"("universityId");

-- CreateIndex
CREATE UNIQUE INDEX "Scholarship_universityId_code_key" ON "Scholarship"("universityId", "code");

-- CreateIndex
CREATE INDEX "Section_universityId_idx" ON "Section"("universityId");

-- CreateIndex
CREATE INDEX "Semester_universityId_idx" ON "Semester"("universityId");

-- CreateIndex
CREATE INDEX "Student_universityId_status_idx" ON "Student"("universityId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Student_universityId_rollNumber_key" ON "Student"("universityId", "rollNumber");

-- CreateIndex
CREATE UNIQUE INDEX "Student_universityId_apaarAbcId_key" ON "Student"("universityId", "apaarAbcId");

-- CreateIndex
CREATE INDEX "TimetableSlot_universityId_idx" ON "TimetableSlot"("universityId");

-- CreateIndex
CREATE UNIQUE INDEX "TimetableSlot_universityId_roomNumber_dayOfWeek_startTime_key" ON "TimetableSlot"("universityId", "roomNumber", "dayOfWeek", "startTime");

-- CreateIndex
CREATE INDEX "Transcript_universityId_idx" ON "Transcript"("universityId");

-- CreateIndex
CREATE INDEX "TransportRoute_universityId_idx" ON "TransportRoute"("universityId");

-- CreateIndex
CREATE UNIQUE INDEX "TransportRoute_universityId_routeCode_key" ON "TransportRoute"("universityId", "routeCode");

-- CreateIndex
CREATE UNIQUE INDEX "University_slug_key" ON "University"("slug");

-- CreateIndex
CREATE INDEX "University_status_code_idx" ON "University"("status", "code");

-- CreateIndex
CREATE INDEX "UploadedFile_universityId_category_idx" ON "UploadedFile"("universityId", "category");

-- CreateIndex
CREATE INDEX "User_universityId_role_idx" ON "User"("universityId", "role");

-- AddForeignKey
ALTER TABLE "SecurityAlert" ADD CONSTRAINT "SecurityAlert_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportRequest" ADD CONSTRAINT "SupportRequest_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportRequest" ADD CONSTRAINT "SupportRequest_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportAccessGrant" ADD CONSTRAINT "SupportAccessGrant_superAdminId_fkey" FOREIGN KEY ("superAdminId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupportAccessGrant" ADD CONSTRAINT "SupportAccessGrant_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataPrivacyRequest" ADD CONSTRAINT "DataPrivacyRequest_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DataPrivacyRequest" ADD CONSTRAINT "DataPrivacyRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Department" ADD CONSTRAINT "Department_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Program" ADD CONSTRAINT "Program_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AcademicBatch" ADD CONSTRAINT "AcademicBatch_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Semester" ADD CONSTRAINT "Semester_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Section" ADD CONSTRAINT "Section_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseOffering" ADD CONSTRAINT "CourseOffering_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ParentProfile" ADD CONSTRAINT "ParentProfile_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LoginHistory" ADD CONSTRAINT "LoginHistory_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UploadedFile" ADD CONSTRAINT "UploadedFile_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FacultyProfile" ADD CONSTRAINT "FacultyProfile_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffProfile" ADD CONSTRAINT "StaffProfile_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffProfile" ADD CONSTRAINT "StaffProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffAttendance" ADD CONSTRAINT "StaffAttendance_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "StaffProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffSalaryRecord" ADD CONSTRAINT "StaffSalaryRecord_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "StaffProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Student" ADD CONSTRAINT "Student_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentRecordHistory" ADD CONSTRAINT "StudentRecordHistory_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentRecordHistory" ADD CONSTRAINT "StudentRecordHistory_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentLeaveRequest" ADD CONSTRAINT "StudentLeaveRequest_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentLeaveRequest" ADD CONSTRAINT "StudentLeaveRequest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlumniProfile" ADD CONSTRAINT "AlumniProfile_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AlumniProfile" ADD CONSTRAINT "AlumniProfile_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TimetableSlot" ADD CONSTRAINT "TimetableSlot_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LectureAttendance" ADD CONSTRAINT "LectureAttendance_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamSchedule" ADD CONSTRAINT "ExamSchedule_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExamMark" ADD CONSTRAINT "ExamMark_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HallTicket" ADD CONSTRAINT "HallTicket_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transcript" ADD CONSTRAINT "Transcript_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeeStructure" ADD CONSTRAINT "FeeStructure_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Scholarship" ADD CONSTRAINT "Scholarship_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeeInvoice" ADD CONSTRAINT "FeeInvoice_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentOrder" ADD CONSTRAINT "PaymentOrder_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HostelBlock" ADD CONSTRAINT "HostelBlock_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportRoute" ADD CONSTRAINT "TransportRoute_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LibraryBook" ADD CONSTRAINT "LibraryBook_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlacementDrive" ADD CONSTRAINT "PlacementDrive_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CertificateRequest" ADD CONSTRAINT "CertificateRequest_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NotificationLog" ADD CONSTRAINT "NotificationLog_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HelpdeskTicket" ADD CONSTRAINT "HelpdeskTicket_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Grievance" ADD CONSTRAINT "Grievance_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Grievance" ADD CONSTRAINT "Grievance_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdmissionApplication" ADD CONSTRAINT "AdmissionApplication_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AcademicEvent" ADD CONSTRAINT "AcademicEvent_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InstitutionSetting" ADD CONSTRAINT "InstitutionSetting_universityId_fkey" FOREIGN KEY ("universityId") REFERENCES "University"("id") ON DELETE CASCADE ON UPDATE CASCADE;
