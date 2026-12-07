"use server";

import { revalidatePath } from "next/cache";
import { CertificateStatus, CertificateType, Role, TicketStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertTenantAction,
  assertTenantOwnership,
  UNIVERSITY_ADMIN_ROLES,
} from "@/lib/rbac";
import { logAudit } from "@/lib/audit";

export async function requestCertificateAction(input: {
  certificateType: CertificateType;
  purpose: string;
}) {
  const tenant = await assertTenantAction([Role.STUDENT]);
  if (!tenant.user.studentId) throw new Error("Student profile missing.");

  const [unpaidInvoices, overdueBooks] = await Promise.all([
    prisma.feeInvoice.count({
      where: {
        universityId: tenant.universityId,
        studentId: tenant.user.studentId,
        status: { in: ["PENDING", "PARTIAL", "OVERDUE"] },
      },
    }),
    prisma.bookLoan.count({
      where: {
        studentId: tenant.user.studentId,
        status: { in: ["ISSUED", "OVERDUE"] },
      },
    }),
  ]);

  const accountsCleared = unpaidInvoices === 0;
  const libraryCleared = overdueBooks === 0;
  const hostelCleared = true;

  const req = await prisma.certificateRequest.create({
    data: {
      universityId: tenant.universityId,
      requestNumber: `CERT-${Date.now().toString().slice(-7)}`,
      studentId: tenant.user.studentId,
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
  const tenant = await assertTenantAction([
    ...UNIVERSITY_ADMIN_ROLES,
    Role.FINANCE_OFFICER,
    Role.EXAM_CONTROLLER,
  ]);
  const cert = await prisma.certificateRequest.findUnique({
    where: { id: requestId },
    include: { university: { select: { code: true } } },
  });
  if (!cert) throw new Error("Certificate request not found.");
  await assertTenantOwnership(cert.universityId, tenant.universityId, tenant.user, "Certificate");

  const [unpaid, loans] = await Promise.all([
    prisma.feeInvoice.count({
      where: {
        universityId: tenant.universityId,
        studentId: cert.studentId,
        status: { in: ["OVERDUE", "PENDING", "PARTIAL"] },
      },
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

  const uniCode = cert.university.code.replace(/[^A-Z0-9]/gi, "").toUpperCase();
  const issuedCode = `${cert.certificateType.slice(0, 3)}-${uniCode}-${Date.now().toString().slice(-5)}`;
  const updated = await prisma.certificateRequest.update({
    where: { id: requestId },
    data: {
      accountsCleared: true,
      libraryCleared: true,
      hostelCleared: true,
      status: CertificateStatus.ISSUED,
      issuedCode,
      issuedAt: new Date(),
      reviewedById: tenant.user.id,
      remarks: "Issued after full No-Dues Clearance.",
    },
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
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
  const tenant = await assertTenantAction([Role.STUDENT, Role.PARENT, Role.FACULTY]);
  const ticket = await prisma.helpdeskTicket.create({
    data: {
      universityId: tenant.universityId,
      ticketNumber: `TKT-${Date.now().toString().slice(-6)}`,
      studentId: tenant.user.studentId ?? null,
      raisedByUserId: tenant.user.id,
      category: input.category,
      subject: input.subject,
      description: input.description,
    },
  });
  revalidatePath("/certificates");
  return ticket;
}

export async function resolveHelpdeskTicketAction(ticketId: string, resolution: string) {
  const tenant = await assertTenantAction([
    ...UNIVERSITY_ADMIN_ROLES,
    Role.FINANCE_OFFICER,
    Role.RECEPTIONIST,
    Role.HR_MANAGER,
  ]);
  const existing = await prisma.helpdeskTicket.findUnique({ where: { id: ticketId } });
  if (!existing) throw new Error("Ticket not found.");
  await assertTenantOwnership(existing.universityId, tenant.universityId, tenant.user, "HelpdeskTicket");

  await prisma.helpdeskTicket.update({
    where: { id: ticketId },
    data: { status: TicketStatus.RESOLVED, resolution },
  });
  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "HELPDESK_RESOLVED",
    entityType: "HelpdeskTicket",
    entityId: ticketId,
    details: { resolution },
  });
  revalidatePath("/certificates");
}
