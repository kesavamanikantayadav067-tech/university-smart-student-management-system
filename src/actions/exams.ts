"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ExamType, LeaveStatus, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertTenantAction,
  assertTenantOwnership,
  EXAM_STAFF_ROLES,
  UNIVERSITY_ADMIN_ROLES,
} from "@/lib/rbac";
import { calculateUniversityGrade } from "@/lib/utils";
import { logAudit } from "@/lib/audit";
import { signTranscriptHash } from "@/lib/crypto";
import { NotificationService } from "@/lib/notifications";

interface GradingRuleItem {
  grade: string;
  minMarks: number;
  point: number;
}

function evaluateGrade(total: number, rulesJson: unknown) {
  if (Array.isArray(rulesJson) && rulesJson.length > 0) {
    const sorted = [...(rulesJson as GradingRuleItem[])].sort((a, b) => b.minMarks - a.minMarks);
    for (const r of sorted) {
      if (total >= r.minMarks) {
        return {
          letter: r.grade,
          gradePoint: Number(r.point),
          passed: r.grade !== "F" && Number(r.point) > 0,
        };
      }
    }
  }
  return calculateUniversityGrade(total);
}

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
  const tenant = await assertTenantAction(EXAM_STAFF_ROLES);
  const parsed = scheduleSchema.parse(input);
  const [sem, course] = await Promise.all([
    prisma.semester.findUnique({ where: { id: parsed.semesterId } }),
    prisma.course.findUnique({ where: { id: parsed.courseId } }),
  ]);
  if (!sem || !course) throw new Error("Semester or course not found.");
  await assertTenantOwnership(sem.universityId, tenant.universityId, tenant.user, "ExamSchedule.Semester");
  await assertTenantOwnership(course.universityId, tenant.universityId, tenant.user, "ExamSchedule.Course");

  const sched = await prisma.examSchedule.create({
    data: {
      universityId: tenant.universityId,
      ...parsed,
      examDate: new Date(parsed.examDate),
    },
  });
  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "EXAM_SCHEDULED",
    entityType: "ExamSchedule",
    entityId: sched.id,
    details: { room: parsed.roomNumber, date: parsed.examDate, examType: parsed.examType },
  });
  revalidatePath("/exams");
  return sched;
}

const markEntrySchema = z.object({
  courseOfferingId: z.string().min(1),
  publishResults: z.boolean().default(false),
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
  const tenant = await assertTenantAction(EXAM_STAFF_ROLES);
  const parsed = markEntrySchema.parse(input);

  const canOfficialPublish = (
    [...UNIVERSITY_ADMIN_ROLES, Role.EXAM_CONTROLLER] as Role[]
  ).includes(tenant.user.role);

  const shouldPublish = parsed.publishResults && canOfficialPublish;

  const [offering, university] = await Promise.all([
    prisma.courseOffering.findUnique({ where: { id: parsed.courseOfferingId } }),
    prisma.university.findUnique({ where: { id: tenant.universityId } }),
  ]);
  if (!offering) throw new Error("Course offering not found.");
  await assertTenantOwnership(offering.universityId, tenant.universityId, tenant.user, "ExamMark.Offering");

  for (const entry of parsed.entries) {
    const stCheck = await prisma.student.findUnique({
      where: { id: entry.studentId },
      select: { universityId: true },
    });
    if (!stCheck || stCheck.universityId !== tenant.universityId) continue;

    const total = Number((entry.internalMarks + entry.midtermMarks + entry.endSemMarks).toFixed(1));
    const g = evaluateGrade(total, university?.gradingRulesJson);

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
        isPublished: shouldPublish,
        approvalStatus: shouldPublish ? "PUBLISHED" : "SUBMITTED",
        gradedById: tenant.user.facultyId ?? undefined,
      },
      create: {
        universityId: tenant.universityId,
        studentId: entry.studentId,
        courseOfferingId: parsed.courseOfferingId,
        internalMarks: entry.internalMarks,
        midtermMarks: entry.midtermMarks,
        endSemMarks: entry.endSemMarks,
        totalMarks: total,
        letterGrade: g.letter,
        gradePoint: g.gradePoint,
        isBacklog: !g.passed,
        isPublished: shouldPublish,
        approvalStatus: shouldPublish ? "PUBLISHED" : "SUBMITTED",
        gradedById: tenant.user.facultyId ?? undefined,
      },
    });

    const allMarks = await prisma.examMark.findMany({
      where: { universityId: tenant.universityId, studentId: entry.studentId },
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

    if (shouldPublish) {
      await NotificationService.triggerExamPublished({
        universityId: tenant.universityId,
        studentName: student.user.name,
        enrollmentNo: student.enrollmentNo,
        studentEmail: student.user.email,
        guardianPhone: student.guardianPhone,
        eventType: "EXAM_RESULT",
        summary: `[${university?.shortName || "Exam Cell"}] Results published for ${student.enrollmentNo}. CGPA: ${newCgpa.toFixed(2)}, Active Backlogs: ${backlogs}.`,
      });
    }
  }

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "GRADES_UPDATED",
    entityType: "CourseOffering",
    entityId: parsed.courseOfferingId,
    details: { count: parsed.entries.length, published: shouldPublish },
  });

  revalidatePath("/exams");
  revalidatePath("/dashboard");
}

