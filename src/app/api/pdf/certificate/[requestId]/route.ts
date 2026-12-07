import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildCertificatePdf } from "@/lib/pdf";
import { formatDate } from "@/lib/utils";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ requestId: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { requestId } = await params;
  const cert = await prisma.certificateRequest.findUnique({
    where: { id: requestId },
    include: {
      student: {
        include: {
          user: { select: { name: true } },
          program: { select: { name: true } },
        },
      },
    },
  });

  if (!cert || cert.status !== "ISSUED") {
    return NextResponse.json({ error: "Issued certificate not found" }, { status: 404 });
  }

  if (session.user.role === "STUDENT" && session.user.studentId !== cert.studentId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const origin = req.nextUrl.origin;
  const verifyUrl = `${origin}/verify/student/${cert.student.enrollmentNo}?sig=${cert.student.qrSignature}`;

  const pdfBytes = await buildCertificatePdf({
    issuedCode: cert.issuedCode || cert.requestNumber,
    certificateType: cert.certificateType,
    studentName: cert.student.user.name,
    enrollmentNo: cert.student.enrollmentNo,
    programName: cert.student.program.name,
    semesterNumber: cert.student.currentSemester,
    purpose: cert.purpose,
    issuedAt: formatDate(cert.issuedAt || cert.createdAt),
    verifyUrl,
  });

  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${cert.issuedCode || cert.requestNumber}.pdf"`,
    },
  });
}
