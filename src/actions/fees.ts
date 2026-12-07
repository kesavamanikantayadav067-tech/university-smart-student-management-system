"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { InvoiceStatus, PaymentGatewayProvider, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertTenantAction, assertTenantOwnership, FINANCE_STAFF_ROLES } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { NotificationService } from "@/lib/notifications";
import { formatDate } from "@/lib/utils";

const invoiceSchema = z.object({
  studentId: z.string().min(1),
  semesterNumber: z.number().int().min(1).max(10),
  tuitionAmount: z.number().int().min(0),
  examAmount: z.number().int().min(0),
  labAmount: z.number().int().min(0),
  hostelAmount: z.number().int().min(0).default(0),
  transportAmount: z.number().int().min(0).default(0),
  scholarshipDiscount: z.number().int().min(0).default(0),
  dueDate: z.string().min(4),
  notes: z.string().optional(),
});

export async function createFeeStructureAction(input: {
  programId: string;
  semesterNumber: number;
  tuitionFee: number;
  examFee: number;
  labFee: number;
  libraryFee: number;
  dueDate: string;
}) {
  const tenant = await assertTenantAction(FINANCE_STAFF_ROLES);
  const program = await prisma.program.findUnique({ where: { id: input.programId } });
  if (!program) throw new Error("Program not found.");
  await assertTenantOwnership(program.universityId, tenant.universityId, tenant.user, "FeeStructure.Program");

  const fs = await prisma.feeStructure.upsert({
    where: {
      programId_semesterNumber: {
        programId: program.id,
        semesterNumber: input.semesterNumber,
      },
    },
    update: {
      tuitionFee: input.tuitionFee,
      examFee: input.examFee,
      labFee: input.labFee,
      libraryFee: input.libraryFee,
      dueDate: new Date(input.dueDate),
    },
    create: {
      universityId: tenant.universityId,
      programId: program.id,
      semesterNumber: input.semesterNumber,
      tuitionFee: input.tuitionFee,
      examFee: input.examFee,
      labFee: input.labFee,
      libraryFee: input.libraryFee,
      dueDate: new Date(input.dueDate),
    },
  });

  revalidatePath("/fees");
  return fs;
}

export async function createScholarshipAction(input: {
  name: string;
  code: string;
  discountPercent: number;
  fixedAmount: number;
  criteria: string;
}) {
  const tenant = await assertTenantAction(FINANCE_STAFF_ROLES);
  const sch = await prisma.scholarship.create({
    data: {
      universityId: tenant.universityId,
      name: input.name.trim(),
      code: input.code.toUpperCase().trim(),
      discountPercent: input.discountPercent,
      fixedAmount: input.fixedAmount,
      criteria: input.criteria.trim(),
    },
  });
  revalidatePath("/fees");
  return sch;
}

