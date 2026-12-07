import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  if (!q) {
    return NextResponse.json({ students: [], courses: [], invoices: [], drives: [] });
  }

  const isStudent = session.user.role === "STUDENT";

  const [students, courses, invoices, drives] = await Promise.all([
    isStudent
      ? []
      : prisma.student.findMany({
          where: {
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
            studentId: session.user.studentId ?? "__none__",
            invoiceNumber: { contains: q, mode: "insensitive" },
          },
          take: 5,
        })
      : prisma.feeInvoice.findMany({
          where: {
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
