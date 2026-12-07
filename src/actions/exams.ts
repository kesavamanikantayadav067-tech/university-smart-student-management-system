"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ExamType, LeaveStatus, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertRoleAction, EXAM_STAFF_ROLES, EXECUTIVE_ADMIN_ROLES } from "@/lib/rbac";
import { calculateUniversityGrade } from "@/lib/utils";
import { logAudit } from "@/lib/audit";
import { signTranscriptHash } from "@/lib/crypto";
import { NotificationService } from "@/lib/notifications";

const scheduleSchema = z.object({
  semesterId: z.string().min(1),
  courseId: z.string().min(1),
  examType: z.nativeEnum(ExamType),
  examDate: z.string().min(4),
  startTime: z.string().min(3),
  endTime: z.string().min(3),
  roomNumber: z.string().min(2),
  seatRange: z.string().min(2),
  invigilator: z.string().min(2),
});

export async function scheduleExamAction(input: z.infer<typeof scheduleSchema>) {
  const actor = await assertRoleAction(EXAM_STAFF_ROLES);
  const parsed = scheduleSchema.parse(input);
  const sched = await prisma.examSchedule.create({
    data: {
      ...parsed,
      examDate: new Date(parsed.examDate),
    },
  });
  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "EXAM_SCHEDULED",
    entityType: "ExamSchedule",
    entityId: sched.id,
    details: { room: parsed.roomNumber, date: parsed.examDate },
  });
  revalidatePath("/exams");
  return sched;
}

const markEntrySchema = z.object({
  courseOfferingId: z.string().min(1),
  publishResults: z.boolean().default(true),
  entries: z.array(
    z.object({
      studentId: z.string().min(1),
      internalMarks: z.number().min(0).max(30),
      midtermMarks: z.number().min(0).max(20),
      endSemMarks: z.number().min(0).max(50),
    })
  ),
});

export async function saveExamMarksAction(input: z.infer<typeof markEntrySchema>) {
  const actor = await assertRoleAction(EXAM_STAFF_ROLES);
  const parsed = markEntrySchema.parse(input);

  for (const entry of parsed.entries) {
    const total = Number((entry.internalMarks + entry.midtermMarks + entry.endSemMarks).toFixed(1));
    const g = calculateUniversityGrade(total);

    await prisma.examMark.upsert({
      where: {
        studentId_courseOfferingId: {
          studentId: entry.studentId,
          courseOfferingId: parsed.courseOfferingId,
        },
      },
      update: {
        internalMarks: entry.internalMarks,
        midtermMarks: entry.midtermMarks,
        endSemMarks: entry.endSemMarks,
        totalMarks: total,
        letterGrade: g.letter,
        gradePoint: g.gradePoint,
        isBacklog: !g.passed,
        isPublished: parsed.publishResults,
        gradedById: actor.facultyId ?? undefined,
      },
      create: {
        studentId: entry.studentId,
        courseOfferingId: parsed.courseOfferingId,
        internalMarks: entry.internalMarks,
        midtermMarks: entry.midtermMarks,
        endSemMarks: entry.endSemMarks,
        totalMarks: total,
        letterGrade: g.letter,
        gradePoint: g.gradePoint,
        isBacklog: !g.passed,
        isPublished: parsed.publishResults,
        gradedById: actor.facultyId ?? undefined,
      },
    });

    // Recalculate student's overall CGPA & activeBacklogs
    const allMarks = await prisma.examMark.findMany({
      where: { studentId: entry.studentId },
      include: { courseOffering: { include: { course: { select: { credits: true } } } } },
    });
    let totalCreds = 0;
    let weighted = 0;
    let backlogs = 0;
    for (const m of allMarks) {
      const cr = m.courseOffering.course.credits;
      totalCreds += cr;
      weighted += m.gradePoint * cr;
      if (m.isBacklog) backlogs += 1;
    }
    const newCgpa = totalCreds > 0 ? Number((weighted / totalCreds).toFixed(2)) : 0;

    const student = await prisma.student.update({
      where: { id: entry.studentId },
      data: { cgpa: newCgpa, activeBacklogs: backlogs },
      include: { user: { select: { name: true, email: true } } },
    });

    if (parsed.publishResults) {
      await NotificationService.triggerExamPublished({
        studentName: student.user.name,
        enrollmentNo: student.enrollmentNo,
        studentEmail: student.user.email,
        guardianPhone: student.guardianPhone,
        eventType: "EXAM_RESULT",
        summary: `[Vanguard Exam Cell] Results updated for ${student.enrollmentNo}. Updated CGPA: ${newCgpa.toFixed(2)}, Active Backlogs: ${backlogs}.`,
      });
    }
  }

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "GRADES_UPDATED",
    entityType: "CourseOffering",
    entityId: parsed.courseOfferingId,
    details: { count: parsed.entries.length, published: parsed.publishResults },
  });

  revalidatePath("/exams");
  revalidatePath("/dashboard");
}

