"use server";

import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CategoryQuota, Role, StudentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  ADMISSION_STAFF_ROLES,
  assertTenantAction,
  assertTenantOwnership,
} from "@/lib/rbac";
import { signStudentQr } from "@/lib/crypto";
import { logAudit } from "@/lib/audit";
import { validateStrongPassword } from "@/lib/security";
import { NotificationService } from "@/lib/notifications";

const admissionSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  password: z.string().optional(),
  dateOfBirth: z.string().min(4),
  gender: z.string().min(1),
  bloodGroup: z.string().min(1),
  categoryQuota: z.nativeEnum(CategoryQuota),
  address: z.string().min(4),
  apaarAbcId: z.string().min(10).max(16),
  programId: z.string().min(1),
  batchId: z.string().min(1),
  sectionId: z.string().min(1),
  guardianName: z.string().min(2),
  guardianRelation: z.string().min(2),
  guardianPhone: z.string().min(8),
  guardianEmail: z.string().email(),
  photoUrl: z.string().optional(),
  marksheet10th: z.boolean().default(true),
  marksheet12th: z.boolean().default(true),
  idProof: z.boolean().default(true),
  transferCert: z.boolean().default(false),
  photo: z.boolean().default(true),
});

export async function registerStudentAction(input: z.infer<typeof admissionSchema>) {
  const tenant = await assertTenantAction(ADMISSION_STAFF_ROLES);
  const parsed = admissionSchema.parse(input);

  const normalizedEmail = parsed.email.toLowerCase().trim();
  const [existingEmail, existingApaar, university] = await Promise.all([
    prisma.user.findUnique({ where: { email: normalizedEmail } }),
    prisma.student.findFirst({
      where: { universityId: tenant.universityId, apaarAbcId: parsed.apaarAbcId.trim() },
    }),
    prisma.university.findUnique({ where: { id: tenant.universityId } }),
  ]);

  if (existingEmail) {
    throw new Error("Duplicate Prevention: A user with this email already exists.");
  }
  if (existingApaar) {
    throw new Error("Duplicate Prevention: A student with this APAAR/ABC ID already exists in this university.");
  }

  const [program, section] = await Promise.all([
    prisma.program.findUnique({ where: { id: parsed.programId }, include: { department: true } }),
    prisma.section.findUnique({ where: { id: parsed.sectionId }, include: { semester: true } }),
  ]);
  if (!program || !section) {
    throw new Error("Selected program or section not found.");
  }
  await assertTenantOwnership(program.universityId, tenant.universityId, tenant.user, "StudentAdmission.Program");
  await assertTenantOwnership(section.universityId, tenant.universityId, tenant.user, "StudentAdmission.Section");

  if (parsed.password) {
    const err = validateStrongPassword(parsed.password);
    if (err) throw new Error(err);
  }
  const initialPassword = parsed.password || `${crypto.randomBytes(6).toString("hex")}A1!`;
  const passwordHash = await bcrypt.hash(initialPassword, 12);
  const resetToken = crypto.randomBytes(20).toString("hex");

  const count = await prisma.student.count({ where: { universityId: tenant.universityId } });
  const seq = String(101 + count).padStart(4, "0");
  const year = new Date().getFullYear();
  const uniCodePrefix = (university?.code || "UNI").replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const enrollmentNo = `${uniCodePrefix}-${year}-${program.department.code}-${seq}`;
  const rollNumber = `${program.department.code}-${section.semester.semesterNumber}${seq.slice(-2)}`;

  const student = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        universityId: tenant.universityId,
        name: parsed.name.trim(),
        email: normalizedEmail,
        passwordHash,
        role: Role.STUDENT,
        phone: parsed.phone.trim(),
        isActive: true,
        emailVerified: new Date(),
        resetToken: parsed.password ? null : resetToken,
        resetTokenExp: parsed.password ? null : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        consentGivenAt: new Date(),
        privacyPolicyVersion: "2026.1",
      },
    });

    const createdStudent = await tx.student.create({
      data: {
        universityId: tenant.universityId,
        userId: user.id,
        enrollmentNo,
        apaarAbcId: parsed.apaarAbcId.trim(),
        rollNumber,
        programId: parsed.programId,
        batchId: parsed.batchId,
        sectionId: parsed.sectionId,
        currentSemester: section.semester.semesterNumber,
        dateOfBirth: new Date(parsed.dateOfBirth),
        gender: parsed.gender,
        bloodGroup: parsed.bloodGroup,
        categoryQuota: parsed.categoryQuota,
        address: parsed.address.trim(),
        phone: parsed.phone.trim(),
        guardianName: parsed.guardianName.trim(),
        guardianRelation: parsed.guardianRelation.trim(),
        guardianPhone: parsed.guardianPhone.trim(),
        guardianEmail: parsed.guardianEmail.trim(),
        photoUrl: parsed.photoUrl || null,
        consentGivenAt: new Date(),
        docsVerified: {
          marksheet10th: parsed.marksheet10th,
          marksheet12th: parsed.marksheet12th,
          idProof: parsed.idProof,
          transferCert: parsed.transferCert,
          photo: parsed.photo,
        },
        qrSignature: signStudentQr(enrollmentNo, parsed.apaarAbcId.trim()),
      },
    });

    await tx.studentRecordHistory.create({
      data: {
        universityId: tenant.universityId,
        studentId: createdStudent.id,
        eventType: "ADMITTED",
        summary: `Admitted to ${program.name} (${enrollmentNo}), Batch & Semester ${section.semester.semesterNumber}`,
        actorId: tenant.user.id,
      },
    });

    const offerings = await tx.courseOffering.findMany({
      where: { universityId: tenant.universityId, sectionId: parsed.sectionId },
    });
    if (offerings.length > 0) {
      await tx.courseEnrollment.createMany({
        data: offerings.map((o) => ({
          studentId: createdStudent.id,
          courseOfferingId: o.id,
        })),
      });
    }

    const feeStruct = await tx.feeStructure.findUnique({
      where: {
        programId_semesterNumber: {
          programId: parsed.programId,
          semesterNumber: section.semester.semesterNumber,
        },
      },
    });
    if (feeStruct) {
      const total = feeStruct.tuitionFee + feeStruct.examFee + feeStruct.labFee + feeStruct.libraryFee;
      await tx.feeInvoice.create({
        data: {
          universityId: tenant.universityId,
          invoiceNumber: `INV-${uniCodePrefix}-${year}-${seq}`,
          studentId: createdStudent.id,
          semesterNumber: section.semester.semesterNumber,
          academicYear: university?.academicYearLabel || `${year}-${String(year + 1).slice(-2)}`,
          tuitionAmount: feeStruct.tuitionFee,
          examAmount: feeStruct.examFee,
          labAmount: feeStruct.labFee,
          totalAmount: total,
          dueDate: feeStruct.dueDate,
        },
      });
    }

    return createdStudent;
  });

  await NotificationService.sendEmail({
    universityId: tenant.universityId,
    eventType: "STUDENT_ADMITTED",
    recipientName: parsed.name.trim(),
    recipientEmail: normalizedEmail,
    subject: `Welcome to ${university?.shortName || "University"} — Enrollment ${enrollmentNo}`,
    body: `Your admission is confirmed. University Code: ${university?.code}, Enrollment No: ${enrollmentNo}.`,
    payload: { enrollmentNo, universityCode: university?.code },
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "STUDENT_ADMITTED",
    entityType: "Student",
    entityId: student.id,
    details: { enrollmentNo, program: program.code, apaarAbcId: parsed.apaarAbcId },
  });

  revalidatePath("/students");
  revalidatePath("/dashboard");
  return { id: student.id, enrollmentNo };
}

