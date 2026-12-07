import { requireTenantContext, TEACHING_ROLES } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { TimetableClient } from "@/components/timetable/timetable-client";

export const dynamic = "force-dynamic";

export default async function TimetablePage() {
  const { user, universityId } = await requireTenantContext();

  const [slots, offerings] = await Promise.all([
    prisma.timetableSlot.findMany({
      where: { universityId },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      include: {
        courseOffering: { include: { course: true } },
        faculty: { include: { user: { select: { name: true } } } },
        section: { include: { semester: true } },
      },
    }),
    prisma.courseOffering.findMany({
      where: { universityId },
      include: {
        course: true,
        section: { include: { semester: true } },
        faculty: { include: { user: { select: { name: true } } } },
      },
    }),
  ]);

  return (
    <TimetableClient
      canEdit={TEACHING_ROLES.includes(user.role)}
      slots={slots.map((s) => ({
        id: s.id,
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
        roomNumber: s.roomNumber,
        slotType: s.slotType,
        courseCode: s.courseOffering.course.code,
        courseTitle: s.courseOffering.course.title,
        facultyName: s.faculty.user.name,
        sectionLabel: `${s.section.semester.label} • Sec ${s.section.name}`,
      }))}
      offerings={offerings.map((o) => ({
        id: o.id,
        label: `${o.course.code} (${o.course.title}) — Sec ${o.section.name} • ${o.faculty.user.name}`,
      }))}
    />
  );
}
