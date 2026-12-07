"use server";

import { revalidatePath } from "next/cache";
import { CertificateStatus, CertificateType, Role, TicketStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertRoleAction } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";

export async function requestCertificateAction(input: {
  certificateType: CertificateType;
  purpose: string;
}) {
  const actor = await assertRoleAction([Role.STUDENT]);
  if (!actor.studentId) throw new Error("Student profile missing.");

  const [unpaidInvoices, overdueBooks] = await Promise.all([
    prisma.feeInvoice.count({
      where: {
        studentId: actor.studentId,
        status: { in: ["PENDING", "PARTIAL", "OVERDUE"] },
      },
    }),
    prisma.bookLoan.count({
      where: {
        studentId: actor.studentId,
        status: { in: ["ISSUED", "OVERDUE"] },
      },
    }),
  ]);

  const accountsCleared = unpaidInvoices === 0;
  const libraryCleared = overdueBooks === 0;
  const hostelCleared = true;

  const req = await prisma.certificateRequest.create({
    data: {
      requestNumber: `CERT-2026-${Date.now().toString().slice(-5)}`,
      studentId: actor.studentId,
      certificateType: input.certificateType,
      purpose: input.purpose,
      accountsCleared,
      libraryCleared,
      hostelCleared,
      status:
        accountsCleared && libraryCleared && hostelCleared
          ? CertificateStatus.APPROVED
          : CertificateStatus.CLEARANCE_PENDING,
      remarks:
        accountsCleared && libraryCleared
          ? "Auto-cleared across Accounts, Library & Hostel."
          : "Pending No-Dues verification.",
    },
  });

  revalidatePath("/certificates");
  return req;
}

export async function issueCertificateAction(requestId: string) {
  const actor = await assertRoleAction([Role.SUPER_ADMIN, Role.FINANCE_OFFICER]);
  const cert = await prisma.certificateRequest.findUnique({ where: { id: requestId } });
  if (!cert) throw new Error("Certificate request not found.");

  // Re-verify live No-Dues clearance across Accounts & Library
  const [unpaid, loans] = await Promise.all([
    prisma.feeInvoice.count({
      where: { studentId: cert.studentId, status: { in: ["OVERDUE", "PENDING", "PARTIAL"] } },
    }),
    prisma.bookLoan.count({
      where: { studentId: cert.studentId, status: "OVERDUE" },
    }),
  ]);

  if (unpaid > 0 || loans > 0) {
    throw new Error(
      `No-Dues Clearance Blocked: Student still has ${unpaid} unpaid invoice(s) and ${loans} overdue library book(s).`
    );
  }

  const issuedCode = `${cert.certificateType.slice(0, 3)}-VU-2026-${Date.now().toString().slice(-4)}`;
  const updated = await prisma.certificateRequest.update({
    where: { id: requestId },
    data: {
      accountsCleared: true,
      libraryCleared: true,
      hostelCleared: true,
      status: CertificateStatus.ISSUED,
      issuedCode,
      issuedAt: new Date(),
      reviewedById: actor.id,
      remarks: "Issued after full No-Dues Clearance.",
    },
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "CERTIFICATE_ISSUED",
    entityType: "CertificateRequest",
    entityId: updated.id,
    details: { issuedCode, type: cert.certificateType },
  });

  revalidatePath("/certificates");
  return updated;
}

export async function createHelpdeskTicketAction(input: {
  category: string;
  subject: string;
  description: string;
}) {
  const actor = await assertRoleAction([Role.STUDENT]);
  if (!actor.studentId) throw new Error("Student profile missing.");

  const ticket = await prisma.helpdeskTicket.create({
    data: {
      ticketNumber: `TKT-2026-${Date.now().toString().slice(-4)}`,
      studentId: actor.studentId,
      category: input.category,
      subject: input.subject,
      description: input.description,
    },
  });
  revalidatePath("/certificates");
  return ticket;
}

export async function resolveHelpdeskTicketAction(ticketId: string, resolution: string) {
  const actor = await assertRoleAction([Role.SUPER_ADMIN, Role.PLACEMENT_OFFICER, Role.FINANCE_OFFICER]);
  await prisma.helpdeskTicket.update({
    where: { id: ticketId },
    data: { status: TicketStatus.RESOLVED, resolution },
  });
  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "HELPDESK_RESOLVED",
    entityType: "HelpdeskTicket",
    entityId: ticketId,
    details: { resolution },
  });
  revalidatePath("/certificates");
}