export async function updateStudentDocsAction(
  studentId: string,
  docsVerified: Record<string, boolean>
) {
  const tenant = await assertTenantAction(ADMISSION_STAFF_ROLES);
  const student = await prisma.student.findUnique({ where: { id: studentId } });
  if (!student) throw new Error("Student not found.");
  await assertTenantOwnership(student.universityId, tenant.universityId, tenant.user, "Student.Docs");

  await prisma.$transaction([
    prisma.student.update({
      where: { id: studentId },
      data: { docsVerified },
    }),
    prisma.studentRecordHistory.create({
      data: {
        universityId: tenant.universityId,
        studentId,
        eventType: "DOCUMENT_VERIFIED",
        summary: `Document checklist updated by ${tenant.user.name}`,
        actorId: tenant.user.id,
      },
    }),
  ]);

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "STUDENT_DOCS_VERIFIED",
    entityType: "Student",
    entityId: studentId,
    details: docsVerified,
  });
  revalidatePath(`/students/${studentId}`);
}

export async function updateStudentDetailsAction(input: {
  studentId: string;
  name: string;
  phone: string;
  address: string;
  guardianName: string;
  guardianPhone: string;
  status: StudentStatus;
}) {
  const tenant = await assertTenantAction(["COLLEGE_ADMIN", "PRINCIPAL", "ADMISSION_OFFICER"]);
  const student = await prisma.student.findUnique({ where: { id: input.studentId } });
  if (!student) throw new Error("Student not found.");
  await assertTenantOwnership(student.universityId, tenant.universityId, tenant.user, "Student.Details");

  await prisma.$transaction([
    prisma.user.update({
      where: { id: student.userId },
      data: {
        name: input.name.trim(),
        phone: input.phone.trim(),
        isActive: input.status === StudentStatus.ACTIVE,
      },
    }),
    prisma.student.update({
      where: { id: input.studentId },
      data: {
        phone: input.phone.trim(),
        address: input.address.trim(),
        guardianName: input.guardianName.trim(),
        guardianPhone: input.guardianPhone.trim(),
        status: input.status,
        archivedAt:
          input.status === StudentStatus.WITHDRAWN ||
          input.status === StudentStatus.ALUMNI ||
          input.status === StudentStatus.TRANSFERRED
            ? new Date()
            : null,
      },
    }),
    prisma.studentRecordHistory.create({
      data: {
        universityId: tenant.universityId,
        studentId: student.id,
        eventType: "PROFILE_UPDATED",
        summary: `Profile updated (status: ${input.status}) by ${tenant.user.name}`,
        actorId: tenant.user.id,
      },
    }),
  ]);

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "STUDENT_UPDATED",
    entityType: "Student",
    entityId: input.studentId,
    details: { status: input.status, name: input.name },
  });

  revalidatePath(`/students/${input.studentId}`);
  revalidatePath("/students");
}

