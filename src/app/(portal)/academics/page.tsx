import { EXECUTIVE_ADMIN_ROLES, requireRole, TEACHING_ROLES } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { AcademicsClient } from "@/components/academics/academics-client";

export const dynamic = "force-dynamic";

export default async function AcademicsPage() {
  const user = await requireRole(TEACHING_ROLES);

  const [schools, departments, programs, courses, faculty, leaves, events, lessonPlans, offerings, salaries] = await Promise.all([
    prisma.facultySchool.findMany(),
    prisma.department.findMany({ include: { facultySchool: true } }),
    prisma.program.findMany(),
    prisma.course.findMany({ include: { department: true }, orderBy: { code: "asc" } }),
    prisma.facultyProfile.findMany({
      include: {
        user: { select: { name: true } },
        department: { select: { code: true } },
        _count: { select: { courseOfferings: true, timetableSlots: true } },
      },
    }),
    prisma.facultyLeaveRequest.findMany({
      include: { faculty: { include: { user: { select: { name: true } } } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.academicEvent.findMany({ orderBy: { startDate: "asc" } }),
    prisma.lessonPlan.findMany({
      include: { courseOffering: { include: { course: true } } },
      orderBy: [{ unitNumber: "asc" }],
    }),
    prisma.courseOffering.findMany({ include: { course: true, section: true } }),
    prisma.salaryRecord.findMany({
      include: { faculty: { include: { user: { select: { name: true } } } } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return (
    <AcademicsClient
      isAdmin={EXECUTIVE_ADMIN_ROLES.includes(user.role)}
      isFaculty={user.role === "FACULTY" || user.role === "DEPARTMENT_HEAD"}
      data={{
        schools,
        departments: departments.map((d) => ({
          id: d.id,
          name: d.name,
          code: d.code,
          hodName: d.hodName,
          schoolName: d.facultySchool.name,
        })),
        programs,
        courses: courses.map((c) => ({
          id: c.id,
          code: c.code,
          title: c.title,
          courseType: c.courseType,
          ltp: `${c.lectureHours}-${c.tutorialHours}-${c.practicalHours}`,
          credits: c.credits,
          semesterNumber: c.semesterNumber,
          departmentCode: c.department.code,
        })),
        faculty: faculty.map((f) => ({
          id: f.id,
          name: f.user.name,
          employeeId: f.employeeId,
          designation: f.designation,
          departmentCode: f.department.code,
          assignedOfferings: f._count.courseOfferings,
          weeklySlots: f._count.timetableSlots,
          maxWeeklyHours: f.maxWeeklyHours,
        })),
        leaves: leaves.map((l) => ({
          id: l.id,
          facultyName: l.faculty.user.name,
          leaveType: l.leaveType,
          startDate: l.startDate.toISOString(),
          endDate: l.endDate.toISOString(),
          reason: l.reason,
          status: l.status,
        })),
        events: events.map((e) => ({
          id: e.id,
          title: e.title,
          eventType: e.eventType,
          startDate: e.startDate.toISOString(),
          endDate: e.endDate.toISOString(),
          description: e.description,
        })),
        lessonPlans: lessonPlans.map((lp) => ({
          id: lp.id,
          courseCode: lp.courseOffering.course.code,
          unitNumber: lp.unitNumber,
          topicTitle: lp.topicTitle,
          plannedDate: lp.plannedDate.toISOString(),
          status: lp.status,
        })),
        offerings: offerings.map((o) => ({
          id: o.id,
          label: `${o.course.code} — Sec ${o.section.name}`,
        })),
        salaries: salaries.map((s) => ({
          id: s.id,
          facultyName: s.faculty.user.name,
          monthLabel: s.monthLabel,
          basicPay: s.basicPay,
          allowances: s.allowances,
          deductions: s.deductions,
          netSalary: s.netSalary,
          status: s.status,
        })),
      }}
    />
  );
}
