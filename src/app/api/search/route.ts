import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveAuthorizedTenant } from "@/lib/rbac";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (!q) {
    return NextResponse.json({ students: [], courses: [], invoices: [], drives: [] });
  }

  // SUPER_ADMIN without active Support Access Grant only searches universities
  if (session.user.role === "SUPER_ADMIN") {
    const tenant = await resolveAuthorizedTenant(session.user);
    if (!tenant) {
      return NextResponse.json({ students: [], courses: [], invoices: [], drives: [] });
    }
  }

  const tenant = await resolveAuthorizedTenant(session.user);
  if (!tenant) {
    return NextResponse.json({ students: [], courses: [], invoices: [], drives: [] });
  }

  const isStudent = session.user.role === "STUDENT";
  const isParent = session.user.role === "PARENT";
  const uniWhere = { universityId: tenant.universityId };

  const [students, courses, invoices, drives] = await Promise.all([
    isStudent || isParent
      ? []
      : prisma.student.findMany({
          where: {
            ...uniWhere,
            OR: [
              { enrollmentNo: { contains: q, mode: "insensitive" } },
              { user: { name: { contains: q, mode: "insensitive" } } },
              { apaarAbcId: { contains: q, mode: "insensitive" } },
            ],
          },
          take: 5,
          include: {
            user: { select: { name: true } },
            program: { select: { code: true } },
          },
        }),
    prisma.course.findMany({
      where: {
        ...uniWhere,
        OR: [
          { code: { contains: q, mode: "insensitive" } },
          { title: { contains: q, mode: "insensitive" } },
        ],
      },
      take: 5,
    }),
    isStudent
      ? prisma.feeInvoice.findMany({
          where: {
            ...uniWhere,
            studentId: session.user.studentId ?? "__none__",
            invoiceNumber: { contains: q, mode: "insensitive" },
          },
          take: 5,
        })
      : isParent
      ? prisma.feeInvoice.findMany({
          where: {
            ...uniWhere,
            student: { parentId: session.user.parentId ?? "__none__" },
            invoiceNumber: { contains: q, mode: "insensitive" },
          },
          take: 5,
        })
      : prisma.feeInvoice.findMany({
          where: {
            ...uniWhere,
            OR: [
              { invoiceNumber: { contains: q, mode: "insensitive" } },
              { student: { enrollmentNo: { contains: q, mode: "insensitive" } } },
            ],
          },
          take: 5,
          include: { student: { select: { enrollmentNo: true } } },
        }),
    prisma.placementDrive.findMany({
      where: {
        ...uniWhere,
        OR: [
          { companyName: { contains: q, mode: "insensitive" } },
          { roleTitle: { contains: q, mode: "insensitive" } },
        ],
      },
      take: 4,
    }),
  ]);

  return NextResponse.json({
    students: students.map((s) => ({
      id: s.id,
      label: s.user.name,
      sub: `${s.enrollmentNo} • ${s.program.code} Sem ${s.currentSemester}`,
      href: `/students/${s.id}`,
    })),
    courses: courses.map((c) => ({
      id: c.id,
      label: `${c.code} — ${c.title}`,
      sub: `${c.credits} Credits (${c.lectureHours}-${c.tutorialHours}-${c.practicalHours})`,
      href: isStudent ? `/lms` : `/academics`,
    })),
    invoices: invoices.map((inv) => ({
      id: inv.id,
      label: inv.invoiceNumber,
      sub: `Status: ${inv.status} • INR ${inv.totalAmount}`,
      href: `/fees`,
    })),
    drives: drives.map((d) => ({
      id: d.id,
      label: `${d.companyName} — ${d.roleTitle}`,
      sub: `${d.packageLpa} LPA • Min CGPA ${d.minCgpa}`,
      href: `/placements`,
    })),
  });
}
