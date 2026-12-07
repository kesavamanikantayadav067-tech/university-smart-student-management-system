import { requireTenantContext, UNIVERSITY_ADMIN_ROLES } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { calculateAttendanceStats, getDayLabel } from "@/lib/utils";
import { ParentClient } from "@/components/parent/parent-client";

export const dynamic = "force-dynamic";

export default async function ParentPortalPage() {
  const { user, universityId } = await requireTenantContext(["PARENT", ...UNIVERSITY_ADMIN_ROLES]);

  const parent = user.parentId
    ? await prisma.parentProfile.findFirst({ where: { id: user.parentId, universityId } })
    : await prisma.parentProfile.findFirst({ where: { universityId } });

  const [students, facultyList, messages] = await Promise.all([
    parent
      ? prisma.student.findMany({
          where: { universityId, parentId: parent.id },
          include: {
            user: { select: { name: true } },
            program: true,
            section: {
              include: {
                timetableSlots: {
                  orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
                  include: { courseOffering: { include: { course: true } } },
                },
                courseOfferings: {
                  include: {
                    course: true,
                    assignments: { include: { submissions: true } },
                  },
                },
              },
            },
            attendances: { select: { status: true } },
            examMarks: {
              where: { isPublished: true },
              include: { courseOffering: { include: { course: true } } },
            },
            feeInvoices: {
              include: { paymentOrders: { where: { status: "CAPTURED" }, take: 1 } },
            },
          },
        })
      : Promise.resolve([]),
    prisma.facultyProfile.findMany({
      where: { universityId },
      include: { user: { select: { name: true } }, department: { select: { code: true } } },
    }),
    parent
      ? prisma.parentMessage.findMany({
          where: { parentId: parent.id, student: { universityId } },
          orderBy: { createdAt: "desc" },
          include: {
            student: { include: { user: { select: { name: true } } } },
            faculty: { include: { user: { select: { name: true } } } },
          },
        })
      : Promise.resolve([]),
  ]);

  return (
    <ParentClient
      childrenList={students.map((s) => {
        const stats = calculateAttendanceStats(s.attendances);
        return {
          id: s.id,
          name: s.user.name,
          enrollmentNo: s.enrollmentNo,
          programName: s.program.name,
          semester: s.currentSemester,
          sectionName: s.section.name,
          cgpa: s.cgpa,
          activeBacklogs: s.activeBacklogs,
          attendancePct: stats.percentage,
          isShortage: stats.isShortage,
          marks: s.examMarks.map((m) => ({
            code: m.courseOffering.course.code,
            title: m.courseOffering.course.title,
            total: m.totalMarks,
            grade: m.letterGrade,
          })),
          invoices: s.feeInvoices.map((inv) => ({
            id: inv.id,
            invoiceNumber: inv.invoiceNumber,
            totalAmount: inv.totalAmount,
            paidAmount: inv.paidAmount,
            status: inv.status,
            receiptId: inv.paymentOrders[0]?.id ?? null,
          })),
          assignments: s.section.courseOfferings.flatMap((off) =>
            off.assignments.map((a) => {
              const sub = a.submissions.find((sb) => sb.studentId === s.id);
              return {
                title: a.title,
                courseCode: off.course.code,
                dueDate: a.dueDate.toISOString(),
                status: sub?.status ?? "PENDING",
                marksAwarded: sub?.marksAwarded ?? null,
              };
            })
          ),
          timetable: s.section.timetableSlots.map((slot) => ({
            day: getDayLabel(slot.dayOfWeek),
            time: `${slot.startTime}-${slot.endTime}`,
            course: `${slot.courseOffering.course.code} — ${slot.courseOffering.course.title}`,
            room: slot.roomNumber,
          })),
        };
      })}
      facultyList={facultyList.map((f) => ({
        id: f.id,
        name: f.user.name,
        department: f.department.code,
      }))}
      messages={messages.map((m) => ({
        id: m.id,
        studentName: m.student.user.name,
        facultyName: m.faculty.user.name,
        subject: m.subject,
        message: m.message,
        replyText: m.replyText,
        createdAt: m.createdAt.toISOString(),
      }))}
    />
  );
}
