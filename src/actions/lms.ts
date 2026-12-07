"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { MaterialType, Role, SubmissionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertRoleAction, TEACHING_ROLES } from "@/lib/rbac";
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
  await assertRoleAction(TEACHING_ROLES);
  const parsed = materialSchema.parse(input);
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
  await assertRoleAction(TEACHING_ROLES);
  const parsed = assignmentSchema.parse(input);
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
  const actor = await assertRoleAction([Role.STUDENT]);
  if (!actor.studentId) throw new Error("Student profile missing.");

  const sub = await prisma.assignmentSubmission.upsert({
    where: {
      assignmentId_studentId: {
        assignmentId: input.assignmentId,
        studentId: actor.studentId,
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
      studentId: actor.studentId,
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
  const actor = await assertRoleAction(TEACHING_ROLES);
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

  // Feed assignment score directly into Internal Assessment marks (capped at 30)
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
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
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
  await assertRoleAction(TEACHING_ROLES);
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
  const actor = await assertRoleAction([Role.STUDENT]);
  if (!actor.studentId) throw new Error("Student profile missing.");

  const quiz = await prisma.quiz.findUnique({
    where: { id: input.quizId },
    include: { questions: true },
  });
  if (!quiz) throw new Error("Quiz not found.");

  let score = 0;
  for (const q of quiz.questions) {
    if (input.answers[q.id] === q.correctIndex) {
      score += q.marks;
    }
  }

  const attempt = await prisma.quizAttempt.upsert({
    where: { quizId_studentId: { quizId: quiz.id, studentId: actor.studentId } },
    update: { answersJson: input.answers, score, submittedAt: new Date() },
    create: { quizId: quiz.id, studentId: actor.studentId, answersJson: input.answers, score },
  });

  revalidatePath("/lms");
  return { score, totalMarks: quiz.totalMarks, attemptId: attempt.id };
}
