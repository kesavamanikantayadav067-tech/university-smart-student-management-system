import { HOSTEL_STAFF_ROLES, requireTenantContext, TRANSPORT_STAFF_ROLES } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { CampusClient } from "@/components/campus/campus-client";

export const dynamic = "force-dynamic";

export default async function CampusPage() {
  const allowed = Array.from(new Set([...HOSTEL_STAFF_ROLES, ...TRANSPORT_STAFF_ROLES, "STUDENT" as const]));
  const { user, universityId } = await requireTenantContext(allowed);
  const canManage = HOSTEL_STAFF_ROLES.includes(user.role) || TRANSPORT_STAFF_ROLES.includes(user.role);
  const isStudent = user.role === "STUDENT";

  const [blocks, allotments, routes, transportSubs, students, visitors, maintenances] = await Promise.all([
    prisma.hostelBlock.findMany({ where: { universityId }, include: { rooms: { orderBy: { roomNumber: "asc" } } } }),
    prisma.hostelAllotment.findMany({
      where: {
        isActive: true,
        student: { universityId },
        ...(isStudent && user.studentId ? { studentId: user.studentId } : {}),
      },
      include: {
        student: { include: { user: { select: { name: true } } } },
        room: { include: { block: true } },
      },
    }),
    prisma.transportRoute.findMany({
      where: { universityId },
      include: { _count: { select: { subscriptions: true } } },
    }),
    prisma.transportSubscription.findMany({
      where: {
        isActive: true,
        student: { universityId },
        ...(isStudent && user.studentId ? { studentId: user.studentId } : {}),
      },
      include: {
        student: { include: { user: { select: { name: true } } } },
        route: true,
      },
    }),
    canManage
      ? prisma.student.findMany({
          where: { universityId },
          take: 50,
          orderBy: { enrollmentNo: "asc" },
          include: { user: { select: { name: true } } },
        })
      : Promise.resolve([]),
    prisma.hostelVisitor.findMany({
      where: {
        block: { universityId },
        ...(isStudent && user.studentId ? { studentId: user.studentId } : {}),
      },
      orderBy: { checkInAt: "desc" },
      take: 20,
      include: { block: true, student: { include: { user: { select: { name: true } } } } },
    }),
    prisma.vehicleMaintenance.findMany({
      where: { route: { universityId } },
      orderBy: { serviceDate: "desc" },
      take: 20,
      include: { route: true },
    }),
  ]);

  return (
    <CampusClient
      data={{
        canManage,
        students: students.map((s) => ({ id: s.id, name: s.user.name, enrollmentNo: s.enrollmentNo })),
        blocks,
        allotments: allotments.map((a) => ({
          id: a.id,
          studentName: a.student.user.name,
          enrollmentNo: a.student.enrollmentNo,
          blockName: a.room.block.name,
          roomNumber: a.room.roomNumber,
          bedNumber: a.bedNumber,
          messPlan: a.messPlan,
          messFee: a.messSemesterFee,
        })),
        routes: routes.map((r) => ({
          id: r.id,
          routeCode: r.routeCode,
          routeName: r.routeName,
          vehicleNo: r.vehicleNo,
          driverName: r.driverName,
          stops: r.stops,
          semesterFee: r.semesterFee,
          subscriberCount: r._count.subscriptions,
        })),
        transportSubs: transportSubs.map((t) => ({
          id: t.id,
          studentName: t.student.user.name,
          enrollmentNo: t.student.enrollmentNo,
          routeCode: t.route.routeCode,
          routeName: t.route.routeName,
          boardingStop: t.boardingStop,
        })),
        visitors: visitors.map((v) => ({
          id: v.id,
          visitorName: v.visitorName,
          relation: v.relation,
          studentName: v.student.user.name,
          blockName: v.block.name,
          purpose: v.purpose,
          checkInAt: v.checkInAt.toISOString(),
        })),
        maintenances: maintenances.map((m) => ({
          id: m.id,
          routeCode: m.route.routeCode,
          vehicleNo: m.route.vehicleNo,
          serviceType: m.serviceType,
          serviceDate: m.serviceDate.toISOString(),
          costInr: m.costInr,
          odometerKm: m.odometerKm,
        })),
      }}
    />
  );
}
