import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildHallTicketPdf } from "@/lib/pdf";
import { formatDate } from "@/lib/utils";
import { assertTenantOwnership, resolveAuthorizedTenant } from "@/lib/rbac";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const tenant = await resolveAuthorizedTenant(session.user);
  if (!tenant) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { studentId } = await params;
  if (session.user.role === "STUDENT" && session.user.studentId !== studentId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const hallTicket = await prisma.hallTicket.findFirst({
    where: { studentId, universityId: tenant.universityId },
    orderBy: { issuedAt: "desc" },
    include: {
      university: { select: { name: true, logoUrl: true } },
      semester: {
        include: {
          examSchedules: {
            include: { course: true },
            orderBy: { examDate: "asc" },
          },
        },
      },
      student: {
        include: {
          user: { select: { name: true } },
          program: { select: { name: true } },
        },
      },
    },
  });

  if (!hallTicket) {
    return NextResponse.json({ error: "Hall ticket not found" }, { status: 404 });
  }
  await assertTenantOwnership(hallTicket.universityId, tenant.universityId, session.user, "HallTicket.PDF");

  if (!hallTicket.isEligible && !hallTicket.registrarExempted) {
    return NextResponse.json(
      { error: `Hall ticket locked: ${hallTicket.blockReason}` },
      { status: 403 }
    );
  }

  const origin = req.nextUrl.origin;
  const verifyUrl = `${origin}/verify/student/${encodeURIComponent(hallTicket.student.enrollmentNo)}?sig=${hallTicket.student.qrSignature}`;

  const pdfBytes = await buildHallTicketPdf({
    universityName: hallTicket.university.name,
    universityLogoUrl: hallTicket.university.logoUrl,
    studentPhotoUrl: hallTicket.student.photoUrl,
    ticketNumber: hallTicket.ticketNumber,
    studentName: hallTicket.student.user.name,
    enrollmentNo: hallTicket.student.enrollmentNo,
    programName: hallTicket.student.program.name,
    semesterLabel: hallTicket.semester.label,
    verifyUrl,
    exams: hallTicket.semester.examSchedules.map((ex) => ({
      code: ex.course.code,
      title: ex.course.title,
      date: formatDate(ex.examDate),
      time: `${ex.startTime}-${ex.endTime}`,
      room: ex.roomNumber,
      seat: ex.seatRange,
    })),
  });

  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${hallTicket.ticketNumber}.pdf"`,
    },
  });
}
