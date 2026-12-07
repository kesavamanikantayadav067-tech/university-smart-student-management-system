"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AttendanceStatus, LeaveStatus, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertTenantAction,
  assertTenantOwnership,
  TEACHING_ROLES,
  UNIVERSITY_ADMIN_ROLES,
} from "@/lib/rbac";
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
  const tenant = await assertTenantAction(TEACHING_ROLES);
  const parsed = attendanceBatchSchema.parse(input);

  const offering = await prisma.courseOffering.findUnique({
    where: { id: parsed.courseOfferingId },
    include: { course: true, university: { select: { shortName: true } } },
  });
  if (!offering) throw new Error("Course offering not found.");
  await assertTenantOwnership(offering.universityId, tenant.universityId, tenant.user, "Attendance.Offering");

  // Teachers (FACULTY) can only mark attendance for classes assigned to them
  if (
    tenant.user.role === Role.FACULTY &&
    tenant.user.facultyId &&
    offering.facultyId !== tenant.user.facultyId
  ) {
    throw new Error("Forbidden: Teachers can only mark attendance for their assigned course offerings.");
  }

  const markerFacultyId = tenant.user.facultyId ?? offering.facultyId;
  const targetDate = new Date(`${parsed.date}T00:00:00Z`);

  for (const rec of parsed.records) {
    const studentRec = await prisma.student.findUnique({
      where: { id: rec.studentId },
      select: { universityId: true },
    });
    if (!studentRec || studentRec.universityId !== tenant.universityId) continue;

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
        universityId: tenant.universityId,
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
          universityId: tenant.universityId,
          universityName: offering.university.shortName,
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
            universityId: tenant.universityId,
            universityName: offering.university.shortName,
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
  const tenant = await assertTenantAction([Role.STUDENT]);
  if (!tenant.user.studentId) throw new Error("Student profile missing.");

  const offering = await prisma.courseOffering.findUnique({ where: { id: input.courseOfferingId } });
  if (!offering) throw new Error("Course offering not found.");
  await assertTenantOwnership(offering.universityId, tenant.universityId, tenant.user, "Condonation");

  const req = await prisma.medicalCondonation.create({
    data: {
      studentId: tenant.user.studentId,
      courseOfferingId: input.courseOfferingId,
      fromDate: new Date(input.fromDate),
      toDate: new Date(input.toDate),
      lecturesMissed: input.lecturesMissed,
      reason: input.reason,
      documentRef: input.documentRef || null,
    },
  });
  revalidatePath("/attendance");
  return req;
}

export async function reviewMedicalCondonationAction(
  condonationId: string,
  status: LeaveStatus
) {
  const tenant = await assertTenantAction(TEACHING_ROLES);
  const existing = await prisma.medicalCondonation.findUnique({
    where: { id: condonationId },
    include: { courseOffering: true },
  });
  if (!existing) throw new Error("Condonation request not found.");
  await assertTenantOwnership(existing.courseOffering.universityId, tenant.universityId, tenant.user, "Condonation.Review");

  const cond = await prisma.medicalCondonation.update({
    where: { id: condonationId },
    data: { status, approvedById: tenant.user.id },
  });

  if (status === LeaveStatus.APPROVED) {
    await prisma.lectureAttendance.updateMany({
      where: {
        universityId: tenant.universityId,
        studentId: cond.studentId,
        courseOfferingId: cond.courseOfferingId,
        status: AttendanceStatus.ABSENT,
        date: { gte: cond.fromDate, lte: cond.toDate },
      },
      data: { status: AttendanceStatus.MEDICAL_LEAVE, remarks: "Medical Condonation Approved" },
    });
  }

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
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
  const tenant = await assertTenantAction([...UNIVERSITY_ADMIN_ROLES, Role.DEPARTMENT_HEAD, Role.HR_MANAGER]);
  const faculty = await prisma.facultyProfile.findUnique({ where: { id: input.facultyId } });
  if (!faculty) throw new Error("Faculty not found.");
  await assertTenantOwnership(faculty.universityId, tenant.universityId, tenant.user, "FacultyAttendance");

  const targetDate = new Date(`${input.date}T00:00:00Z`);
  await prisma.facultyAttendance.upsert({
    where: { facultyId_date: { facultyId: input.facultyId, date: targetDate } },
    update: { status: input.status, remarks: input.remarks },
    create: { facultyId: input.facultyId, date: targetDate, status: input.status, remarks: input.remarks },
  });
  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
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
  const tenant = await assertTenantAction([Role.STUDENT]);
  if (!tenant.user.studentId) throw new Error("Student profile missing.");
  const offering = await prisma.courseOffering.findUnique({ where: { id: input.courseOfferingId } });
  if (!offering) throw new Error("Course offering not found.");
  await assertTenantOwnership(offering.universityId, tenant.universityId, tenant.user, "AttendanceCorrection");

  const req = await prisma.attendanceCorrectionRequest.create({
    data: {
      studentId: tenant.user.studentId,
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
  const tenant = await assertTenantAction(TEACHING_ROLES);
  const existing = await prisma.attendanceCorrectionRequest.findUnique({
    where: { id: correctionId },
    include: { courseOffering: true },
  });
  if (!existing) throw new Error("Correction request not found.");
  await assertTenantOwnership(existing.courseOffering.universityId, tenant.universityId, tenant.user, "AttendanceCorrection.Review");

  const req = await prisma.attendanceCorrectionRequest.update({
    where: { id: correctionId },
    data: { status, reviewedById: tenant.user.id },
  });

  if (status === LeaveStatus.APPROVED) {
    await prisma.lectureAttendance.updateMany({
      where: {
        universityId: tenant.universityId,
        studentId: req.studentId,
        courseOfferingId: req.courseOfferingId,
        date: req.date,
      },
      data: { status: req.requestedStatus, remarks: "Correction Approved" },
    });
  }
  revalidatePath("/attendance");
}

export async function submitStudentLeaveAction(input: {
  leaveType: string;
  fromDate: string;
  toDate: string;
  reason: string;
}) {
  const tenant = await assertTenantAction([Role.STUDENT]);
  if (!tenant.user.studentId) throw new Error("Student profile missing.");
  const req = await prisma.studentLeaveRequest.create({
    data: {
      universityId: tenant.universityId,
      studentId: tenant.user.studentId,
      leaveType: input.leaveType,
      fromDate: new Date(input.fromDate),
      toDate: new Date(input.toDate),
      reason: input.reason.trim(),
    },
  });
  revalidatePath("/attendance");
  return req;
}

export async function reviewStudentLeaveAction(leaveId: string, status: LeaveStatus, remarks?: string) {
  const tenant = await assertTenantAction(TEACHING_ROLES);
  const existing = await prisma.studentLeaveRequest.findUnique({ where: { id: leaveId } });
  if (!existing) throw new Error("Leave request not found.");
  await assertTenantOwnership(existing.universityId, tenant.universityId, tenant.user, "StudentLeave");

  await prisma.studentLeaveRequest.update({
    where: { id: leaveId },
    data: { status, reviewedById: tenant.user.id, remarks },
  });
  revalidatePath("/attendance");
}
