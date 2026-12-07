"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { AdmissionStatus, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertRoleAction, EXECUTIVE_ADMIN_ROLES } from "@/lib/rbac";
import { signStudentQr } from "@/lib/crypto";
import { logAudit } from "@/lib/audit";
import { NotificationService } from "@/lib/notifications";

export async function updateAdmissionStatusAction(
  applicationId: string,
  status: AdmissionStatus,
  remarks?: string
) {
  const actor = await assertRoleAction(EXECUTIVE_ADMIN_ROLES);
  const updated = await prisma.admissionApplication.update({
    where: { id: applicationId },
    data: { status, remarks },
  });

  await NotificationService.sendEmail({
    eventType: "ADMISSION_UPDATE",
    recipientName: updated.applicantName,
    recipientEmail: updated.email,
    subject: `Admission Status Update — ${updated.applicationNo}`,
    body: `Your application ${updated.applicationNo} status is now ${status}. ${remarks || ""}`,
    payload: { applicationNo: updated.applicationNo, status },
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "ADMISSION_STATUS_UPDATED",
    entityType: "AdmissionApplication",
    entityId: updated.id,
    details: { applicationNo: updated.applicationNo, status },
  });

  revalidatePath("/admissions");
}

export async function enrollApplicantAction(applicationId: string) {
  const actor = await assertRoleAction(EXECUTIVE_ADMIN_ROLES);
  const app = await prisma.admissionApplication.findUnique({ where: { id: applicationId } });
  if (!app) throw new Error("Application not found.");
  if (app.status === AdmissionStatus.ENROLLED) throw new Error("Applicant already enrolled.");

  const program = await prisma.program.findUnique({
    where: { id: app.programId },
    include: {
      department: true,
      batches: {
        include: {
          semesters: { where: { isCurrent: true }, include: { sections: true } },
        },
      },
    },
  });

  const batch = program?.batches[0];
  const sem = batch?.semesters[0];
  const sec = sem?.sections[0];
  if (!program || !batch || !sem || !sec) {
    throw new Error("Program has no active batch/section for enrollment.");
  }

  const count = await prisma.student.count();
  const seq = String(101 + count).padStart(4, "0");
  const enrollmentNo = `UNI-2026-${program.department.code}-${seq}`;
  const apaarAbcId = `4920${Date.now().toString().slice(-8)}`;
  const passwordHash = await bcrypt.hash("Password123!", 10);

  const student = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: app.applicantName,
        email: app.email.toLowerCase(),
        passwordHash,
        role: Role.STUDENT,
        phone: app.phone,
        emailVerified: new Date(),
      },
    });

    const created = await tx.student.create({
      data: {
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
        address: "Campus Residency",
        phone: app.phone,
        guardianName: app.guardianName,
        guardianPhone: app.guardianPhone,
        guardianEmail: app.guardianEmail,
        docsVerified: { marksheet10th: true, marksheet12th: true, idProof: true, transferCert: true, photo: true },
        qrSignature: signStudentQr(enrollmentNo, apaarAbcId),
        previousAcademicRecords: { previousSchool: app.previousSchool, scorePct: app.previousScorePct },
      },
    });

    await tx.admissionApplication.update({
      where: { id: app.id },
      data: { status: AdmissionStatus.ENROLLED, admissionFeePaid: true, remarks: `Enrolled as ${enrollmentNo}` },
    });

    return created;
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "APPLICANT_ENROLLED",
    entityType: "Student",
    entityId: student.id,
    details: { applicationNo: app.applicationNo, enrollmentNo },
  });

  revalidatePath("/admissions");
  revalidatePath("/students");
  return { studentId: student.id, enrollmentNo };
}
