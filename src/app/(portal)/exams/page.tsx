import { EXAM_STAFF_ROLES, requireTenantContext } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { ExamsClient } from "@/components/exams/exams-client";

export const dynamic = "force-dynamic";

export default async function ExamsPage() {
  const { user, universityId } = await requireTenantContext([...EXAM_STAFF_ROLES, "STUDENT"]);
  const isStudent = user.role === "STUDENT";

  const [semesters, courses, schedules, hallTickets, offerings, transcripts, students, revaluations] =
    await Promise.all([
      prisma.semester.findMany({ where: { universityId }, orderBy: { semesterNumber: "asc" } }),
      prisma.course.findMany({ where: { universityId }, orderBy: { code: "asc" } }),
      prisma.examSchedule.findMany({
        where: { universityId },
        orderBy: { examDate: "asc" },
        include: { course: true },
      }),
      prisma.hallTicket.findMany({
        where: {
          universityId,
          ...(isStudent && user.studentId ? { studentId: user.studentId } : {}),
        },
        include: { student: { include: { user: { select: { name: true } } } } },
        orderBy: { ticketNumber: "asc" },
      }),
      prisma.courseOffering.findMany({
        where: {
          universityId,
          ...(user.role === "FACULTY" && user.facultyId ? { facultyId: user.facultyId } : {}),
        },
        include: {
          course: true,
          section: true,
          examMarks: {
            where: {
              universityId,
              ...(isStudent && user.studentId ? { studentId: user.studentId, isPublished: true } : {}),
            },
            include: { student: { include: { user: { select: { name: true } } } } },
            orderBy: { student: { enrollmentNo: "asc" } },
          },
        },
      }),
      prisma.transcript.findMany({
        where: {
          universityId,
          ...(isStudent && user.studentId ? { studentId: user.studentId } : {}),
        },
        include: {
          semester: true,
          student: { include: { user: { select: { name: true } } } },
        },
        orderBy: { issuedAt: "desc" },
      }),
      isStudent
        ? Promise.resolve([])
        : prisma.student.findMany({
            where: { universityId },
            take: 50,
            orderBy: { enrollmentNo: "asc" },
            include: { user: { select: { name: true } } },
          }),
      prisma.revaluationRequest.findMany({
        where: {
          examMark: { universityId },
          ...(isStudent && user.studentId ? { studentId: user.studentId } : {}),
        },
        orderBy: { createdAt: "desc" },
        include: {
          student: { include: { user: { select: { name: true } } } },
          examMark: { include: { courseOffering: { include: { course: true } } } },
        },
      }),
    ]);

  return (
    <ExamsClient
      data={{
        role: user.role,
        semesters: semesters.map((s) => ({ id: s.id, label: s.label })),
        courses: courses.map((c) => ({ id: c.id, code: c.code, title: c.title })),
        schedules: schedules.map((s) => ({
          id: s.id,
          courseCode: s.course.code,
          courseTitle: s.course.title,
          examType: s.examType,
          examDate: s.examDate.toISOString(),
          time: `${s.startTime} - ${s.endTime}`,
          roomNumber: s.roomNumber,
          seatRange: s.seatRange,
          invigilator: s.invigilator,
        })),
        hallTickets: hallTickets.map((h) => ({
          id: h.id,
          studentId: h.studentId,
          studentName: h.student.user.name,
          enrollmentNo: h.student.enrollmentNo,
          ticketNumber: h.ticketNumber,
          isEligible: h.isEligible,
          blockReason: h.blockReason,
          registrarExempted: h.registrarExempted,
        })),
        offerings: offerings
          .filter((o) => o.examMarks.length > 0 || !isStudent)
          .map((o) => ({
            id: o.id,
            label: `${o.course.code} — ${o.course.title} (Sec ${o.section.name})`,
            semesterId: o.semesterId,
            marks: o.examMarks.map((m) => ({
              id: m.id,
              studentId: m.studentId,
              studentName: m.student.user.name,
              enrollmentNo: m.student.enrollmentNo,
              internalMarks: m.internalMarks,
              midtermMarks: m.midtermMarks,
              endSemMarks: m.endSemMarks,
              totalMarks: m.totalMarks,
              letterGrade: m.letterGrade,
              isBacklog: m.isBacklog,
              approvalStatus: m.approvalStatus,
            })),
          })),
        transcripts: transcripts.map((t) => ({
          id: t.id,
          transcriptCode: t.transcriptCode,
          studentId: t.studentId,
          studentName: t.student.user.name,
          enrollmentNo: t.student.enrollmentNo,
          semesterLabel: t.semester.label,
          sgpa: t.sgpa,
          cgpa: t.cgpa,
          verificationHash: t.verificationHash,
        })),
        studentsForTranscript: students.map((s) => ({
          id: s.id,
          name: s.user.name,
          enrollmentNo: s.enrollmentNo,
        })),
        revaluations: revaluations.map((rv) => ({
          id: rv.id,
          studentName: rv.student.user.name,
          enrollmentNo: rv.student.enrollmentNo,
          courseCode: rv.examMark.courseOffering.course.code,
          currentTotal: rv.examMark.totalMarks,
          reason: rv.reason,
          status: rv.status,
          revisedMarks: rv.revisedMarks,
          remarks: rv.remarks,
        })),
      }}
    />
  );
}
