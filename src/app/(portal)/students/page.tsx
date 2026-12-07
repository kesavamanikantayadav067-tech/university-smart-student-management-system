import { EXECUTIVE_ADMIN_ROLES, requireRole, STUDENT_DIRECTORY_ROLES } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { calculateAttendanceStats } from "@/lib/utils";
import { StudentsClient } from "@/components/students/students-client";

export const dynamic = "force-dynamic";

export default async function StudentsPage() {
  const user = await requireRole(STUDENT_DIRECTORY_ROLES);

  const students = await prisma.student.findMany({
    orderBy: { enrollmentNo: "asc" },
    include: {
      user: { select: { name: true, email: true } },
      program: { select: { code: true } },
      section: { select: { name: true } },
      attendances: { select: { status: true } },
    },
  });

  const rows = students.map((s) => ({
    id: s.id,
    name: s.user.name,
    email: s.user.email,
    enrollmentNo: s.enrollmentNo,
    apaarAbcId: s.apaarAbcId,
    programCode: s.program.code,
    semester: s.currentSemester,
    sectionName: s.section.name,
    cgpa: s.cgpa,
    activeBacklogs: s.activeBacklogs,
    attendancePct: calculateAttendanceStats(s.attendances).percentage,
    status: s.status,
  }));

  return <StudentsClient rows={rows} canAdmit={EXECUTIVE_ADMIN_ROLES.includes(user.role)} />;
}
