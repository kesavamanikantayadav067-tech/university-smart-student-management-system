import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assertTenantOwnership, resolveAuthorizedTenant } from "@/lib/rbac";
import { loadUploadedImageForPdf } from "@/lib/pdf";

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

  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: {
      university: true,
      user: { select: { name: true } },
      program: { include: { department: true } },
      batch: true,
      section: true,
    },
  });
  if (!student) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }
  await assertTenantOwnership(student.universityId, tenant.universityId, session.user, "IDCard.PDF");

  if (session.user.role === "PARENT" && student.parentId !== session.user.parentId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([430, 270]);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const [logoImg, photoImg] = await Promise.all([
    loadUploadedImageForPdf(pdfDoc, student.university.logoUrl),
    loadUploadedImageForPdf(pdfDoc, student.photoUrl),
  ]);

  page.drawRectangle({ x: 8, y: 8, width: 414, height: 254, borderWidth: 1.5, borderColor: rgb(0.14, 0.3, 0.65) });
  page.drawRectangle({ x: 8, y: 208, width: 414, height: 54, color: rgb(0.08, 0.14, 0.28) });
  if (logoImg) {
    page.drawImage(logoImg, { x: 16, y: 215, width: 38, height: 38 });
  }
  const headerX = logoImg ? 62 : 20;
  page.drawText(student.university.shortName.toUpperCase().slice(0, 32), {
    x: headerX,
    y: 238,
    size: 13,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText("OFFICIAL DIGITAL STUDENT IDENTITY CARD", {
    x: headerX,
    y: 220,
    size: 8.5,
    font: fontReg,
    color: rgb(0.75, 0.85, 0.98),
  });

  if (photoImg) {
    page.drawImage(photoImg, { x: 20, y: 112, width: 72, height: 84 });
  } else {
    page.drawRectangle({ x: 20, y: 112, width: 72, height: 84, borderWidth: 1, borderColor: rgb(0.75, 0.78, 0.84) });
    page.drawText("NO PHOTO", { x: 32, y: 150, size: 8, font: fontReg, color: rgb(0.5, 0.54, 0.6) });
  }

  const infoX = 104;
  page.drawText(student.user.name, { x: infoX, y: 182, size: 12.5, font: fontBold, color: rgb(0.05, 0.08, 0.14) });
  page.drawText(`Enrollment: ${student.enrollmentNo}`, { x: infoX, y: 164, size: 9, font: fontBold, color: rgb(0.14, 0.35, 0.72) });
  page.drawText(`Program: ${student.program.code} (Sem ${student.currentSemester} - ${student.section.name})`, { x: infoX, y: 148, size: 8.5, font: fontReg });
  page.drawText(`Batch: ${student.batch.name} | Blood: ${student.bloodGroup}`, { x: infoX, y: 133, size: 8.5, font: fontReg });
  page.drawText(`APAAR/ABC: ${student.apaarAbcId}`, { x: infoX, y: 118, size: 8.5, font: fontReg });
  page.drawText(`Valid Until: May ${student.batch.endYear}`, { x: 20, y: 84, size: 8.5, font: fontBold, color: rgb(0.1, 0.45, 0.25) });
  page.drawText(`Verified by ${student.university.code} Registrar • HMAC-SHA256`, {
    x: 20,
    y: 24,
    size: 7.5,
    font: fontReg,
    color: rgb(0.45, 0.5, 0.58),
  });

  const verifyUrl = `${req.nextUrl.origin}/verify/student/${encodeURIComponent(student.enrollmentNo)}?sig=${student.qrSignature}`;
  const qrPng = await QRCode.toBuffer(verifyUrl, { type: "png", width: 120, margin: 1 });
  const qrImg = await pdfDoc.embedPng(qrPng);
  page.drawImage(qrImg, { x: 316, y: 78, width: 92, height: 92 });
  page.drawText("SCAN TO VERIFY", { x: 328, y: 65, size: 7, font: fontBold, color: rgb(0.35, 0.4, 0.48) });

  const bytes = await pdfDoc.save();
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${student.enrollmentNo}-ID-CARD.pdf"`,
    },
  });
}
