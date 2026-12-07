"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { MaterialType, Role, SubmissionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertTenantAction, assertTenantOwnership, TEACHING_ROLES } from "@/lib/rbac";
import { calculateUniversityGrade } from "@/lib/utils";
import { logAudit } from "@/lib/audit";

const materialSchema = z.object({
  courseOfferingId: z.string().min(1),
  title: z.string().min(3),
  moduleName: z.string().min(2),
  materialType: z.nativeEnum(MaterialType),
  resourceUrl: z.string().url(),
  description: z.string().optional(),
});

export async function publishCourseMaterialAction(input: z.infer<typeof materialSchema>) {
  const tenant = await assertTenantAction(TEACHING_ROLES);
  const parsed = materialSchema.parse(input);
  const off = await prisma.courseOffering.findUnique({ where: { id: parsed.courseOfferingId } });
  if (!off) throw new Error("Course offering not found.");
  await assertTenantOwnership(off.universityId, tenant.universityId, tenant.user, "LMS.Material");

  const mat = await prisma.courseMaterial.create({ data: parsed });
  revalidatePath("/lms");
  return mat;
}

const assignmentSchema = z.object({
  courseOfferingId: z.string().min(1),
  title: z.string().min(3),
  description: z.string().min(5),
  dueDate: z.string().min(4),
  maxMarks: z.number().int().min(5).max(30),
  rubric: z.string().optional(),
});

export async function createAssignmentAction(input: z.infer<typeof assignmentSchema>) {
  const tenant = await assertTenantAction(TEACHING_ROLES);
  const parsed = assignmentSchema.parse(input);
  const off = await prisma.courseOffering.findUnique({ where: { id: parsed.courseOfferingId } });
  if (!off) throw new Error("Course offering not found.");
  await assertTenantOwnership(off.universityId, tenant.universityId, tenant.user, "LMS.Assignment");

  const assign = await prisma.assignment.create({
    data: {
      ...parsed,
      dueDate: new Date(parsed.dueDate),
    },
  });
  revalidatePath("/lms");
  return assign;
}

export async function submitAssignmentAction(input: {
  assignmentId: string;
  submissionUrl: string;
  notes?: string;
}) {
  const tenant = await assertTenantAction([Role.STUDENT]);
  if (!tenant.user.studentId) throw new Error("Student profile missing.");

  const assign = await prisma.assignment.findUnique({
    where: { id: input.assignmentId },
    include: { courseOffering: true },
  });
  if (!assign) throw new Error("Assignment not found.");
  await assertTenantOwnership(assign.courseOffering.universityId, tenant.universityId, tenant.user, "LMS.Submit");

  const sub = await prisma.assignmentSubmission.upsert({
    where: {
      assignmentId_studentId: {
        assignmentId: input.assignmentId,
        studentId: tenant.user.studentId,
      },
    },
    update: {
      submissionUrl: input.submissionUrl,
      notes: input.notes,
      status: SubmissionStatus.SUBMITTED,
      submittedAt: new Date(),
    },
    create: {
      assignmentId: input.assignmentId,
      studentId: tenant.user.studentId,
      submissionUrl: input.submissionUrl,
      notes: input.notes,
      status: SubmissionStatus.SUBMITTED,
    },
  });
  revalidatePath("/lms");
  return sub;
}

export async function gradeAssignmentSubmissionAction(input: {
  submissionId: string;
  marksAwarded: number;
  feedback: string;
}) {
  const tenant = await assertTenantAction(TEACHING_ROLES);
  const existing = await prisma.assignmentSubmission.findUnique({
    where: { id: input.submissionId },
    include: { assignment: { include: { courseOffering: true } } },
  });
  if (!existing) throw new Error("Submission not found.");
  await assertTenantOwnership(
    existing.assignment.courseOffering.universityId,
    tenant.universityId,
    tenant.user,
    "LMS.Grade"
  );

  const sub = await prisma.assignmentSubmission.update({
    where: { id: input.submissionId },
    data: {
      marksAwarded: input.marksAwarded,
      feedback: input.feedback,
      status: SubmissionStatus.GRADED,
      gradedAt: new Date(),
    },
    include: { assignment: true },
  });

  const existingMark = await prisma.examMark.findUnique({
    where: {
      studentId_courseOfferingId: {
        studentId: sub.studentId,
        courseOfferingId: sub.assignment.courseOfferingId,
      },
    },
  });

  if (existingMark) {
    const updatedInternal = Math.min(30, Math.max(existingMark.internalMarks, input.marksAwarded + 10));
    const total = updatedInternal + existingMark.midtermMarks + existingMark.endSemMarks;
    const g = calculateUniversityGrade(total);
    await prisma.examMark.update({
      where: { id: existingMark.id },
      data: {
        internalMarks: updatedInternal,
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
    action: "ASSIGNMENT_GRADED",
    entityType: "AssignmentSubmission",
    entityId: sub.id,
    details: { marksAwarded: input.marksAwarded, studentId: sub.studentId },
  });

  revalidatePath("/lms");
  revalidatePath("/exams");
  return sub;
}

export async function createQuizAction(input: {
  courseOfferingId: string;
  title: string;
  description?: string;
  durationMinutes: number;
  questions: { questionText: string; options: string[]; correctIndex: number; marks: number }[];
}) {
  const tenant = await assertTenantAction(TEACHING_ROLES);
  const off = await prisma.courseOffering.findUnique({ where: { id: input.courseOfferingId } });
  if (!off) throw new Error("Course offering not found.");
  await assertTenantOwnership(off.universityId, tenant.universityId, tenant.user, "LMS.Quiz");

  const totalMarks = input.questions.reduce((s, q) => s + q.marks, 0);
  const quiz = await prisma.quiz.create({
    data: {
      courseOfferingId: input.courseOfferingId,
      title: input.title,
      description: input.description,
      durationMinutes: input.durationMinutes,
      totalMarks,
      questions: { create: input.questions },
    },
  });
  revalidatePath("/lms");
  return quiz;
}

export async function submitQuizAttemptAction(input: {
  quizId: string;
  answers: Record<string, number>;
}) {
  const tenant = await assertTenantAction([Role.STUDENT]);
  if (!tenant.user.studentId) throw new Error("Student profile missing.");

  const quiz = await prisma.quiz.findUnique({
    where: { id: input.quizId },
    include: { questions: true, courseOffering: true },
  });
  if (!quiz) throw new Error("Quiz not found.");
  await assertTenantOwnership(quiz.courseOffering.universityId, tenant.universityId, tenant.user, "LMS.QuizAttempt");

  let score = 0;
  for (const q of quiz.questions) {
    if (input.answers[q.id] === q.correctIndex) {
      score += q.marks;
    }
  }

  const attempt = await prisma.quizAttempt.upsert({
    where: { quizId_studentId: { quizId: quiz.id, studentId: tenant.user.studentId } },
    update: { answersJson: input.answers, score, submittedAt: new Date() },
    create: { quizId: quiz.id, studentId: tenant.user.studentId, answersJson: input.answers, score },
  });

  revalidatePath("/lms");
  return { score, totalMarks: quiz.totalMarks, attemptId: attempt.id };
}
