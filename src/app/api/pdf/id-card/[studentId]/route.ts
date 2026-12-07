import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ studentId: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { studentId } = await params;
  if (session.user.role === "STUDENT" && session.user.studentId !== studentId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: {
      user: { select: { name: true } },
      program: { include: { department: true } },
      batch: true,
      section: true,
    },
  });
  if (!student) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([420, 265]); // Landscape ID card size
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Card border & header
  page.drawRectangle({ x: 8, y: 8, width: 404, height: 249, borderWidth: 1.5, borderColor: rgb(0.14, 0.3, 0.65) });
  page.drawRectangle({ x: 8, y: 205, width: 404, height: 52, color: rgb(0.08, 0.14, 0.28) });
  page.drawText("VANGUARD UNIVERSITY", { x: 22, y: 234, size: 14, font: fontBold, color: rgb(1, 1, 1) });
  page.drawText("OFFICIAL DIGITAL STUDENT IDENTITY CARD", { x: 22, y: 217, size: 8.5, font: fontReg, color: rgb(0.75, 0.85, 0.98) });

  page.drawText(student.user.name, { x: 22, y: 175, size: 13, font: fontBold, color: rgb(0.05, 0.08, 0.14) });
  page.drawText(`Enrollment: ${student.enrollmentNo}`, { x: 22, y: 155, size: 9.5, font: fontBold, color: rgb(0.14, 0.35, 0.72) });
  page.drawText(`Program: ${student.program.code} (Sem ${student.currentSemester} - ${student.section.name})`, { x: 22, y: 138, size: 9, font: fontReg });
  page.drawText(`Batch: ${student.batch.name}   |   Blood Group: ${student.bloodGroup}`, { x: 22, y: 122, size: 9, font: fontReg });
  page.drawText(`APAAR/ABC ID: ${student.apaarAbcId}`, { x: 22, y: 106, size: 9, font: fontReg });
  page.drawText(`Valid Until: May ${student.batch.endYear}`, { x: 22, y: 88, size: 9, font: fontBold, color: rgb(0.1, 0.45, 0.25) });
  page.drawText("Authorized by Office of the Registrar • HMAC-SHA256 Signed", { x: 22, y: 24, size: 7.5, font: fontReg, color: rgb(0.45, 0.5, 0.58) });

  const verifyUrl = `${req.nextUrl.origin}/verify/student/${encodeURIComponent(student.enrollmentNo)}?sig=${student.qrSignature}`;
  const qrPng = await QRCode.toBuffer(verifyUrl, { type: "png", width: 120, margin: 1 });
  const qrImg = await pdfDoc.embedPng(qrPng);
  page.drawImage(qrImg, { x: 295, y: 82, width: 98, height: 98 });
  page.drawText("SCAN QR TO VERIFY", { x: 304, y: 69, size: 7, font: fontBold, color: rgb(0.35, 0.4, 0.48) });

  const bytes = await pdfDoc.save();
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${student.enrollmentNo}-ID-CARD.pdf"`,
    },
  });
}
