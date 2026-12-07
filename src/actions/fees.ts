"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { InvoiceStatus, PaymentGatewayProvider, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertRoleAction, FINANCE_STAFF_ROLES } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { NotificationService } from "@/lib/notifications";
import { formatDate } from "@/lib/utils";

const invoiceSchema = z.object({
  studentId: z.string().min(1),
  semesterNumber: z.number().int().min(1).max(8),
  tuitionAmount: z.number().int().min(0),
  examAmount: z.number().int().min(0),
  labAmount: z.number().int().min(0),
  hostelAmount: z.number().int().min(0).default(0),
  transportAmount: z.number().int().min(0).default(0),
  scholarshipDiscount: z.number().int().min(0).default(0),
  dueDate: z.string().min(4),
  notes: z.string().optional(),
});

export async function createFeeInvoiceAction(input: z.infer<typeof invoiceSchema>) {
  const actor = await assertRoleAction(FINANCE_STAFF_ROLES);
  const parsed = invoiceSchema.parse(input);
  const totalAmount = Math.max(
    0,
    parsed.tuitionAmount +
      parsed.examAmount +
      parsed.labAmount +
      parsed.hostelAmount +
      parsed.transportAmount -
      parsed.scholarshipDiscount
  );

  const invoice = await prisma.feeInvoice.create({
    data: {
      invoiceNumber: `INV-2026-${Date.now().toString().slice(-6)}`,
      studentId: parsed.studentId,
      semesterNumber: parsed.semesterNumber,
      academicYear: "2026-27",
      tuitionAmount: parsed.tuitionAmount,
      examAmount: parsed.examAmount,
      labAmount: parsed.labAmount,
      hostelAmount: parsed.hostelAmount,
      transportAmount: parsed.transportAmount,
      scholarshipDiscount: parsed.scholarshipDiscount,
      totalAmount,
      dueDate: new Date(parsed.dueDate),
      notes: parsed.notes,
    },
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "FEE_INVOICE_CREATED",
    entityType: "FeeInvoice",
    entityId: invoice.id,
    details: { invoiceNumber: invoice.invoiceNumber, totalAmount },
  });

  revalidatePath("/fees");
  return invoice;
}

export async function recordOfflinePaymentAction(input: {
  invoiceId: string;
  amountInr: number;
  method: "DD" | "NEFT" | "CASH";
  referenceNo: string;
}) {
  const actor = await assertRoleAction(FINANCE_STAFF_ROLES);
  const invoice = await prisma.feeInvoice.findUnique({
    where: { id: input.invoiceId },
    include: { student: { include: { user: { select: { name: true, email: true } } } } },
  });
  if (!invoice) throw new Error("Invoice not found.");

  const provider =
    input.method === "DD"
      ? PaymentGatewayProvider.OFFLINE_DD
      : input.method === "NEFT"
      ? PaymentGatewayProvider.OFFLINE_NEFT
      : PaymentGatewayProvider.CASH;

  const receiptNumber = `RCPT-OFF-${Date.now().toString().slice(-6)}`;

  const payment = await prisma.$transaction(async (tx) => {
    const p = await tx.paymentOrder.create({
      data: {
        invoiceId: invoice.id,
        studentId: invoice.studentId,
        gatewayProvider: provider,
        gatewayOrderId: `offline_${Date.now()}`,
        gatewayPaymentId: input.referenceNo,
        amountInPaise: Math.round(input.amountInr * 100),
        status: PaymentStatus.CAPTURED,
        method: input.method,
        receiptNumber,
        signatureVerified: true,
        paidAt: new Date(),
      },
    });

    const newPaid = invoice.paidAmount + input.amountInr;
    await tx.feeInvoice.update({
      where: { id: invoice.id },
      data: {
        paidAmount: newPaid,
        status: newPaid >= invoice.totalAmount ? InvoiceStatus.PAID : InvoiceStatus.PARTIAL,
      },
    });
    return p;
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "OFFLINE_PAYMENT_VERIFIED",
    entityType: "PaymentOrder",
    entityId: payment.id,
    details: { receiptNumber, method: input.method, referenceNo: input.referenceNo, amountInr: input.amountInr },
  });

  await NotificationService.triggerPaymentReceipt({
    studentName: invoice.student.user.name,
    enrollmentNo: invoice.student.enrollmentNo,
    studentEmail: invoice.student.user.email,
    guardianPhone: invoice.student.guardianPhone,
    receiptNumber,
    invoiceNumber: invoice.invoiceNumber,
    amountInr: input.amountInr,
    method: input.method,
  });

  revalidatePath("/fees");
  revalidatePath("/dashboard");
  return payment;
}

export async function applyFeeWaiverAction(input: {
  invoiceId: string;
  waiverAmount: number;
  reason: string;
}) {
  const actor = await assertRoleAction(FINANCE_STAFF_ROLES);
  const invoice = await prisma.feeInvoice.findUnique({ where: { id: input.invoiceId } });
  if (!invoice) throw new Error("Invoice not found.");

  const newTotal = Math.max(0, invoice.totalAmount - input.waiverAmount);
  await prisma.feeInvoice.update({
    where: { id: invoice.id },
    data: {
      waiverAmount: invoice.waiverAmount + input.waiverAmount,
      totalAmount: newTotal,
      status: invoice.paidAmount >= newTotal ? InvoiceStatus.PAID : invoice.status,
      notes: `${invoice.notes ? invoice.notes + " | " : ""}Waiver: INR ${input.waiverAmount} (${input.reason})`,
    },
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "FEE_WAIVER_APPROVED",
    entityType: "FeeInvoice",
    entityId: invoice.id,
    details: { invoiceNumber: invoice.invoiceNumber, waiverAmount: input.waiverAmount, reason: input.reason },
  });

  revalidatePath("/fees");
}

export async function issueRefundAction(invoiceId: string, reason: string) {
  const actor = await assertRoleAction(FINANCE_STAFF_ROLES);
  const invoice = await prisma.feeInvoice.update({
    where: { id: invoiceId },
    data: {
      status: InvoiceStatus.REFUNDED,
      notes: `Refunded: ${reason}`,
    },
  });

  await prisma.paymentOrder.updateMany({
    where: { invoiceId, status: PaymentStatus.CAPTURED },
    data: { status: PaymentStatus.REFUNDED },
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "FEE_REFUND_ISSUED",
    entityType: "FeeInvoice",
    entityId: invoice.id,
    details: { invoiceNumber: invoice.invoiceNumber, reason },
  });

  revalidatePath("/fees");
}

export async function sendFeeRemindersAction() {
  await assertRoleAction(FINANCE_STAFF_ROLES);
  const dueInvoices = await prisma.feeInvoice.findMany({
    where: { status: { in: [InvoiceStatus.OVERDUE, InvoiceStatus.PARTIAL, InvoiceStatus.PENDING] } },
    take: 10,
    include: { student: { include: { user: { select: { name: true, email: true } } } } },
  });

  for (const inv of dueInvoices) {
    const balance = Math.max(0, inv.totalAmount - inv.paidAmount);
    if (balance <= 0) continue;
    await NotificationService.triggerFeeReminder({
      studentName: inv.student.user.name,
      enrollmentNo: inv.student.enrollmentNo,
      studentEmail: inv.student.user.email,
      guardianPhone: inv.student.guardianPhone,
      invoiceNumber: inv.invoiceNumber,
      balanceInr: balance,
      dueDateLabel: formatDate(inv.dueDate),
    });
  }

  revalidatePath("/notifications");
  return { sent: dueInvoices.length };
}
