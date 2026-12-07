"use server";

import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { AdmissionStatus, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  ADMISSION_STAFF_ROLES,
  assertTenantAction,
  assertTenantOwnership,
} from "@/lib/rbac";
import { signStudentQr } from "@/lib/crypto";
import { logAudit } from "@/lib/audit";
import { NotificationService } from "@/lib/notifications";

export async function updateAdmissionStatusAction(
  applicationId: string,
  status: AdmissionStatus,
  remarks?: string
) {
  const tenant = await assertTenantAction(ADMISSION_STAFF_ROLES);
  const existing = await prisma.admissionApplication.findUnique({ where: { id: applicationId } });
  if (!existing) throw new Error("Application not found.");
  await assertTenantOwnership(existing.universityId, tenant.universityId, tenant.user, "AdmissionApplication");

  const updated = await prisma.admissionApplication.update({
    where: { id: applicationId },
    data: { status, remarks },
  });

  await NotificationService.sendEmail({
    universityId: tenant.universityId,
    eventType: "ADMISSION_UPDATE",
    recipientName: updated.applicantName,
    recipientEmail: updated.email,
    subject: `Admission Status Update — ${updated.applicationNo}`,
    body: `Your application ${updated.applicationNo} status is now ${status}. ${remarks || ""}`,
    payload: { applicationNo: updated.applicationNo, status },
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "ADMISSION_STATUS_UPDATED",
    entityType: "AdmissionApplication",
    entityId: updated.id,
    details: { applicationNo: updated.applicationNo, status },
  });

  revalidatePath("/admissions");
}

export async function enrollApplicantAction(applicationId: string) {
  const tenant = await assertTenantAction(ADMISSION_STAFF_ROLES);
  const app = await prisma.admissionApplication.findUnique({ where: { id: applicationId } });
  if (!app) throw new Error("Application not found.");
  await assertTenantOwnership(app.universityId, tenant.universityId, tenant.user, "AdmissionApplication.Enroll");
  if (app.status === AdmissionStatus.ENROLLED) throw new Error("Applicant already enrolled.");

  const [program, university, existingUser] = await Promise.all([
    prisma.program.findUnique({
      where: { id: app.programId },
      include: {
        department: true,
        batches: {
          include: {
            semesters: { where: { isCurrent: true }, include: { sections: true } },
          },
        },
      },
    }),
    prisma.university.findUnique({ where: { id: tenant.universityId } }),
    prisma.user.findUnique({ where: { email: app.email.toLowerCase() } }),
  ]);

  if (existingUser) {
    throw new Error(`Duplicate Prevention: User with email ${app.email} already exists.`);
  }

  const batch = program?.batches[0];
  const sem = batch?.semesters[0];
  const sec = sem?.sections[0];
  if (!program || !batch || !sem || !sec) {
    throw new Error("Program has no active batch/semester/section configured for enrollment.");
  }

  const count = await prisma.student.count({ where: { universityId: tenant.universityId } });
  const seq = String(101 + count).padStart(4, "0");
  const year = new Date().getFullYear();
  const uniCode = (university?.code || "UNI").replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const enrollmentNo = `${uniCode}-${year}-${program.department.code}-${seq}`;
  const apaarAbcId = `4920${Date.now().toString().slice(-8)}`;
  const tempPass = `${crypto.randomBytes(8).toString("hex")}A1!`;
  const passwordHash = await bcrypt.hash(tempPass, 12);
  const resetToken = crypto.randomBytes(24).toString("hex");

  const student = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        universityId: tenant.universityId,
        name: app.applicantName,
        email: app.email.toLowerCase(),
        passwordHash,
        role: Role.STUDENT,
        phone: app.phone,
        isActive: true,
        emailVerified: new Date(),
        resetToken,
        resetTokenExp: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        consentGivenAt: app.consentGivenAt ?? new Date(),
        privacyPolicyVersion: "2026.1",
      },
    });

    const created = await tx.student.create({
      data: {
        universityId: tenant.universityId,
        userId: user.id,
        enrollmentNo,
        apaarAbcId,
        rollNumber: `${program.department.code}-${sem.semesterNumber}${seq.slice(-2)}`,
        programId: program.id,
        batchId: batch.id,
        sectionId: sec.id,
        currentSemester: sem.semesterNumber,
        dateOfBirth: app.dateOfBirth,
        gender: app.gender,
        bloodGroup: "O+",
        categoryQuota: app.categoryQuota,
        address: "Registered Student Address",
        phone: app.phone,
        guardianName: app.guardianName,
        guardianPhone: app.guardianPhone,
        guardianEmail: app.guardianEmail,
        consentGivenAt: app.consentGivenAt ?? new Date(),
        docsVerified: { marksheet10th: true, marksheet12th: true, idProof: true, transferCert: false, photo: false },
        qrSignature: signStudentQr(enrollmentNo, apaarAbcId),
        previousAcademicRecords: { previousSchool: app.previousSchool, scorePct: app.previousScorePct },
      },
    });

    await tx.studentRecordHistory.create({
      data: {
        universityId: tenant.universityId,
        studentId: created.id,
        eventType: "ADMITTED",
        summary: `Enrolled from application ${app.applicationNo} as ${enrollmentNo}`,
        actorId: tenant.user.id,
      },
    });

    await tx.admissionApplication.update({
      where: { id: app.id },
      data: { status: AdmissionStatus.ENROLLED, admissionFeePaid: true, remarks: `Enrolled as ${enrollmentNo}` },
    });

    return created;
  });

  await NotificationService.sendEmail({
    universityId: tenant.universityId,
    eventType: "STUDENT_ENROLLED",
    recipientName: app.applicantName,
    recipientEmail: app.email.toLowerCase(),
    subject: `Enrolled at ${university?.shortName || "University"} — ${enrollmentNo}`,
    body: `Enrollment No: ${enrollmentNo}. Set your portal password using /reset-password?token=${resetToken}`,
    payload: { enrollmentNo },
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "APPLICANT_ENROLLED",
    entityType: "Student",
    entityId: student.id,
    details: { applicationNo: app.applicationNo, enrollmentNo },
  });

  revalidatePath("/admissions");
  revalidatePath("/students");
  return { studentId: student.id, enrollmentNo };
}
