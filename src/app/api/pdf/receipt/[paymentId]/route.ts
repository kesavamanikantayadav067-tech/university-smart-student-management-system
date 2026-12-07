import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildFeeReceiptPdf } from "@/lib/pdf";
import { formatDateTime } from "@/lib/utils";
import { assertTenantOwnership, resolveAuthorizedTenant } from "@/lib/rbac";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ paymentId: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const tenant = await resolveAuthorizedTenant(session.user);
  if (!tenant) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { paymentId } = await params;
  const payment = await prisma.paymentOrder.findUnique({
    where: { id: paymentId },
    include: {
      university: { select: { name: true, logoUrl: true } },
      invoice: true,
      student: {
        include: {
          user: { select: { name: true } },
          program: { select: { name: true } },
        },
      },
    },
  });

  if (!payment || payment.status !== "CAPTURED") {
    return NextResponse.json({ error: "Receipt not found" }, { status: 404 });
  }
  await assertTenantOwnership(payment.universityId, tenant.universityId, session.user, "Receipt.PDF");

  if (session.user.role === "STUDENT" && session.user.studentId !== payment.studentId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const pdfBytes = await buildFeeReceiptPdf({
    universityName: payment.university.name,
    universityLogoUrl: payment.university.logoUrl,
    receiptNumber: payment.receiptNumber || payment.gatewayOrderId,
    invoiceNumber: payment.invoice.invoiceNumber,
    studentName: payment.student.user.name,
    enrollmentNo: payment.student.enrollmentNo,
    programName: payment.student.program.name,
    semesterNumber: payment.invoice.semesterNumber,
    amountInr: Math.round(payment.amountInPaise / 100),
    method: payment.method || "UPI",
    gatewayProvider: payment.gatewayProvider,
    gatewayPaymentId: payment.gatewayPaymentId || payment.gatewayOrderId,
    paidAt: formatDateTime(payment.paidAt || payment.createdAt),
    breakdown: [
      { label: "Tuition Fee", amount: payment.invoice.tuitionAmount },
      { label: "Examination Fee", amount: payment.invoice.examAmount },
      { label: "Laboratory Fee", amount: payment.invoice.labAmount },
      { label: "Hostel & Mess", amount: payment.invoice.hostelAmount },
      { label: "Campus Transport", amount: payment.invoice.transportAmount },
      { label: "Library Fine", amount: payment.invoice.libraryFineAmount },
      { label: "Late Fee", amount: payment.invoice.lateFeeAmount },
    ],
  });

  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${payment.receiptNumber || "receipt"}.pdf"`,
    },
  });
}