export async function exemptHallTicketAction(hallTicketId: string, exemptReason: string) {
  const tenant = await assertTenantAction([...UNIVERSITY_ADMIN_ROLES, Role.EXAM_CONTROLLER]);
  const existing = await prisma.hallTicket.findUnique({ where: { id: hallTicketId } });
  if (!existing) throw new Error("Hall ticket not found.");
  await assertTenantOwnership(existing.universityId, tenant.universityId, tenant.user, "HallTicket");

  const ht = await prisma.hallTicket.update({
    where: { id: hallTicketId },
    data: {
      registrarExempted: true,
      exemptReason,
      isEligible: true,
    },
    include: {
      student: { include: { user: { select: { name: true, email: true } } } },
      university: { select: { shortName: true } },
    },
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "HALL_TICKET_EXEMPTED",
    entityType: "HallTicket",
    entityId: ht.id,
    details: { ticketNumber: ht.ticketNumber, reason: exemptReason },
  });

  await NotificationService.triggerExamPublished({
    universityId: tenant.universityId,
    studentName: ht.student.user.name,
    enrollmentNo: ht.student.enrollmentNo,
    studentEmail: ht.student.user.email,
    guardianPhone: ht.student.guardianPhone,
    eventType: "HALL_TICKET",
    summary: `[${ht.university.shortName}] Admit Card ${ht.ticketNumber} is now unlocked for ${ht.student.enrollmentNo}.`,
  });

  revalidatePath("/exams");
}

export async function issueTranscriptAction(studentId: string, semesterId: string) {
  const tenant = await assertTenantAction([...UNIVERSITY_ADMIN_ROLES, Role.EXAM_CONTROLLER]);
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: {
      university: true,
      program: { include: { department: true } },
      examMarks: {
        include: { courseOffering: { include: { course: true } } },
      },
    },
  });
  if (!student) throw new Error("Student not found.");
  await assertTenantOwnership(student.universityId, tenant.universityId, tenant.user, "Transcript.Student");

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
  const uniCode = student.university.code.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const tCode = `TR-${uniCode}-${student.program.department.code}-${student.enrollmentNo.slice(-4)}-S${sem?.semesterNumber ?? student.currentSemester}`;

  const hash = signTranscriptHash(tCode, student.enrollmentNo, sgpa, student.cgpa);

  const transcript = await prisma.transcript.upsert({
    where: { studentId_semesterId: { studentId, semesterId } },
    update: { sgpa, cgpa: student.cgpa, totalCredits, earnedCredits, verificationHash: hash },
    create: {
      universityId: tenant.universityId,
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
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "TRANSCRIPT_ISSUED",
    entityType: "Transcript",
    entityId: transcript.id,
    details: { transcriptCode: tCode, sgpa, cgpa: student.cgpa },
  });

  revalidatePath("/exams");
  return transcript;
}

export async function verifyCourseMarksAction(courseOfferingId: string) {
  const tenant = await assertTenantAction([...UNIVERSITY_ADMIN_ROLES, Role.EXAM_CONTROLLER]);
  const off = await prisma.courseOffering.findUnique({ where: { id: courseOfferingId } });
  if (!off) throw new Error("Course offering not found.");
  await assertTenantOwnership(off.universityId, tenant.universityId, tenant.user, "VerifyMarks");

  await prisma.examMark.updateMany({
    where: { universityId: tenant.universityId, courseOfferingId },
    data: { approvalStatus: "VERIFIED", verifiedById: tenant.user.id, isPublished: true },
  });
  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "MARKS_CONTROLLER_VERIFIED",
    entityType: "CourseOffering",
    entityId: courseOfferingId,
    details: { verifiedBy: tenant.user.email },
  });
  revalidatePath("/exams");
}

export async function requestRevaluationAction(examMarkId: string, reason: string) {
  const tenant = await assertTenantAction([Role.STUDENT]);
  if (!tenant.user.studentId) throw new Error("Student profile missing.");
  const mark = await prisma.examMark.findUnique({ where: { id: examMarkId } });
  if (!mark) throw new Error("Exam record not found.");
  await assertTenantOwnership(mark.universityId, tenant.universityId, tenant.user, "Revaluation");

  const req = await prisma.revaluationRequest.create({
    data: { studentId: tenant.user.studentId, examMarkId, reason },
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
  const tenant = await assertTenantAction([...UNIVERSITY_ADMIN_ROLES, Role.EXAM_CONTROLLER]);
  const existing = await prisma.revaluationRequest.findUnique({
    where: { id: input.requestId },
    include: { examMark: true },
  });
  if (!existing) throw new Error("Revaluation request not found.");
  await assertTenantOwnership(existing.examMark.universityId, tenant.universityId, tenant.user, "Revaluation.Resolve");

  const rev = await prisma.revaluationRequest.update({
    where: { id: input.requestId },
    data: {
      status: input.status,
      revisedMarks: input.revisedMarks,
      remarks: input.remarks,
      reviewedById: tenant.user.id,
    },
  });

  if (input.status === LeaveStatus.APPROVED && typeof input.revisedMarks === "number") {
    const uni = await prisma.university.findUnique({ where: { id: tenant.universityId } });
    const mark = existing.examMark;
    const total = Number((mark.internalMarks + mark.midtermMarks + input.revisedMarks).toFixed(1));
    const g = evaluateGrade(total, uni?.gradingRulesJson);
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

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "REVALUATION_RESOLVED",
    entityType: "RevaluationRequest",
    entityId: rev.id,
    details: input,
  });

  revalidatePath("/exams");
}
