"use server";

import { revalidatePath } from "next/cache";
import { AnnouncementPriority, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertRoleAction } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { NotificationService } from "@/lib/notifications";

export async function updateUserRoleAction(userId: string, newRole: Role) {
  const actor = await assertRoleAction([Role.SUPER_ADMIN]);
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { role: newRole },
  });
  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "USER_ROLE_UPDATED",
    entityType: "User",
    entityId: userId,
    details: { email: updated.email, newRole },
  });
  revalidatePath("/users");
}

export async function toggleUserStatusAction(userId: string, isActive: boolean) {
  const actor = await assertRoleAction([Role.SUPER_ADMIN]);
  const updated = await prisma.user.update({
    where: { id: userId },
    data: { isActive },
  });
  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "USER_STATUS_TOGGLED",
    entityType: "User",
    entityId: userId,
    details: { email: updated.email, isActive },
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
  const actor = await assertRoleAction([Role.SUPER_ADMIN, Role.FACULTY, Role.PLACEMENT_OFFICER]);
  const notice = await prisma.announcement.create({
    data: {
      ...input,
      authorId: actor.id,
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
  const actor = await assertRoleAction([Role.SUPER_ADMIN]);
  if (input.channel === "EMAIL") {
    await NotificationService.sendEmail({
      eventType: input.eventType,
      recipientName: input.recipientName,
      recipientEmail: input.recipientContact,
      subject: input.subject || `[Vanguard Sandbox] ${input.eventType}`,
      body: input.body,
      payload: { triggeredManuallyBy: actor.email, sandboxTest: true },
    });
  } else {
    await NotificationService.sendWhatsApp({
      eventType: input.eventType,
      recipientName: input.recipientName,
      recipientPhone: input.recipientContact,
      body: input.body,
      payload: { triggeredManuallyBy: actor.email, sandboxTest: true },
    });
  }

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "SANDBOX_NOTIFICATION_TESTED",
    entityType: "NotificationLog",
    entityId: input.eventType,
    details: input,
  });

  revalidatePath("/notifications");
}
