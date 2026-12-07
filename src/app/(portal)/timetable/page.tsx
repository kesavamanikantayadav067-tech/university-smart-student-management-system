import { requireUser } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { TimetableClient } from "@/components/timetable/timetable-client";

export const dynamic = "force-dynamic";

export default async function TimetablePage() {
  const user = await requireUser();

  const [slots, offerings] = await Promise.all([
    prisma.timetableSlot.findMany({
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
      include: {
        courseOffering: { include: { course: true } },
        faculty: { include: { user: { select: { name: true } } } },
        section: { include: { semester: true } },
      },
    }),
    prisma.courseOffering.findMany({
      include: {
        course: true,
        section: { include: { semester: true } },
        faculty: { include: { user: { select: { name: true } } } },
      },
    }),
  ]);

  return (
    <TimetableClient
      canEdit={user.role === "SUPER_ADMIN" || user.role === "FACULTY"}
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
