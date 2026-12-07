"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CategoryQuota, Role, StudentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertRoleAction, EXECUTIVE_ADMIN_ROLES } from "@/lib/rbac";
import { signStudentQr } from "@/lib/crypto";
import { logAudit } from "@/lib/audit";

const admissionSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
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
  marksheet10th: z.boolean().default(true),
  marksheet12th: z.boolean().default(true),
  idProof: z.boolean().default(true),
  transferCert: z.boolean().default(false),
  photo: z.boolean().default(true),
});

export async function registerStudentAction(input: z.infer<typeof admissionSchema>) {
  const actor = await assertRoleAction([Role.SUPER_ADMIN]);
  const parsed = admissionSchema.parse(input);

  const normalizedEmail = parsed.email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new Error("A user with this institutional email already exists.");
  }

  const [program, section] = await Promise.all([
    prisma.program.findUnique({ where: { id: parsed.programId }, include: { department: true } }),
    prisma.section.findUnique({ where: { id: parsed.sectionId }, include: { semester: true } }),
  ]);
  if (!program || !section) {
    throw new Error("Selected program or section not found.");
  }

  const count = await prisma.student.count();
  const seq = String(101 + count).padStart(4, "0");
  const year = new Date().getFullYear();
  const enrollmentNo = `UNI-${year}-${program.department.code}-${seq}`;
  const rollNumber = `${program.department.code}-${section.semester.semesterNumber}${seq.slice(-2)}`;
  const passwordHash = await bcrypt.hash("Password123!", 10);

  const student = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        name: parsed.name.trim(),
        email: normalizedEmail,
        passwordHash,
        role: Role.STUDENT,
        phone: parsed.phone,
      },
    });

    const createdStudent = await tx.student.create({
      data: {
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
        address: parsed.address,
        phone: parsed.phone,
        guardianName: parsed.guardianName,
        guardianRelation: parsed.guardianRelation,
        guardianPhone: parsed.guardianPhone,
        guardianEmail: parsed.guardianEmail,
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

    // Auto-enroll in section's active course offerings
    const offerings = await tx.courseOffering.findMany({
      where: { sectionId: parsed.sectionId },
    });
    if (offerings.length > 0) {
      await tx.courseEnrollment.createMany({
        data: offerings.map((o) => ({
          studentId: createdStudent.id,
          courseOfferingId: o.id,
        })),
      });
    }

    // Generate initial semester fee invoice from FeeStructure
    const feeStruct = await tx.feeStructure.findUnique({
      where: {
        programId_semesterNumber: {
          programId: parsed.programId,
          semesterNumber: section.semester.semesterNumber,
        },
      },
    });
    if (feeStruct) {
      const total = feeStruct.tuitionFee + feeStruct.examFee + feeStruct.labFee;
      await tx.feeInvoice.create({
        data: {
          invoiceNumber: `INV-${year}-${seq}`,
          studentId: createdStudent.id,
          semesterNumber: section.semester.semesterNumber,
          academicYear: `${year}-${String(year + 1).slice(-2)}`,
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

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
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
  const actor = await assertRoleAction([Role.SUPER_ADMIN]);
  await prisma.student.update({
    where: { id: studentId },
    data: { docsVerified },
  });
  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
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
  const actor = await assertRoleAction(EXECUTIVE_ADMIN_ROLES);
  const student = await prisma.student.findUnique({ where: { id: input.studentId } });
  if (!student) throw new Error("Student not found.");

  await prisma.$transaction([
    prisma.user.update({
      where: { id: student.userId },
      data: { name: input.name.trim(), phone: input.phone.trim(), isActive: input.status === StudentStatus.ACTIVE },
    }),
    prisma.student.update({
      where: { id: input.studentId },
      data: {
        phone: input.phone.trim(),
        address: input.address.trim(),
        guardianName: input.guardianName.trim(),
        guardianPhone: input.guardianPhone.trim(),
        status: input.status,
        archivedAt: input.status === StudentStatus.WITHDRAWN || input.status === StudentStatus.ALUMNI ? new Date() : null,
      },
    }),
  ]);

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "STUDENT_UPDATED",
    entityType: "Student",
    entityId: input.studentId,
    details: { status: input.status, name: input.name },
  });

  revalidatePath(`/students/${input.studentId}`);
  revalidatePath("/students");
}
