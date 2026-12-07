import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { InvoiceStatus, PaymentStatus } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getPaymentAdapter } from "@/lib/payments";
import { logAudit } from "@/lib/audit";
import { buildFeeReceiptPdf } from "@/lib/pdf";
import { NotificationService } from "@/lib/notifications";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { assertTenantOwnership, resolveAuthorizedTenant } from "@/lib/rbac";

const verifySchema = z.object({
  gatewayOrderId: z.string().min(1),
  gatewayPaymentId: z.string().min(1),
  signature: z.string().min(1),
  method: z.enum(["UPI", "CARD", "NETBANKING"]).optional().default("UPI"),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const tenant = await resolveAuthorizedTenant(session.user);
  if (!tenant) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`pay-verify:${session.user.id}:${ip}`, 25, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const parsed = verifySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid verification payload" }, { status: 400 });
  }

  const order = await prisma.paymentOrder.findUnique({
    where: { gatewayOrderId: parsed.data.gatewayOrderId },
    include: {
      university: {
        select: {
          code: true,
          name: true,
          shortName: true,
          logoUrl: true,
          razorpayKeyId: true,
          razorpayKeySecret: true,
          stripePublishableKey: true,
          stripeSecretKey: true,
        },
      },
      invoice: true,
      student: {
        include: {
          user: { select: { name: true, email: true } },
          program: { select: { name: true } },
        },
      },
    },
  });

  if (!order) {
    return NextResponse.json({ error: "Payment order not found" }, { status: 404 });
  }
  await assertTenantOwnership(order.universityId, tenant.universityId, session.user, "Payment.Verify");

  if (order.status === PaymentStatus.CAPTURED) {
    return NextResponse.json({
      success: true,
      alreadyCaptured: true,
      paymentId: order.id,
      receiptNumber: order.receiptNumber,
    });
  }

  const adapter = getPaymentAdapter(order.gatewayProvider);
  const payload = `${parsed.data.gatewayOrderId}|${parsed.data.gatewayPaymentId}`;
  const isValid = adapter.verifySignature(payload, parsed.data.signature, order.university);

  if (!isValid) {
    await prisma.paymentOrder.update({
      where: { id: order.id },
      data: { status: PaymentStatus.FAILED, signatureVerified: false },
    });
    return NextResponse.json(
      { error: "Cryptographic HMAC-SHA256 signature verification failed" },
      { status: 400 }
    );
  }

  const paidInr = Math.round(order.amountInPaise / 100);
  const receiptNumber = `RCPT-${order.university.code}-${Date.now().toString().slice(-6)}`;

  const result = await prisma.$transaction(async (tx) => {
    const updatedOrder = await tx.paymentOrder.update({
      where: { id: order.id },
      data: {
        gatewayPaymentId: parsed.data.gatewayPaymentId,
        status: PaymentStatus.CAPTURED,
        method: parsed.data.method,
        receiptNumber,
        signatureVerified: true,
        paidAt: new Date(),
      },
    });

    const newPaidAmount = order.invoice.paidAmount + paidInr;
    const newStatus =
      newPaidAmount >= order.invoice.totalAmount ? InvoiceStatus.PAID : InvoiceStatus.PARTIAL;

    const updatedInvoice = await tx.feeInvoice.update({
      where: { id: order.invoiceId },
      data: {
        paidAmount: newPaidAmount,
        status: newStatus,
      },
    });

    if (newStatus === InvoiceStatus.PAID) {
      await tx.hallTicket.updateMany({
        where: {
          universityId: tenant.universityId,
          studentId: order.studentId,
          blockReason: { contains: "Overdue" },
        },
        data: {
          isEligible: true,
          blockReason: null,
        },
      });
    }

    return { updatedOrder, updatedInvoice };
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: session.user.id,
    actorEmail: session.user.email,
    actorRole: session.user.role,
    action: "PAYMENT_CAPTURED",
    entityType: "PaymentOrder",
    entityId: result.updatedOrder.id,
    details: {
      receiptNumber,
      invoiceNumber: order.invoice.invoiceNumber,
      amountInr: paidInr,
      method: parsed.data.method,
      signatureVerified: true,
    },
    ipAddress: ip,
  });

  try {
    const pdfBytes = await buildFeeReceiptPdf({
      universityName: order.university.name,
      universityLogoUrl: order.university.logoUrl,
      receiptNumber,
      invoiceNumber: order.invoice.invoiceNumber,
      studentName: order.student.user.name,
      enrollmentNo: order.student.enrollmentNo,
      programName: order.student.program.name,
      semesterNumber: order.invoice.semesterNumber,
      amountInr: paidInr,
      method: parsed.data.method,
      gatewayProvider: order.gatewayProvider,
      gatewayPaymentId: parsed.data.gatewayPaymentId,
      paidAt: new Date().toISOString(),
      breakdown: [
        { label: "Tuition Fee", amount: order.invoice.tuitionAmount },
        { label: "Examination Fee", amount: order.invoice.examAmount },
        { label: "Laboratory Fee", amount: order.invoice.labAmount },
        { label: "Hostel & Mess", amount: order.invoice.hostelAmount },
        { label: "Campus Transport", amount: order.invoice.transportAmount },
        { label: "Library Fine", amount: order.invoice.libraryFineAmount },
        { label: "Late Fee", amount: order.invoice.lateFeeAmount },
      ],
    });

    await NotificationService.triggerPaymentReceipt({
      universityId: tenant.universityId,
      universityName: order.university.shortName,
      studentName: order.student.user.name,
      enrollmentNo: order.student.enrollmentNo,
      studentEmail: order.student.user.email,
      guardianPhone: order.student.guardianPhone,
      receiptNumber,
      invoiceNumber: order.invoice.invoiceNumber,
      amountInr: paidInr,
      method: parsed.data.method,
      pdfBytes,
    });
  } catch (notifyErr) {
    console.error("Receipt notification warning:", notifyErr);
  }

  return NextResponse.json({
    success: true,
    paymentId: result.updatedOrder.id,
    receiptNumber,
    invoiceStatus: result.updatedInvoice.status,
  });
}
