import { NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { calculateAttendanceStats } from "@/lib/utils";

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const students = await prisma.student.findMany({
    where: session.user.role === "STUDENT" && session.user.studentId ? { id: session.user.studentId } : {},
    orderBy: { enrollmentNo: "asc" },
    take: 40,
    include: {
      user: { select: { name: true } },
      program: { select: { code: true } },
      attendances: { select: { status: true } },
    },
  });

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

  page.drawRectangle({ x: 0, y: 760, width: 595, height: 82, color: rgb(0.08, 0.14, 0.28) });
  page.drawText("VANGUARD UNIVERSITY — ATTENDANCE SUMMARY REPORT", {
    x: 40,
    y: 805,
    size: 14,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText(`Generated: ${new Date().toISOString().slice(0, 10)}  |  Eligibility Threshold: 75%`, {
    x: 40,
    y: 782,
    size: 9.5,
    font: fontReg,
    color: rgb(0.75, 0.85, 0.98),
  });

  let y = 730;
  page.drawText("ENROLLMENT", { x: 40, y, size: 9, font: fontBold });
  page.drawText("STUDENT NAME", { x: 170, y, size: 9, font: fontBold });
  page.drawText("PROG", { x: 350, y, size: 9, font: fontBold });
  page.drawText("LECTURES", { x: 410, y, size: 9, font: fontBold });
  page.drawText("ATT %", { x: 480, y, size: 9, font: fontBold });
  page.drawText("STATUS", { x: 525, y, size: 9, font: fontBold });
  y -= 18;

  for (const s of students) {
    if (y < 50) break;
    const st = calculateAttendanceStats(s.attendances);
    page.drawText(s.enrollmentNo, { x: 40, y, size: 8.5, font: fontReg });
    page.drawText(s.user.name.slice(0, 26), { x: 170, y, size: 8.5, font: fontReg });
    page.drawText(s.program.code, { x: 350, y, size: 8.5, font: fontReg });
    page.drawText(`${st.present + st.late + st.onDuty + st.medicalLeave}/${st.total}`, { x: 415, y, size: 8.5, font: fontReg });
    page.drawText(`${st.percentage}%`, {
      x: 480,
      y,
      size: 8.5,
      font: fontBold,
      color: st.isShortage ? rgb(0.8, 0.1, 0.1) : rgb(0.05, 0.5, 0.25),
    });
    page.drawText(st.isShortage ? "RISK" : "OK", { x: 528, y, size: 8.5, font: fontBold });
    y -= 16;
  }

  const bytes = await pdfDoc.save();
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": 'inline; filename="vanguard-attendance-report.pdf"',
    },
  });
}
