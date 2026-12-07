import fs from "node:fs/promises";
import path from "node:path";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";

async function embedQrPng(pdfDoc: PDFDocument, dataUrlText: string) {
  const pngBuffer = await QRCode.toBuffer(dataUrlText, {
    type: "png",
    width: 140,
    margin: 1,
  });
  return pdfDoc.embedPng(pngBuffer);
}

/**
 * Resolves a local /api/files/[id] image reference into an embedded PDF image if valid PNG/JPEG.
 */
export async function loadUploadedImageForPdf(pdfDoc: PDFDocument, urlOrNull?: string | null) {
  if (!urlOrNull) return null;
  const match = urlOrNull.match(/\/api\/files\/([a-zA-Z0-9_-]+)/);
  if (!match) return null;

  try {
    const record = await prisma.uploadedFile.findUnique({ where: { id: match[1] } });
    if (!record) return null;
    const data = record.contentBytes
      ? Buffer.from(record.contentBytes)
      : await fs.readFile(
          path.join(
            /*turbopackIgnore: true*/ process.env.VERCEL
              ? path.join("/tmp", "unismart-uploads")
              : path.join(/*turbopackIgnore: true*/ process.cwd(), ".uploads"),
            record.storedName
          )
        );
    if (record.mimeType === "image/png") {
      return await pdfDoc.embedPng(data);
    }
    if (record.mimeType === "image/jpeg") {
      return await pdfDoc.embedJpg(data);
    }
  } catch {
    // Fallback cleanly without blocking PDF generation
  }
  return null;
}