export async function exemptHallTicketAction(hallTicketId: string, exemptReason: string) {
  const actor = await assertRoleAction([...EXECUTIVE_ADMIN_ROLES, Role.EXAM_CONTROLLER]);
  const ht = await prisma.hallTicket.update({
    where: { id: hallTicketId },
    data: {
      registrarExempted: true,
      exemptReason,
      isEligible: true,
    },
    include: { student: { include: { user: { select: { name: true, email: true } } } } },
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "HALL_TICKET_EXEMPTED",
    entityType: "HallTicket",
    entityId: ht.id,
    details: { ticketNumber: ht.ticketNumber, reason: exemptReason },
  });

  await NotificationService.triggerExamPublished({
    studentName: ht.student.user.name,
    enrollmentNo: ht.student.enrollmentNo,
    studentEmail: ht.student.user.email,
    guardianPhone: ht.student.guardianPhone,
    eventType: "HALL_TICKET",
    summary: `[Vanguard Exam Cell] Admit Card ${ht.ticketNumber} is now unlocked for ${ht.student.enrollmentNo} (Registrar Exemption).`,
  });

  revalidatePath("/exams");
}

export async function issueTranscriptAction(studentId: string, semesterId: string) {
  const actor = await assertRoleAction(EXAM_STAFF_ROLES);
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: {
      program: { include: { department: true } },
      examMarks: {
        include: { courseOffering: { include: { course: true } } },
      },
    },
  });
  if (!student) throw new Error("Student not found.");

  const semMarks = student.examMarks.filter((m) => m.courseOffering.semesterId === semesterId);
  let totalCredits = 0;
  let earnedCredits = 0;
  let weighted = 0;
  for (const m of semMarks) {
    const cr = m.courseOffering.course.credits;
    totalCredits += cr;
    if (!m.isBacklog) earnedCredits += cr;
    weighted += m.gradePoint * cr;
  }
  const sgpa = totalCredits > 0 ? Number((weighted / totalCredits).toFixed(2)) : student.cgpa;
  const sem = await prisma.semester.findUnique({ where: { id: semesterId } });
  const tCode = `TR-2026-${student.program.department.code}-${student.enrollmentNo.slice(-4)}-S${sem?.semesterNumber ?? student.currentSemester}`;

  const hash = signTranscriptHash(tCode, student.enrollmentNo, sgpa, student.cgpa);

  const transcript = await prisma.transcript.upsert({
    where: { studentId_semesterId: { studentId, semesterId } },
    update: { sgpa, cgpa: student.cgpa, totalCredits, earnedCredits, verificationHash: hash },
    create: {
      transcriptCode: tCode,
      studentId,
      semesterId,
      sgpa,
      cgpa: student.cgpa,
      totalCredits,
      earnedCredits,
      verificationHash: hash,
    },
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "TRANSCRIPT_ISSUED",
    entityType: "Transcript",
    entityId: transcript.id,
    details: { transcriptCode: tCode, sgpa, cgpa: student.cgpa },
  });

  revalidatePath("/exams");
  return transcript;
}

export async function verifyCourseMarksAction(courseOfferingId: string) {
  const actor = await assertRoleAction([...EXECUTIVE_ADMIN_ROLES, Role.EXAM_CONTROLLER]);
  await prisma.examMark.updateMany({
    where: { courseOfferingId },
    data: { approvalStatus: "VERIFIED", verifiedById: actor.id, isPublished: true },
  });
  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "MARKS_CONTROLLER_VERIFIED",
    entityType: "CourseOffering",
    entityId: courseOfferingId,
    details: { verifiedBy: actor.email },
  });
  revalidatePath("/exams");
}

export async function requestRevaluationAction(examMarkId: string, reason: string) {
  const actor = await assertRoleAction([Role.STUDENT]);
  if (!actor.studentId) throw new Error("Student profile missing.");
  const req = await prisma.revaluationRequest.create({
    data: { studentId: actor.studentId, examMarkId, reason },
  });
  revalidatePath("/exams");
  return req;
}

export async function resolveRevaluationAction(input: {
  requestId: string;
  status: LeaveStatus;
  revisedMarks?: number;
  remarks: string;
}) {
  const actor = await assertRoleAction([...EXECUTIVE_ADMIN_ROLES, Role.EXAM_CONTROLLER]);
  const rev = await prisma.revaluationRequest.update({
    where: { id: input.requestId },
    data: {
      status: input.status,
      revisedMarks: input.revisedMarks,
      remarks: input.remarks,
      reviewedById: actor.id,
    },
  });

  if (input.status === LeaveStatus.APPROVED && typeof input.revisedMarks === "number") {
    const mark = await prisma.examMark.findUnique({ where: { id: rev.examMarkId } });
    if (mark) {
      const total = Number((mark.internalMarks + mark.midtermMarks + input.revisedMarks).toFixed(1));
      const g = calculateUniversityGrade(total);
      await prisma.examMark.update({
        where: { id: mark.id },
        data: {
          endSemMarks: input.revisedMarks,
          totalMarks: total,
          letterGrade: g.letter,
          gradePoint: g.gradePoint,
          isBacklog: !g.passed,
        },
      });
    }
  }

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "REVALUATION_RESOLVED",
    entityType: "RevaluationRequest",
    entityId: input.requestId,
    details: input,
  });

  revalidatePath("/exams");
}
