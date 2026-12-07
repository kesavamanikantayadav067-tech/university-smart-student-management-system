import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { EXECUTIVE_ADMIN_ROLES } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();
  if (!session?.user || !EXECUTIVE_ADMIN_ROLES.includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [settings, departments, programs, courses, studentsCount, invoicesCount, auditLogs] = await Promise.all([
    prisma.institutionSetting.findUnique({ where: { key: "DEFAULT" } }),
    prisma.department.findMany(),
    prisma.program.findMany(),
    prisma.course.findMany(),
    prisma.student.count(),
    prisma.feeInvoice.count(),
    prisma.auditLog.findMany({ take: 50, orderBy: { createdAt: "desc" } }),
  ]);

  const snapshot = {
    exportedAt: new Date().toISOString(),
    exportedBy: session.user.email,
    counts: { studentsCount, invoicesCount, departments: departments.length, courses: courses.length },
    settings,
    departments,
    programs,
    courses,
    recentAuditLogs: auditLogs,
  };

  return new NextResponse(JSON.stringify(snapshot, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": 'attachment; filename="vanguard-erp-backup.json"',
    },
  });
}
