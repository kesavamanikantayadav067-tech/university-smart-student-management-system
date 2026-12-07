import { requireTenantContext, TEACHING_ROLES, UNIVERSITY_ADMIN_ROLES } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { AcademicsClient } from "@/components/academics/academics-client";

export const dynamic = "force-dynamic";

export default async function AcademicsPage() {
  const tenant = await requireTenantContext(TEACHING_ROLES);
  const { user, universityId } = tenant;

  const [schools, departments, programs, batches, semesters, sections, courses, faculty, leaves, events, lessonPlans, offerings, salaries] =
    await Promise.all([
      prisma.facultySchool.findMany({ where: { universityId }, orderBy: { name: "asc" } }),
      prisma.department.findMany({ where: { universityId }, include: { facultySchool: true }, orderBy: { name: "asc" } }),
      prisma.program.findMany({ where: { universityId }, include: { department: true }, orderBy: { name: "asc" } }),
      prisma.academicBatch.findMany({
        where: { universityId },
        include: { program: true },
        orderBy: { startYear: "desc" },
      }),
      prisma.semester.findMany({
        where: { universityId },
        include: { batch: { include: { program: true } } },
        orderBy: { semesterNumber: "asc" },
      }),
      prisma.section.findMany({
        where: { universityId },
        include: { semester: { include: { batch: { include: { program: true } } } } },
        orderBy: { name: "asc" },
      }),
      prisma.course.findMany({ where: { universityId }, include: { department: true }, orderBy: { code: "asc" } }),
      prisma.facultyProfile.findMany({
        where: { universityId },
        include: {
          user: { select: { name: true } },
          department: { select: { code: true } },
          _count: { select: { courseOfferings: true, timetableSlots: true } },
        },
      }),
      prisma.facultyLeaveRequest.findMany({
        where: { faculty: { universityId } },
        include: { faculty: { include: { user: { select: { name: true } } } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.academicEvent.findMany({ where: { universityId }, orderBy: { startDate: "asc" } }),
      prisma.lessonPlan.findMany({
        where: { courseOffering: { universityId } },
        include: { courseOffering: { include: { course: true } } },
        orderBy: [{ unitNumber: "asc" }],
      }),
      prisma.courseOffering.findMany({
        where: { universityId },
        include: {
          course: true,
          section: true,
          semester: true,
          faculty: { include: { user: { select: { name: true } } } },
        },
      }),
      prisma.salaryRecord.findMany({
        where: { faculty: { universityId } },
        include: { faculty: { include: { user: { select: { name: true } } } } },
        orderBy: { createdAt: "desc" },
      }),
    ]);

  return (
    <AcademicsClient
      isAdmin={UNIVERSITY_ADMIN_ROLES.includes(user.role) || tenant.isSupportAccess}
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
        programs: programs.map((p) => ({
          id: p.id,
          name: p.name,
          code: p.code,
          degreeLevel: p.degreeLevel,
          totalCreditsRequired: p.totalCreditsRequired,
          departmentCode: p.department.code,
        })),
        batches: batches.map((b) => ({
          id: b.id,
          name: b.name,
          startYear: b.startYear,
          endYear: b.endYear,
          programCode: b.program.code,
        })),
        semesters: semesters.map((s) => ({
          id: s.id,
          label: s.label,
          semesterNumber: s.semesterNumber,
          batchLabel: `${s.batch.program.code} (${s.batch.name})`,
        })),
        sections: sections.map((sec) => ({
          id: sec.id,
          semesterId: sec.semesterId,
          label: `${sec.semester.batch.program.code} ${sec.semester.label} • Sec ${sec.name}`,
        })),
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
          facultyName: o.faculty.user.name,
          semesterLabel: o.semester.label,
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
