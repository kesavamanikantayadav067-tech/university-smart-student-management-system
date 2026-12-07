import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();
  if (!session?.user || session.user.role === "STUDENT") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const students = await prisma.student.findMany({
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
      .map((val) => `"${String(val ?? "").replace(/"/g, '""')}"`)
      .join(",")
  );

  const csv = [headers.join(","), ...rows].join("\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="vanguard-students-export.csv"',
    },
  });
}
