import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { csvCell } from "@/lib/security";

export async function GET() {
  const session = await auth();
  if (!session?.user || session.user.role !== "SUPER_ADMIN" || session.user.universityId !== null) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const universities = await prisma.university.findMany({
    where: { deletedAt: null },
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: {
          students: true,
          facultyProfiles: true,
          departments: true,
          courses: true,
        },
      },
    },
  });

  const headers = [
    "Code",
    "Name",
    "ShortName",
    "Status",
    "City",
    "State",
    "Email",
    "Plan",
    "ActiveStudentsCount",
    "FacultyCount",
    "DepartmentsCount",
    "CoursesCount",
    "CreatedAt",
  ];

  const rows = universities.map((u) =>
    [
      u.code,
      u.name,
      u.shortName,
      u.status,
      u.city,
      u.state,
      u.email,
      u.subscriptionPlan,
      u._count.students,
      u._count.facultyProfiles,
      u._count.departments,
      u._count.courses,
      u.createdAt.toISOString(),
    ]
      .map(csvCell)
      .join(",")
  );

  return new NextResponse([headers.join(","), ...rows].join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="platform-universities-report.csv"',
    },
  });
}
