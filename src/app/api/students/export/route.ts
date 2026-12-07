import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveAuthorizedTenant, STUDENT_DIRECTORY_ROLES } from "@/lib/rbac";
import { csvCell } from "@/lib/security";

export async function GET() {
  const session = await auth();
  if (!session?.user || !STUDENT_DIRECTORY_ROLES.includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const tenant = await resolveAuthorizedTenant(session.user);
  if (!tenant) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const students = await prisma.student.findMany({
    where: { universityId: tenant.universityId },
    orderBy: { enrollmentNo: "asc" },
    include: {
      user: { select: { name: true, email: true } },
      program: { select: { code: true } },
      section: { select: { name: true } },
    },
  });

  const headers = [
    "EnrollmentNo",
    "APAAR_ABC_ID",
    "Name",
    "Email",
    "Program",
    "Semester",
    "Section",
    "CGPA",
    "ActiveBacklogs",
    "Quota",
    "GuardianName",
    "GuardianPhone",
    "Status",
  ];

  const rows = students.map((s) =>
    [
      s.enrollmentNo,
      s.apaarAbcId,
      s.user.name,
      s.user.email,
      s.program.code,
      s.currentSemester,
      s.section.name,
      s.cgpa,
      s.activeBacklogs,
      s.categoryQuota,
      s.guardianName,
      s.guardianPhone,
      s.status,
    ]
      .map(csvCell)
      .join(",")
  );

  const csv = [headers.join(","), ...rows].join("\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="university-students-export.csv"',
    },
  });
}