export async function createFeeInvoiceAction(input: z.infer<typeof invoiceSchema>) {
  const tenant = await assertTenantAction(FINANCE_STAFF_ROLES);
  const parsed = invoiceSchema.parse(input);
  const student = await prisma.student.findUnique({
    where: { id: parsed.studentId },
    include: { university: { select: { code: true, academicYearLabel: true } } },
  });
  if (!student) throw new Error("Student not found.");
  await assertTenantOwnership(student.universityId, tenant.universityId, tenant.user, "FeeInvoice.Student");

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
      universityId: tenant.universityId,
      invoiceNumber: `INV-${student.university.code}-${Date.now().toString().slice(-6)}`,
      studentId: parsed.studentId,
      semesterNumber: parsed.semesterNumber,
      academicYear: student.university.academicYearLabel,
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
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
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
  const tenant = await assertTenantAction(FINANCE_STAFF_ROLES);
  if (input.amountInr <= 0) throw new Error("Payment amount must be positive.");
  if (!input.referenceNo.trim()) throw new Error("Transaction/DD/Cash receipt reference is required.");

  const invoice = await prisma.feeInvoice.findUnique({
    where: { id: input.invoiceId },
    include: {
      university: { select: { code: true, shortName: true } },
      student: { include: { user: { select: { name: true, email: true } } } },
    },
  });
  if (!invoice) throw new Error("Invoice not found.");
  await assertTenantOwnership(invoice.universityId, tenant.universityId, tenant.user, "OfflinePayment");

  const provider =
    input.method === "DD"
      ? PaymentGatewayProvider.OFFLINE_DD
      : input.method === "NEFT"
      ? PaymentGatewayProvider.OFFLINE_NEFT
      : PaymentGatewayProvider.CASH;

  const receiptNumber = `RCPT-${invoice.university.code}-${Date.now().toString().slice(-6)}`;

  const payment = await prisma.$transaction(async (tx) => {
    const p = await tx.paymentOrder.create({
      data: {
        universityId: tenant.universityId,
        invoiceId: invoice.id,
        studentId: invoice.studentId,
        gatewayProvider: provider,
        gatewayOrderId: `offline_${Date.now()}`,
        gatewayPaymentId: input.referenceNo.trim(),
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
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "OFFLINE_PAYMENT_VERIFIED",
    entityType: "PaymentOrder",
    entityId: payment.id,
    details: { receiptNumber, method: input.method, referenceNo: input.referenceNo, amountInr: input.amountInr },
  });

  await NotificationService.triggerPaymentReceipt({
    universityId: tenant.universityId,
    universityName: invoice.university.shortName,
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
  const tenant = await assertTenantAction(FINANCE_STAFF_ROLES);
  const invoice = await prisma.feeInvoice.findUnique({ where: { id: input.invoiceId } });
  if (!invoice) throw new Error("Invoice not found.");
  await assertTenantOwnership(invoice.universityId, tenant.universityId, tenant.user, "FeeWaiver");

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
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "FEE_WAIVER_APPROVED",
    entityType: "FeeInvoice",
    entityId: invoice.id,
    details: { invoiceNumber: invoice.invoiceNumber, waiverAmount: input.waiverAmount, reason: input.reason },
  });

  revalidatePath("/fees");
}

export async function issueRefundAction(invoiceId: string, reason: string) {
  const tenant = await assertTenantAction(FINANCE_STAFF_ROLES);
  const existing = await prisma.feeInvoice.findUnique({ where: { id: invoiceId } });
  if (!existing) throw new Error("Invoice not found.");
  await assertTenantOwnership(existing.universityId, tenant.universityId, tenant.user, "FeeRefund");

  const invoice = await prisma.feeInvoice.update({
    where: { id: invoiceId },
    data: {
      status: InvoiceStatus.REFUNDED,
      notes: `Refunded: ${reason}`,
    },
  });

  await prisma.paymentOrder.updateMany({
    where: { universityId: tenant.universityId, invoiceId, status: PaymentStatus.CAPTURED },
    data: { status: PaymentStatus.REFUNDED },
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "FEE_REFUND_ISSUED",
    entityType: "FeeInvoice",
    entityId: invoice.id,
    details: { invoiceNumber: invoice.invoiceNumber, reason },
  });

  revalidatePath("/fees");
}

export async function sendFeeRemindersAction() {
  const tenant = await assertTenantAction(FINANCE_STAFF_ROLES);
  const dueInvoices = await prisma.feeInvoice.findMany({
    where: {
      universityId: tenant.universityId,
      status: { in: [InvoiceStatus.OVERDUE, InvoiceStatus.PARTIAL, InvoiceStatus.PENDING] },
    },
    take: 25,
    include: {
      university: { select: { shortName: true } },
      student: { include: { user: { select: { name: true, email: true } } } },
    },
  });

  for (const inv of dueInvoices) {
    const balance = Math.max(0, inv.totalAmount - inv.paidAmount);
    if (balance <= 0) continue;
    await NotificationService.triggerFeeReminder({
      universityId: tenant.universityId,
      universityName: inv.university.shortName,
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