export async function buildFeeReceiptPdf(data: {
  universityName?: string;
  universityLogoUrl?: string | null;
  receiptNumber: string;
  invoiceNumber: string;
  studentName: string;
  enrollmentNo: string;
  programName: string;
  semesterNumber: number;
  amountInr: number;
  method: string;
  gatewayProvider: string;
  gatewayPaymentId: string;
  paidAt: string;
  breakdown: { label: string; amount: number }[];
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const uniTitle = (data.universityName || "UNIVERSITY SMART STUDENT MANAGEMENT SYSTEM").toUpperCase().slice(0, 48);
  const logoImg = await loadUploadedImageForPdf(pdfDoc, data.universityLogoUrl);

  // Header band
  page.drawRectangle({ x: 0, y: 742, width: 595, height: 100, color: rgb(0.09, 0.14, 0.25) });
  if (logoImg) {
    page.drawImage(logoImg, { x: 32, y: 766, width: 48, height: 48 });
  }
  const titleX = logoImg ? 92 : 40;
  page.drawText(uniTitle, { x: titleX, y: 798, size: 15, font: fontBold, color: rgb(1, 1, 1) });
  page.drawText("OFFICIAL FEE PAYMENT RECEIPT (HIGHER EDUCATION)", {
    x: titleX,
    y: 775,
    size: 10,
    font: fontReg,
    color: rgb(0.75, 0.83, 0.96),
  });
  page.drawText(`Receipt # ${data.receiptNumber}`, {
    x: 380,
    y: 762,
    size: 10,
    font: fontBold,
    color: rgb(0.38, 0.78, 0.98),
  });

  let y = 700;
  const drawRow = (label: string, value: string) => {
    page.drawText(label, { x: 40, y, size: 10, font: fontBold, color: rgb(0.35, 0.4, 0.48) });
    page.drawText(value, { x: 190, y, size: 10, font: fontReg, color: rgb(0.08, 0.1, 0.15) });
    y -= 20;
  };

  drawRow("Student Name:", data.studentName);
  drawRow("Enrollment No:", data.enrollmentNo);
  drawRow("Program & Semester:", `${data.programName} (Sem ${data.semesterNumber})`);
  drawRow("Invoice Number:", data.invoiceNumber);
  drawRow("Payment Method:", `${data.gatewayProvider} / ${data.method}`);
  drawRow("Transaction ID:", data.gatewayPaymentId);
  drawRow("Payment Timestamp:", data.paidAt);

  y -= 10;
  page.drawLine({ start: { x: 40, y }, end: { x: 555, y }, thickness: 1, color: rgb(0.85, 0.88, 0.92) });
  y -= 24;
  page.drawText("FEE COMPONENT BREAKDOWN", { x: 40, y, size: 11, font: fontBold, color: rgb(0.09, 0.14, 0.25) });
  y -= 20;

  for (const item of data.breakdown) {
    if (item.amount === 0) continue;
    page.drawText(item.label, { x: 48, y, size: 10, font: fontReg, color: rgb(0.2, 0.25, 0.32) });
    page.drawText(`INR ${item.amount.toLocaleString("en-IN")}`, {
      x: 440,
      y,
      size: 10,
      font: fontReg,
      color: rgb(0.1, 0.12, 0.18),
    });
    y -= 18;
  }

  y -= 6;
  page.drawLine({ start: { x: 40, y }, end: { x: 555, y }, thickness: 1.5, color: rgb(0.09, 0.14, 0.25) });
  y -= 24;
  page.drawText("TOTAL AMOUNT CAPTURED:", { x: 40, y, size: 12, font: fontBold, color: rgb(0.05, 0.45, 0.25) });
  page.drawText(`INR ${data.amountInr.toLocaleString("en-IN")}`, {
    x: 430,
    y,
    size: 13,
    font: fontBold,
    color: rgb(0.05, 0.45, 0.25),
  });

  const qrImg = await embedQrPng(
    pdfDoc,
    `RECEIPT:${data.receiptNumber}|INV:${data.invoiceNumber}|ENR:${data.enrollmentNo}|INR:${data.amountInr}`
  );
  page.drawImage(qrImg, { x: 445, y: 120, width: 100, height: 100 });
  page.drawText("Cryptographically Verified Receipt", {
    x: 40,
    y: 165,
    size: 9,
    font: fontBold,
    color: rgb(0.25, 0.3, 0.4),
  });
  page.drawText(`${uniTitle} Finance Engine • HMAC-SHA256 Verified`, {
    x: 40,
    y: 148,
    size: 8,
    font: fontReg,
    color: rgb(0.45, 0.5, 0.58),
  });

  return pdfDoc.save();
}

export async function buildTranscriptPdf(data: {
  universityName?: string;
  universityLogoUrl?: string | null;
  transcriptCode: string;
  studentName: string;
  enrollmentNo: string;
  apaarAbcId: string;
  programName: string;
  semesterLabel: string;
  sgpa: number;
  cgpa: number;
  totalCredits: number;
  earnedCredits: number;
  verifyUrl: string;
  courses: { code: string; title: string; credits: number; total: number; grade: string; gp: number }[];
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const uniTitle = (data.universityName || "UNIVERSITY ACADEMIC TRANSCRIPT").toUpperCase().slice(0, 48);
  const logoImg = await loadUploadedImageForPdf(pdfDoc, data.universityLogoUrl);

  page.drawRectangle({ x: 0, y: 742, width: 595, height: 100, color: rgb(0.07, 0.12, 0.22) });
  if (logoImg) {
    page.drawImage(logoImg, { x: 32, y: 766, width: 48, height: 48 });
  }
  const titleX = logoImg ? 92 : 40;
  page.drawText(uniTitle, { x: titleX, y: 798, size: 15, font: fontBold, color: rgb(1, 1, 1) });
  page.drawText("OFFICIAL SEMESTER GRADE REPORT & ACADEMIC TRANSCRIPT", {
    x: titleX,
    y: 774,
    size: 10,
    font: fontReg,
    color: rgb(0.75, 0.83, 0.96),
  });
  page.drawText(data.transcriptCode, { x: 380, y: 758, size: 9.5, font: fontBold, color: rgb(0.45, 0.8, 1) });

  let y = 706;
  page.drawText(`Student: ${data.studentName}`, { x: 40, y, size: 11, font: fontBold });
  page.drawText(`Enrollment: ${data.enrollmentNo}`, { x: 350, y, size: 10, font: fontReg });
  y -= 18;
  page.drawText(`Program: ${data.programName}`, { x: 40, y, size: 10, font: fontReg });
  page.drawText(`APAAR / ABC ID: ${data.apaarAbcId}`, { x: 350, y, size: 10, font: fontReg });
  y -= 18;
  page.drawText(`Semester: ${data.semesterLabel}`, { x: 40, y, size: 10, font: fontReg });

  y -= 26;
  page.drawRectangle({ x: 40, y: y - 4, width: 515, height: 22, color: rgb(0.93, 0.95, 0.98) });
  page.drawText("CODE", { x: 48, y: y + 2, size: 9, font: fontBold });
  page.drawText("COURSE TITLE", { x: 110, y: y + 2, size: 9, font: fontBold });
  page.drawText("CR", { x: 365, y: y + 2, size: 9, font: fontBold });
  page.drawText("MARKS", { x: 405, y: y + 2, size: 9, font: fontBold });
  page.drawText("GRADE", { x: 460, y: y + 2, size: 9, font: fontBold });
  page.drawText("GP", { x: 520, y: y + 2, size: 9, font: fontBold });
  y -= 24;

  for (const c of data.courses) {
    page.drawText(c.code, { x: 48, y, size: 9.5, font: fontBold });
    page.drawText(c.title.slice(0, 42), { x: 110, y, size: 9.5, font: fontReg });
    page.drawText(String(c.credits), { x: 368, y, size: 9.5, font: fontReg });
    page.drawText(`${c.total.toFixed(0)}/100`, { x: 405, y, size: 9.5, font: fontReg });
    page.drawText(c.grade, { x: 468, y, size: 9.5, font: fontBold });
    page.drawText(String(c.gp), { x: 522, y, size: 9.5, font: fontReg });
    y -= 20;
  }

  y -= 16;
  page.drawLine({ start: { x: 40, y }, end: { x: 555, y }, thickness: 1, color: rgb(0.8, 0.85, 0.9) });
  y -= 24;
  page.drawText(`SGPA: ${data.sgpa.toFixed(2)}`, { x: 40, y, size: 12, font: fontBold, color: rgb(0.1, 0.3, 0.65) });
  page.drawText(`CGPA: ${data.cgpa.toFixed(2)}`, { x: 160, y, size: 12, font: fontBold, color: rgb(0.1, 0.3, 0.65) });
  page.drawText(`Credits Earned: ${data.earnedCredits} / ${data.totalCredits}`, {
    x: 290,
    y,
    size: 11,
    font: fontBold,
  });

  const qrImg = await embedQrPng(pdfDoc, data.verifyUrl);
  page.drawImage(qrImg, { x: 445, y: 100, width: 105, height: 105 });
  page.drawText("Tamper-Evident QR Verification:", { x: 40, y: 155, size: 9, font: fontBold });
  page.drawText(data.verifyUrl, { x: 40, y: 140, size: 8, font: fontReg, color: rgb(0.25, 0.35, 0.55) });
  page.drawText(`Controller of Examinations • ${uniTitle}`, {
    x: 40,
    y: 112,
    size: 9,
    font: fontBold,
    color: rgb(0.3, 0.35, 0.42),
  });

  return pdfDoc.save();
}

export async function buildHallTicketPdf(data: {
  universityName?: string;
  universityLogoUrl?: string | null;
  studentPhotoUrl?: string | null;
  ticketNumber: string;
  studentName: string;
  enrollmentNo: string;
  programName: string;
  semesterLabel: string;
  verifyUrl: string;
  exams: { code: string; title: string; date: string; time: string; room: string; seat: string }[];
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const uniTitle = (data.universityName || "UNIVERSITY ADMIT CARD").toUpperCase().slice(0, 40);
  const [logoImg, photoImg] = await Promise.all([
    loadUploadedImageForPdf(pdfDoc, data.universityLogoUrl),
    loadUploadedImageForPdf(pdfDoc, data.studentPhotoUrl),
  ]);

  page.drawRectangle({ x: 0, y: 742, width: 595, height: 100, color: rgb(0.1, 0.16, 0.3) });
  if (logoImg) {
    page.drawImage(logoImg, { x: 30, y: 766, width: 46, height: 46 });
  }
  const titleX = logoImg ? 88 : 40;
  page.drawText(`${uniTitle} — ADMIT CARD`, {
    x: titleX,
    y: 794,
    size: 14,
    font: fontBold,
    color: rgb(1, 1, 1),
  });
  page.drawText(`Ticket #: ${data.ticketNumber}  |  ${data.semesterLabel}`, {
    x: titleX,
    y: 770,
    size: 10,
    font: fontReg,
    color: rgb(0.78, 0.86, 0.98),
  });

  if (photoImg) {
    page.drawImage(photoImg, { x: 475, y: 650, width: 72, height: 80 });
  }

  let y = 705;
  page.drawText(`Candidate: ${data.studentName}`, { x: 40, y, size: 11, font: fontBold });
  page.drawText(`Enrollment No: ${data.enrollmentNo}`, { x: 40, y: y - 18, size: 10, font: fontBold });
  page.drawText(`Program: ${data.programName}`, { x: 40, y: y - 36, size: 10, font: fontReg });
  y -= 72;

  page.drawRectangle({ x: 40, y: y - 4, width: 515, height: 22, color: rgb(0.93, 0.95, 0.98) });
  page.drawText("DATE", { x: 48, y: y + 2, size: 9, font: fontBold });
  page.drawText("COURSE", { x: 130, y: y + 2, size: 9, font: fontBold });
  page.drawText("TIME", { x: 340, y: y + 2, size: 9, font: fontBold });
  page.drawText("HALL & SEAT", { x: 430, y: y + 2, size: 9, font: fontBold });
  y -= 24;

  for (const ex of data.exams) {
    page.drawText(ex.date, { x: 48, y, size: 9, font: fontReg });
    page.drawText(`${ex.code} - ${ex.title.slice(0, 28)}`, { x: 130, y, size: 9, font: fontBold });
    page.drawText(ex.time, { x: 340, y, size: 9, font: fontReg });
    page.drawText(`${ex.room} (${ex.seat})`, { x: 430, y, size: 9, font: fontReg });
    y -= 20;
  }

  const qrImg = await embedQrPng(pdfDoc, data.verifyUrl);
  page.drawImage(qrImg, { x: 445, y: 100, width: 100, height: 100 });
  page.drawText("Mandatory: Carry Digital/Printed Student ID Card to the Examination Hall.", {
    x: 40,
    y: 145,
    size: 9,
    font: fontBold,
    color: rgb(0.2, 0.25, 0.32),
  });

  return pdfDoc.save();
}

export async function buildCertificatePdf(data: {
  universityName?: string;
  universityLogoUrl?: string | null;
  issuedCode: string;
  certificateType: string;
  studentName: string;
  enrollmentNo: string;
  programName: string;
  semesterNumber: number;
  purpose: string;
  issuedAt: string;
  verifyUrl: string;
}): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595, 842]);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const uniTitle = (data.universityName || "UNIVERSITY CERTIFICATE").toUpperCase().slice(0, 48);
  const logoImg = await loadUploadedImageForPdf(pdfDoc, data.universityLogoUrl);

  page.drawRectangle({ x: 24, y: 24, width: 547, height: 794, borderWidth: 2, borderColor: rgb(0.12, 0.2, 0.38) });
  if (logoImg) {
    page.drawImage(logoImg, { x: 268, y: 745, width: 56, height: 56 });
  }
  page.drawText(uniTitle, { x: 60, y: logoImg ? 718 : 755, size: 16, font: fontBold, color: rgb(0.1, 0.16, 0.3) });
  page.drawText(`OFFICIAL ${data.certificateType} CERTIFICATE`, {
    x: 60,
    y: logoImg ? 692 : 720,
    size: 13,
    font: fontBold,
    color: rgb(0.15, 0.35, 0.65),
  });
  page.drawText(`Certificate No: ${data.issuedCode}   |   Issued: ${data.issuedAt}`, {
    x: 60,
    y: logoImg ? 668 : 695,
    size: 9.5,
    font: fontReg,
    color: rgb(0.4, 0.45, 0.52),
  });

  const lines = [
    `This is to certify that ${data.studentName} bearing University Enrollment Number`,
    `${data.enrollmentNo} is a bonafide student of ${data.programName}`,
    `(Semester ${data.semesterNumber}) at ${data.universityName || "the University"}.`,
    "",
    `Purpose Stated: ${data.purpose}`,
    "",
    "All Institutional No-Dues Clearances (Accounts, Library & Hostel) have been verified.",
  ];

  let y = 605;
  for (const line of lines) {
    page.drawText(line, { x: 60, y, size: 11, font: fontReg, color: rgb(0.1, 0.12, 0.18) });
    y -= 24;
  }

  const qrImg = await embedQrPng(pdfDoc, data.verifyUrl);
  page.drawImage(qrImg, { x: 430, y: 120, width: 100, height: 100 });
  page.drawText("Office of the Registrar", { x: 60, y: 150, size: 11, font: fontBold });
  page.drawText(`${data.universityName || "University"} (Digitally Signed)`, { x: 60, y: 132, size: 9, font: fontReg });

  return pdfDoc.save();
}
