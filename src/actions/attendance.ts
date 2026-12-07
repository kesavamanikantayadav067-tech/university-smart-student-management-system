"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AttendanceStatus, LeaveStatus, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertRoleAction, EXECUTIVE_ADMIN_ROLES, TEACHING_ROLES } from "@/lib/rbac";
import { NotificationService } from "@/lib/notifications";
import { calculateAttendanceStats, formatDate } from "@/lib/utils";
import { logAudit } from "@/lib/audit";

const attendanceBatchSchema = z.object({
  courseOfferingId: z.string().min(1),
  date: z.string().min(4),
  slotTime: z.string().min(3),
  topicCovered: z.string().optional(),
  records: z.array(
    z.object({
      studentId: z.string().min(1),
      status: z.nativeEnum(AttendanceStatus),
      remarks: z.string().optional(),
    })
  ),
});

export async function markLectureAttendanceAction(input: z.infer<typeof attendanceBatchSchema>) {
  const actor = await assertRoleAction(TEACHING_ROLES);
  const parsed = attendanceBatchSchema.parse(input);

  const offering = await prisma.courseOffering.findUnique({
    where: { id: parsed.courseOfferingId },
    include: { course: true },
  });
  if (!offering) throw new Error("Course offering not found.");

  const markerFacultyId = actor.facultyId ?? offering.facultyId;
  const targetDate = new Date(`${parsed.date}T00:00:00Z`);

  for (const rec of parsed.records) {
    await prisma.lectureAttendance.upsert({
      where: {
        courseOfferingId_studentId_date_slotTime: {
          courseOfferingId: parsed.courseOfferingId,
          studentId: rec.studentId,
          date: targetDate,
          slotTime: parsed.slotTime,
        },
      },
      update: {
        status: rec.status,
        topicCovered: parsed.topicCovered,
        remarks: rec.remarks,
        markedById: markerFacultyId,
      },
      create: {
        courseOfferingId: parsed.courseOfferingId,
        studentId: rec.studentId,
        date: targetDate,
        slotTime: parsed.slotTime,
        topicCovered: parsed.topicCovered,
        status: rec.status,
        remarks: rec.remarks,
        markedById: markerFacultyId,
      },
    });

    // Automated WhatsApp & Email workflow on ABSENT
    if (rec.status === AttendanceStatus.ABSENT) {
      const student = await prisma.student.findUnique({
        where: { id: rec.studentId },
        include: {
          user: { select: { name: true, email: true } },
          attendances: {
            where: { courseOfferingId: parsed.courseOfferingId },
            select: { status: true },
          },
        },
      });
      if (student) {
        await NotificationService.triggerAbsenceAlert({
          studentName: student.user.name,
          enrollmentNo: student.enrollmentNo,
          studentEmail: student.user.email,
          guardianName: student.guardianName,
          guardianEmail: student.guardianEmail,
          guardianPhone: student.guardianPhone,
          courseCode: offering.course.code,
          courseTitle: offering.course.title,
          slotTime: parsed.slotTime,
          dateLabel: formatDate(targetDate),
        });

        const stats = calculateAttendanceStats(student.attendances);
        if (stats.isShortage) {
          await NotificationService.triggerShortageWarning({
            studentName: student.user.name,
            enrollmentNo: student.enrollmentNo,
            studentEmail: student.user.email,
            guardianPhone: student.guardianPhone,
            courseCode: offering.course.code,
            percentage: stats.percentage,
          });
        }
      }
    }
  }

  revalidatePath("/attendance");
  revalidatePath("/dashboard");
  revalidatePath("/notifications");
  return { count: parsed.records.length };
}

export async function requestMedicalCondonationAction(input: {
  courseOfferingId: string;
  fromDate: string;
  toDate: string;
  lecturesMissed: number;
  reason: string;
  documentRef?: string;
}) {
  const actor = await assertRoleAction([Role.STUDENT]);
  if (!actor.studentId) throw new Error("Student profile missing.");

  const req = await prisma.medicalCondonation.create({
    data: {
      studentId: actor.studentId,
      courseOfferingId: input.courseOfferingId,
      fromDate: new Date(input.fromDate),
      toDate: new Date(input.toDate),
      lecturesMissed: input.lecturesMissed,
      reason: input.reason,
      documentRef: input.documentRef || "medical-certificate.pdf",
    },
  });
  revalidatePath("/attendance");
  return req;
}

export async function reviewMedicalCondonationAction(
  condonationId: string,
  status: LeaveStatus
) {
  const actor = await assertRoleAction(TEACHING_ROLES);
  const cond = await prisma.medicalCondonation.update({
    where: { id: condonationId },
    data: { status, approvedById: actor.id },
  });

  if (status === LeaveStatus.APPROVED) {
    // Convert ABSENT records within the condonation range to MEDICAL_LEAVE
    await prisma.lectureAttendance.updateMany({
      where: {
        studentId: cond.studentId,
        courseOfferingId: cond.courseOfferingId,
        status: AttendanceStatus.ABSENT,
        date: { gte: cond.fromDate, lte: cond.toDate },
      },
      data: { status: AttendanceStatus.MEDICAL_LEAVE, remarks: "Medical Condonation Approved" },
    });
  }

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "MEDICAL_CONDONATION_REVIEWED",
    entityType: "MedicalCondonation",
    entityId: condonationId,
    details: { status, studentId: cond.studentId },
  });

  revalidatePath("/attendance");
  revalidatePath("/dashboard");
}

export async function markFacultyAttendanceAction(input: {
  facultyId: string;
  date: string;
  status: AttendanceStatus;
  remarks?: string;
}) {
  const actor = await assertRoleAction([...EXECUTIVE_ADMIN_ROLES, Role.DEPARTMENT_HEAD, Role.FACULTY]);
  const targetDate = new Date(`${input.date}T00:00:00Z`);
  await prisma.facultyAttendance.upsert({
    where: { facultyId_date: { facultyId: input.facultyId, date: targetDate } },
    update: { status: input.status, remarks: input.remarks },
    create: { facultyId: input.facultyId, date: targetDate, status: input.status, remarks: input.remarks },
  });
  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "FACULTY_ATTENDANCE_MARKED",
    entityType: "FacultyAttendance",
    entityId: input.facultyId,
    details: input,
  });
  revalidatePath("/attendance");
}

export async function requestAttendanceCorrectionAction(input: {
  courseOfferingId: string;
  date: string;
  requestedStatus: AttendanceStatus;
  reason: string;
}) {
  const actor = await assertRoleAction([Role.STUDENT]);
  if (!actor.studentId) throw new Error("Student profile missing.");
  const req = await prisma.attendanceCorrectionRequest.create({
    data: {
      studentId: actor.studentId,
      courseOfferingId: input.courseOfferingId,
      date: new Date(`${input.date}T00:00:00Z`),
      requestedStatus: input.requestedStatus,
      reason: input.reason,
    },
  });
  revalidatePath("/attendance");
  return req;
}

export async function reviewAttendanceCorrectionAction(
  correctionId: string,
  status: LeaveStatus
) {
  const actor = await assertRoleAction(TEACHING_ROLES);
  const req = await prisma.attendanceCorrectionRequest.update({
    where: { id: correctionId },
    data: { status, reviewedById: actor.id },
  });

  if (status === LeaveStatus.APPROVED) {
    await prisma.lectureAttendance.updateMany({
      where: {
        studentId: req.studentId,
        courseOfferingId: req.courseOfferingId,
        date: req.date,
      },
      data: { status: req.requestedStatus, remarks: "Correction Approved" },
    });
  }
  revalidatePath("/attendance");
}
