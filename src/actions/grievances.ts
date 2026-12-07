"use server";

import { revalidatePath } from "next/cache";
import { GrievanceStatus, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertTenantAction,
  assertTenantOwnership,
  UNIVERSITY_ADMIN_ROLES,
} from "@/lib/rbac";
import { logAudit } from "@/lib/audit";

export async function submitGrievanceAction(input: {
  category: string;
  subject: string;
  description: string;
  isAnonymous: boolean;
}) {
  const tenant = await assertTenantAction();
  const created = await prisma.grievance.create({
    data: {
      universityId: tenant.universityId,
      grievanceNo: `GRV-${Date.now().toString().slice(-6)}`,
      studentId: input.isAnonymous ? null : tenant.user.studentId ?? null,
      submittedById: input.isAnonymous ? null : tenant.user.id,
      isAnonymous: input.isAnonymous,
      category: input.category,
      subject: input.subject.trim(),
      description: input.description.trim(),
      status: GrievanceStatus.OPEN,
    },
  });

  revalidatePath("/grievances");
  return created;
}

export async function updateGrievanceStatusAction(input: {
  grievanceId: string;
  status: GrievanceStatus;
  assignedToName?: string;
  resolutionNotes?: string;
}) {
  const tenant = await assertTenantAction([
    ...UNIVERSITY_ADMIN_ROLES,
    Role.DEPARTMENT_HEAD,
    Role.RECEPTIONIST,
    Role.HR_MANAGER,
  ]);
  const existing = await prisma.grievance.findUnique({ where: { id: input.grievanceId } });
  if (!existing) throw new Error("Grievance not found.");
  await assertTenantOwnership(existing.universityId, tenant.universityId, tenant.user, "Grievance");

  await prisma.grievance.update({
    where: { id: existing.id },
    data: {
      status: input.status,
      assignedToName: input.assignedToName?.trim() || undefined,
      resolutionNotes: input.resolutionNotes?.trim() || undefined,
      resolvedAt: input.status === GrievanceStatus.RESOLVED ? new Date() : undefined,
    },
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "GRIEVANCE_UPDATED",
    entityType: "Grievance",
    entityId: existing.id,
    details: { status: input.status },
  });

  revalidatePath("/grievances");
}

export async function submitPrivacyRequestAction(input: {
  requestType: "EXPORT" | "CORRECTION" | "ERASURE";
  notes: string;
}) {
  const tenant = await assertTenantAction();
  const req = await prisma.dataPrivacyRequest.create({
    data: {
      universityId: tenant.universityId,
      userId: tenant.user.id,
      requestType: input.requestType,
      notes: input.notes.trim(),
      status: "PENDING",
    },
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "DPDP_PRIVACY_REQUESTED",
    entityType: "DataPrivacyRequest",
    entityId: req.id,
    details: { requestType: input.requestType },
  });

  revalidatePath("/grievances");
  return req;
}

export async function processPrivacyRequestAction(input: {
  requestId: string;
  status: "COMPLETED" | "REJECTED";
}) {
  const tenant = await assertTenantAction(UNIVERSITY_ADMIN_ROLES);
  const existing = await prisma.dataPrivacyRequest.findUnique({ where: { id: input.requestId } });
  if (!existing) throw new Error("Privacy request not found.");
  await assertTenantOwnership(existing.universityId, tenant.universityId, tenant.user, "DataPrivacyRequest");

  await prisma.dataPrivacyRequest.update({
    where: { id: existing.id },
    data: {
      status: input.status,
      processedById: tenant.user.id,
      processedAt: new Date(),
    },
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "DPDP_PRIVACY_PROCESSED",
    entityType: "DataPrivacyRequest",
    entityId: existing.id,
    details: { status: input.status },
  });

  revalidatePath("/grievances");
}

export async function submitUniversitySupportRequestAction(input: {
  category: string;
  priority: string;
  subject: string;
  description: string;
}) {
  const tenant = await assertTenantAction([...UNIVERSITY_ADMIN_ROLES]);
  const created = await prisma.supportRequest.create({
    data: {
      ticketNumber: `SUP-${Date.now().toString().slice(-6)}`,
      universityId: tenant.universityId,
      submittedById: tenant.user.id,
      category: input.category,
      priority: input.priority,
      subject: input.subject.trim(),
      description: input.description.trim(),
    },
  });
  revalidatePath("/settings");
  revalidatePath("/super-admin");
  return created;
}
