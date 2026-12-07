"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { AnnouncementPriority, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertTenantAction,
  assertTenantOwnership,
  GOVERNANCE_ROLES,
  TEACHING_ROLES,
} from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { NotificationService } from "@/lib/notifications";
import { validateStrongPassword } from "@/lib/security";

export async function createUniversityUserAction(input: {
  name: string;
  email: string;
  phone?: string;
  role: Role;
  password: string;
}) {
  const tenant = await assertTenantAction(GOVERNANCE_ROLES);
  if (input.role === Role.SUPER_ADMIN) {
    throw new Error("Forbidden: Cannot assign SUPER_ADMIN inside a university tenant.");
  }
  const pwdErr = validateStrongPassword(input.password);
  if (pwdErr) throw new Error(pwdErr);

  const email = input.email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new Error("A user with this email already exists.");

  const passwordHash = await bcrypt.hash(input.password, 12);
  const created = await prisma.user.create({
    data: {
      universityId: tenant.universityId,
      name: input.name.trim(),
      email,
      phone: input.phone?.trim() || null,
      passwordHash,
      role: input.role,
      isActive: true,
      emailVerified: new Date(),
      consentGivenAt: new Date(),
      privacyPolicyVersion: "2026.1",
    },
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "UNIVERSITY_USER_CREATED",
    entityType: "User",
    entityId: created.id,
    details: { email: created.email, role: created.role },
  });

  revalidatePath("/users");
  return created;
}

export async function updateUserRoleAction(userId: string, newRole: Role) {
  const tenant = await assertTenantAction(GOVERNANCE_ROLES);
  if (newRole === Role.SUPER_ADMIN) {
    throw new Error("Forbidden: Cannot escalate to SUPER_ADMIN.");
  }

  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) throw new Error("User not found.");
  await assertTenantOwnership(target.universityId, tenant.universityId, tenant.user, "User.RoleUpdate");

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { role: newRole },
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "USER_ROLE_UPDATED",
    entityType: "User",
    entityId: userId,
    details: { email: updated.email, newRole },
  });
  revalidatePath("/users");
}

export async function toggleUserStatusAction(userId: string, isActive: boolean) {
  const tenant = await assertTenantAction(GOVERNANCE_ROLES);
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) throw new Error("User not found.");
  await assertTenantOwnership(target.universityId, tenant.universityId, tenant.user, "User.StatusToggle");

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { isActive, lockedUntil: isActive ? null : undefined, failedLoginAttempts: isActive ? 0 : undefined },
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "USER_STATUS_TOGGLED",
    entityType: "User",
    entityId: userId,
    details: { email: updated.email, isActive },
  });
  revalidatePath("/users");
}

export async function updateUserCustomPermissionsAction(userId: string, permissions: string[]) {
  const tenant = await assertTenantAction(["COLLEGE_ADMIN", "PRINCIPAL"]);
  const target = await prisma.user.findUnique({ where: { id: userId } });
  if (!target) throw new Error("User not found.");
  await assertTenantOwnership(target.universityId, tenant.universityId, tenant.user, "User.Permissions");

  await prisma.user.update({
    where: { id: userId },
    data: { customPermissionsJson: permissions },
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "USER_PERMISSIONS_UPDATED",
    entityType: "User",
    entityId: userId,
    details: { permissions },
  });
  revalidatePath("/users");
}

export async function createAnnouncementAction(input: {
  title: string;
  content: string;
  audience: string;
  priority: AnnouncementPriority;
  isPinned: boolean;
}) {
  const tenant = await assertTenantAction([
    ...TEACHING_ROLES,
    Role.PLACEMENT_OFFICER,
    Role.RECEPTIONIST,
    Role.HR_MANAGER,
  ]);
  const notice = await prisma.announcement.create({
    data: {
      universityId: tenant.universityId,
      ...input,
      authorId: tenant.user.id,
    },
  });
  revalidatePath("/notices");
  revalidatePath("/dashboard");
  return notice;
}

export async function triggerSandboxNotificationAction(input: {
  channel: "EMAIL" | "WHATSAPP";
  eventType: string;
  recipientName: string;
  recipientContact: string;
  subject?: string;
  body: string;
}) {
  const tenant = await assertTenantAction(["COLLEGE_ADMIN", "PRINCIPAL"]);
  if (input.channel === "EMAIL") {
    await NotificationService.sendEmail({
      universityId: tenant.universityId,
      eventType: input.eventType,
      recipientName: input.recipientName,
      recipientEmail: input.recipientContact,
      subject: input.subject || `[Notification Test] ${input.eventType}`,
      body: input.body,
      payload: { triggeredManuallyBy: tenant.user.email },
    });
  } else {
    await NotificationService.sendWhatsApp({
      universityId: tenant.universityId,
      eventType: input.eventType,
      recipientName: input.recipientName,
      recipientPhone: input.recipientContact,
      body: input.body,
      payload: { triggeredManuallyBy: tenant.user.email },
    });
  }

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "NOTIFICATION_DISPATCH_TESTED",
    entityType: "NotificationLog",
    entityId: input.eventType,
    details: input,
  });

  revalidatePath("/notifications");
}
