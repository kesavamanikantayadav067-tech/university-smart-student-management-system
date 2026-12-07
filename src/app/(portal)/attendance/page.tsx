import { requireTenantContext, TEACHING_ROLES } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { calculateAttendanceStats } from "@/lib/utils";
import { AttendanceClient } from "@/components/attendance/attendance-client";

export const dynamic = "force-dynamic";

export default async function AttendancePage() {
  const { user, universityId } = await requireTenantContext([...TEACHING_ROLES, "STUDENT", "RECEPTIONIST"]);
  const isStaff = TEACHING_ROLES.includes(user.role);

  const [offerings, condonations, corrections, facultyList, facultyAttendances] = await Promise.all([
    isStaff
      ? prisma.courseOffering.findMany({
          where: {
            universityId,
            ...(user.role === "FACULTY" && user.facultyId ? { facultyId: user.facultyId } : {}),
          },
          include: {
            course: true,
            section: {
              include: {
                students: {
                  where: { universityId },
                  orderBy: { enrollmentNo: "asc" },
                  include: {
                    user: { select: { name: true } },
                    attendances: { select: { status: true, courseOfferingId: true } },
                  },
                },
              },
            },
          },
        })
      : Promise.resolve([]),
    prisma.medicalCondonation.findMany({
      where: {
        courseOffering: { universityId },
        ...(!isStaff && user.studentId ? { studentId: user.studentId } : {}),
      },
      orderBy: { createdAt: "desc" },
      include: {
        student: { include: { user: { select: { name: true } } } },
        courseOffering: { include: { course: true } },
      },
    }),
    prisma.attendanceCorrectionRequest.findMany({
      where: {
        courseOffering: { universityId },
        ...(!isStaff && user.studentId ? { studentId: user.studentId } : {}),
      },
      orderBy: { createdAt: "desc" },
      include: {
        student: { include: { user: { select: { name: true } } } },
        courseOffering: { include: { course: true } },
      },
    }),
    isStaff
      ? prisma.facultyProfile.findMany({
          where: { universityId },
          include: { user: { select: { name: true } }, department: { select: { code: true } } },
        })
      : Promise.resolve([]),
    isStaff
      ? prisma.facultyAttendance.findMany({
          where: { faculty: { universityId } },
          orderBy: { date: "desc" },
          take: 25,
          include: { faculty: { include: { user: { select: { name: true } } } } },
        })
      : Promise.resolve([]),
  ]);

  let studentSummary: {
    courseOfferingId: string;
    code: string;
    title: string;
    total: number;
    attended: number;
    absent: number;
    percentage: number;
    isShortage: boolean;
  }[] = [];

  if (!isStaff && user.studentId) {
    const enrollments = await prisma.courseEnrollment.findMany({
      where: { studentId: user.studentId, courseOffering: { universityId } },
      include: {
        courseOffering: {
          include: {
            course: true,
            attendances: {
              where: { studentId: user.studentId },
              select: { status: true },
            },
          },
        },
      },
    });

    studentSummary = enrollments.map((e) => {
      const stats = calculateAttendanceStats(e.courseOffering.attendances);
      return {
        courseOfferingId: e.courseOfferingId,
        code: e.courseOffering.course.code,
        title: e.courseOffering.course.title,
        total: stats.total,
        attended: stats.present + stats.late + stats.onDuty + stats.medicalLeave,
        absent: stats.absent,
        percentage: stats.percentage,
        isShortage: stats.isShortage,
      };
    });
  }

  return (
    <AttendanceClient
      role={user.role}
      offerings={offerings.map((o) => ({
        id: o.id,
        label: `${o.course.code} — ${o.course.title} (Sec ${o.section.name})`,
        students: o.section.students.map((st) => {
          const subjectRecords = st.attendances.filter((a) => a.courseOfferingId === o.id);
          const stats = calculateAttendanceStats(subjectRecords);
          return {
            id: st.id,
            name: st.user.name,
            enrollmentNo: st.enrollmentNo,
            photoUrl: st.photoUrl,
            attendancePct: stats.percentage,
            isShortage: stats.isShortage,
          };
        }),
      }))}
      studentSummary={studentSummary}
      condonations={condonations.map((c) => ({
        id: c.id,
        studentName: c.student.user.name,
        enrollmentNo: c.student.enrollmentNo,
        courseCode: c.courseOffering.course.code,
        fromDate: c.fromDate.toISOString(),
        toDate: c.toDate.toISOString(),
        lecturesMissed: c.lecturesMissed,
        reason: c.reason,
        status: c.status,
      }))}
      corrections={corrections.map((c) => ({
        id: c.id,
        studentName: c.student.user.name,
        enrollmentNo: c.student.enrollmentNo,
        courseCode: c.courseOffering.course.code,
        date: c.date.toISOString(),
        requestedStatus: c.requestedStatus,
        reason: c.reason,
        status: c.status,
      }))}
      facultyList={facultyList.map((f) => ({
        id: f.id,
        name: f.user.name,
        departmentCode: f.department.code,
      }))}
      facultyAttendances={facultyAttendances.map((fa) => ({
        id: fa.id,
        facultyName: fa.faculty.user.name,
        date: fa.date.toISOString(),
        status: fa.status,
        remarks: fa.remarks,
      }))}
    />
  );
}
