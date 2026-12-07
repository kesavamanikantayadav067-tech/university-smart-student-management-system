import { requireTenantContext, TEACHING_ROLES } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { LmsClient } from "@/components/lms/lms-client";

export const dynamic = "force-dynamic";

export default async function LmsPage() {
  const { user, universityId } = await requireTenantContext([...TEACHING_ROLES, "STUDENT"]);
  const isStaff = TEACHING_ROLES.includes(user.role);

  const [offerings, materials, assignments, quizzes] = await Promise.all([
    prisma.courseOffering.findMany({
      where: {
        universityId,
        ...(user.role === "FACULTY" && user.facultyId ? { facultyId: user.facultyId } : {}),
      },
      include: { course: true, section: true },
    }),
    prisma.courseMaterial.findMany({
      where: { courseOffering: { universityId } },
      include: { courseOffering: { include: { course: true } } },
      orderBy: { publishedAt: "desc" },
    }),
    prisma.assignment.findMany({
      where: { courseOffering: { universityId } },
      include: {
        courseOffering: { include: { course: true } },
        submissions: {
          include: { student: { include: { user: { select: { name: true } } } } },
        },
      },
      orderBy: { dueDate: "asc" },
    }),
    prisma.quiz.findMany({
      where: { courseOffering: { universityId } },
      include: {
        courseOffering: { include: { course: true } },
        questions: true,
        attempts: true,
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <LmsClient
      isStaff={isStaff}
      data={{
        offerings: offerings.map((o) => ({
          id: o.id,
          label: `${o.course.code} — ${o.course.title} (Sec ${o.section.name})`,
        })),
        materials: materials.map((m) => ({
          id: m.id,
          courseCode: m.courseOffering.course.code,
          title: m.title,
          moduleName: m.moduleName,
          materialType: m.materialType,
          resourceUrl: m.resourceUrl,
          description: m.description,
        })),
        assignments: assignments.map((a) => {
          const mySub = user.studentId ? a.submissions.find((s) => s.studentId === user.studentId) : undefined;
          return {
            id: a.id,
            courseCode: a.courseOffering.course.code,
            title: a.title,
            description: a.description,
            dueDate: a.dueDate.toISOString(),
            maxMarks: a.maxMarks,
            rubric: a.rubric,
            mySubmission: mySub
              ? {
                  status: mySub.status,
                  marksAwarded: mySub.marksAwarded,
                  feedback: mySub.feedback,
                  submissionUrl: mySub.submissionUrl,
                }
              : null,
            submissions: isStaff
              ? a.submissions.map((s) => ({
                  id: s.id,
                  studentName: s.student.user.name,
                  enrollmentNo: s.student.enrollmentNo,
                  submissionUrl: s.submissionUrl,
                  status: s.status,
                  marksAwarded: s.marksAwarded,
                  feedback: s.feedback,
                }))
              : [],
          };
        }),
        quizzes: quizzes.map((q) => {
          const myAttempt = user.studentId ? q.attempts.find((at) => at.studentId === user.studentId) : undefined;
          return {
            id: q.id,
            courseCode: q.courseOffering.course.code,
            title: q.title,
            description: q.description,
            durationMinutes: q.durationMinutes,
            totalMarks: q.totalMarks,
            attemptCount: q.attempts.length,
            myScore: myAttempt ? myAttempt.score : null,
            questions: q.questions.map((qn) => ({
              id: qn.id,
              questionText: qn.questionText,
              options: qn.options,
              marks: qn.marks,
            })),
          };
        }),
      }}
    />
  );
}
