import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { resolveAuthorizedTenant, UNIVERSITY_ADMIN_ROLES } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();
  if (!session?.user || !UNIVERSITY_ADMIN_ROLES.includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const tenant = await resolveAuthorizedTenant(session.user);
  if (!tenant) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [university, settings, departments, programs, courses, studentsCount, invoicesCount, auditLogs] =
    await Promise.all([
      prisma.university.findUnique({
        where: { id: tenant.universityId },
        select: { id: true, name: true, shortName: true, code: true, email: true, city: true, state: true },
      }),
      prisma.institutionSetting.findUnique({ where: { universityId: tenant.universityId } }),
      prisma.department.findMany({ where: { universityId: tenant.universityId } }),
      prisma.program.findMany({ where: { universityId: tenant.universityId } }),
      prisma.course.findMany({ where: { universityId: tenant.universityId } }),
      prisma.student.count({ where: { universityId: tenant.universityId } }),
      prisma.feeInvoice.count({ where: { universityId: tenant.universityId } }),
      prisma.auditLog.findMany({
        where: { universityId: tenant.universityId },
        take: 100,
        orderBy: { createdAt: "desc" },
      }),
    ]);

  const snapshot = {
    exportedAt: new Date().toISOString(),
    exportedBy: session.user.email,
    university,
    counts: { studentsCount, invoicesCount, departments: departments.length, courses: courses.length },
    settings,
    departments,
    programs,
    courses,
    recentAuditLogs: auditLogs,
  };

  const filename = `${(university?.code || "university").toLowerCase()}-backup.json`;
  return new NextResponse(JSON.stringify(snapshot, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