export async function promoteStudentAction(input: {
  studentId: string;
  newSemester: number;
  newSectionId?: string;
}) {
  const tenant = await assertTenantAction(["COLLEGE_ADMIN", "PRINCIPAL", "DEPARTMENT_HEAD", "EXAM_CONTROLLER"]);
  const student = await prisma.student.findUnique({ where: { id: input.studentId } });
  if (!student) throw new Error("Student not found.");
  await assertTenantOwnership(student.universityId, tenant.universityId, tenant.user, "Student.Promote");

  if (input.newSectionId) {
    const sec = await prisma.section.findUnique({ where: { id: input.newSectionId } });
    if (!sec) throw new Error("Target section not found.");
    await assertTenantOwnership(sec.universityId, tenant.universityId, tenant.user, "Student.PromoteSection");
  }

  await prisma.$transaction([
    prisma.student.update({
      where: { id: student.id },
      data: {
        currentSemester: input.newSemester,
        ...(input.newSectionId ? { sectionId: input.newSectionId } : {}),
      },
    }),
    prisma.studentRecordHistory.create({
      data: {
        universityId: tenant.universityId,
        studentId: student.id,
        eventType: "PROMOTED",
        summary: `Promoted from Semester ${student.currentSemester} to Semester ${input.newSemester}`,
        actorId: tenant.user.id,
      },
    }),
  ]);

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "STUDENT_PROMOTED",
    entityType: "Student",
    entityId: student.id,
    details: input,
  });

  revalidatePath(`/students/${student.id}`);
  revalidatePath("/students");
}

export async function transferOrWithdrawStudentAction(input: {
  studentId: string;
  actionType: "TRANSFERRED" | "WITHDRAWN" | "GRADUATED";
  reasonOrDestination: string;
  graduationYear?: number;
}) {
  const tenant = await assertTenantAction(["COLLEGE_ADMIN", "PRINCIPAL", "ADMISSION_OFFICER"]);
  const student = await prisma.student.findUnique({
    where: { id: input.studentId },
    include: { program: true },
  });
  if (!student) throw new Error("Student not found.");
  await assertTenantOwnership(student.universityId, tenant.universityId, tenant.user, "Student.Lifecycle");

  const nextStatus =
    input.actionType === "GRADUATED"
      ? StudentStatus.ALUMNI
      : input.actionType === "TRANSFERRED"
      ? StudentStatus.TRANSFERRED
      : StudentStatus.WITHDRAWN;

  await prisma.$transaction(async (tx) => {
    await tx.student.update({
      where: { id: student.id },
      data: {
        status: nextStatus,
        archivedAt: new Date(),
        ...(input.actionType === "GRADUATED" ? { graduatedAt: new Date() } : {}),
        ...(input.actionType === "TRANSFERRED" ? { transferDetails: input.reasonOrDestination.trim() } : {}),
        ...(input.actionType === "WITHDRAWN" ? { withdrawalReason: input.reasonOrDestination.trim() } : {}),
      },
    });

    if (input.actionType !== "GRADUATED") {
      await tx.user.update({
        where: { id: student.userId },
        data: { isActive: false },
      });
    } else {
      await tx.alumniProfile.upsert({
        where: { studentId: student.id },
        update: {
          graduationYear: input.graduationYear ?? new Date().getFullYear(),
          finalCgpa: student.cgpa,
        },
        create: {
          universityId: tenant.universityId,
          studentId: student.id,
          graduationYear: input.graduationYear ?? new Date().getFullYear(),
          degreeAwarded: student.program.name,
          finalCgpa: student.cgpa,
        },
      });
    }

    await tx.studentRecordHistory.create({
      data: {
        universityId: tenant.universityId,
        studentId: student.id,
        eventType: input.actionType,
        summary: `${input.actionType}: ${input.reasonOrDestination.trim()}`,
        actorId: tenant.user.id,
      },
    });
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: `STUDENT_${input.actionType}`,
    entityType: "Student",
    entityId: student.id,
    details: { reason: input.reasonOrDestination },
  });

  revalidatePath(`/students/${student.id}`);
  revalidatePath("/students");
  revalidatePath("/alumni");
}
