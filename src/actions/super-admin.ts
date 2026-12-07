"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  AlertSeverity,
  AnnouncementPriority,
  Role,
  TicketStatus,
  UniversityStatus,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertSuperAdminAction } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { NotificationService } from "@/lib/notifications";
import { provisionApprovedUniversityDefaults } from "@/lib/tenant-seed";
import { recordSecurityAlert, slugifyCode, validateStrongPassword } from "@/lib/security";

const addUniversitySchema = z.object({
  name: z.string().min(3),
  shortName: z.string().min(2),
  code: z.string().min(3).max(20),
  email: z.string().email(),
  phone: z.string().min(8),
  address: z.string().min(5),
  city: z.string().min(2),
  state: z.string().min(2),
  website: z.string().optional(),
  registrarName: z.string().min(2),
  accreditation: z.string().optional(),
  subscriptionPlan: z.string().default("INSTITUTIONAL"),
  adminName: z.string().min(2),
  adminEmail: z.string().email(),
  adminPassword: z.string().min(8),
});

export async function addUniversityAction(input: z.infer<typeof addUniversitySchema>) {
  const actor = await assertSuperAdminAction();
  const parsed = addUniversitySchema.parse(input);
  const pwdErr = validateStrongPassword(parsed.adminPassword);
  if (pwdErr) throw new Error(pwdErr);

  const code = slugifyCode(parsed.code);
  const slug = code.toLowerCase();
  const adminEmail = parsed.adminEmail.toLowerCase().trim();

  const [existingUni, existingUser] = await Promise.all([
    prisma.university.findFirst({ where: { OR: [{ code }, { slug }] } }),
    prisma.user.findUnique({ where: { email: adminEmail } }),
  ]);
  if (existingUni) throw new Error(`University code ${code} already exists.`);
  if (existingUser) throw new Error(`Admin email ${adminEmail} is already registered.`);

  const passwordHash = await bcrypt.hash(parsed.adminPassword, 12);

  const result = await prisma.$transaction(async (tx) => {
    const uni = await tx.university.create({
      data: {
        name: parsed.name.trim(),
        shortName: parsed.shortName.trim(),
        code,
        slug,
        email: parsed.email.toLowerCase().trim(),
        phone: parsed.phone.trim(),
        address: parsed.address.trim(),
        city: parsed.city.trim(),
        state: parsed.state.trim(),
        website: parsed.website?.trim() || "",
        registrarName: parsed.registrarName.trim(),
        accreditation: parsed.accreditation?.trim() || "UGC Recognized",
        subscriptionPlan: parsed.subscriptionPlan,
        status: UniversityStatus.ACTIVE,
        approvedAt: new Date(),
        approvedById: actor.id,
      },
    });

    const admin = await tx.user.create({
      data: {
        universityId: uni.id,
        name: parsed.adminName.trim(),
        email: adminEmail,
        phone: parsed.phone.trim(),
        passwordHash,
        role: Role.COLLEGE_ADMIN,
        isActive: true,
        emailVerified: new Date(),
        consentGivenAt: new Date(),
        privacyPolicyVersion: "2026.1",
      },
    });

    await provisionApprovedUniversityDefaults(tx, uni);
    return { uni, admin };
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "UNIVERSITY_ADDED",
    entityType: "University",
    entityId: result.uni.id,
    details: { code: result.uni.code, adminEmail: result.admin.email },
  });

  revalidatePath("/super-admin");
  return result.uni;
}

export async function reviewUniversityRegistrationAction(input: {
  universityId: string;
  decision: "APPROVE" | "REJECT";
  reason?: string;
}) {
  const actor = await assertSuperAdminAction();
  const uni = await prisma.university.findUnique({
    where: { id: input.universityId },
    include: { users: { where: { role: Role.COLLEGE_ADMIN } } },
  });
  if (!uni) throw new Error("University not found.");

  if (input.decision === "APPROVE") {
    await prisma.$transaction(async (tx) => {
      await tx.university.update({
        where: { id: uni.id },
        data: {
          status: UniversityStatus.ACTIVE,
          approvedAt: new Date(),
          approvedById: actor.id,
          rejectedReason: null,
        },
      });
      await tx.user.updateMany({
        where: { universityId: uni.id, role: Role.COLLEGE_ADMIN },
        data: { isActive: true, emailVerified: new Date() },
      });
      await provisionApprovedUniversityDefaults(tx, uni);
    });

    for (const admin of uni.users) {
      await NotificationService.sendEmail({
        universityId: uni.id,
        eventType: "UNIVERSITY_APPROVED",
        recipientName: admin.name,
        recipientEmail: admin.email,
        subject: `Approved: ${uni.name} (${uni.code}) Environment Ready`,
        body: `Your university has been approved. Sign in at /u/${uni.slug}/login using University Code ${uni.code}.`,
        payload: { universityCode: uni.code, status: "ACTIVE" },
      });
    }
  } else {
    if (!input.reason?.trim()) throw new Error("Rejection reason is required.");
    await prisma.university.update({
      where: { id: uni.id },
      data: {
        status: UniversityStatus.REJECTED,
        rejectedReason: input.reason.trim(),
      },
    });
  }

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: input.decision === "APPROVE" ? "UNIVERSITY_APPROVED" : "UNIVERSITY_REJECTED",
    entityType: "University",
    entityId: uni.id,
    details: { code: uni.code, reason: input.reason ?? null },
  });

  revalidatePath("/super-admin");
}

export async function toggleUniversityStatusAction(input: {
  universityId: string;
  suspend: boolean;
  reason?: string;
}) {
  const actor = await assertSuperAdminAction();
  const uni = await prisma.university.findUnique({ where: { id: input.universityId } });
  if (!uni || uni.deletedAt) throw new Error("University not found.");

  if (input.suspend && !input.reason?.trim()) {
    throw new Error("A suspension reason must be recorded.");
  }

  await prisma.university.update({
    where: { id: uni.id },
    data: {
      status: input.suspend ? UniversityStatus.SUSPENDED : UniversityStatus.ACTIVE,
      suspendedReason: input.suspend ? input.reason!.trim() : null,
    },
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: input.suspend ? "UNIVERSITY_SUSPENDED" : "UNIVERSITY_REACTIVATED",
    entityType: "University",
    entityId: uni.id,
    details: { code: uni.code, reason: input.reason ?? null },
  });

  revalidatePath("/super-admin");
}

export async function deleteUniversityAction(input: {
  universityId: string;
  confirmCode: string;
  reason: string;
}) {
  const actor = await assertSuperAdminAction();
  if (!input.reason.trim() || input.reason.trim().length < 5) {
    throw new Error("Please record a detailed audit reason before deleting a university.");
  }

  const uni = await prisma.university.findUnique({ where: { id: input.universityId } });
  if (!uni) throw new Error("University not found.");
  if (uni.code.toUpperCase() !== input.confirmCode.trim().toUpperCase()) {
    throw new Error(`Confirmation code mismatch. Type "${uni.code}" exactly to confirm deletion.`);
  }

  await prisma.$transaction(async (tx) => {
    await tx.university.update({
      where: { id: uni.id },
      data: {
        status: UniversityStatus.DELETED,
        deletedAt: new Date(),
        deletionReason: input.reason.trim(),
      },
    });
    await tx.user.updateMany({
      where: { universityId: uni.id },
      data: { isActive: false },
    });
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "UNIVERSITY_DELETED",
    entityType: "University",
    entityId: uni.id,
    details: { code: uni.code, name: uni.name, reason: input.reason.trim() },
  });

  revalidatePath("/super-admin");
}

export async function updateUniversitySubscriptionAction(input: {
  universityId: string;
  subscriptionPlan: string;
  subscriptionStatus: string;
}) {
  const actor = await assertSuperAdminAction();
  await prisma.university.update({
    where: { id: input.universityId },
    data: {
      subscriptionPlan: input.subscriptionPlan,
      subscriptionStatus: input.subscriptionStatus,
    },
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "UNIVERSITY_SUBSCRIPTION_UPDATED",
    entityType: "University",
    entityId: input.universityId,
    details: input,
  });

  revalidatePath("/super-admin");
}

export async function createUniversityAdminAction(input: {
  universityId: string;
  name: string;
  email: string;
  phone?: string;
  password: string;
}) {
  const actor = await assertSuperAdminAction();
  const pwdErr = validateStrongPassword(input.password);
  if (pwdErr) throw new Error(pwdErr);

  const email = input.email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new Error("A user with this email already exists.");

  const passwordHash = await bcrypt.hash(input.password, 12);
  const created = await prisma.user.create({
    data: {
      universityId: input.universityId,
      name: input.name.trim(),
      email,
      phone: input.phone?.trim() || null,
      passwordHash,
      role: Role.COLLEGE_ADMIN,
      isActive: true,
      emailVerified: new Date(),
      consentGivenAt: new Date(),
      privacyPolicyVersion: "2026.1",
    },
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "UNIVERSITY_ADMIN_CREATED",
    entityType: "User",
    entityId: created.id,
    details: { universityId: input.universityId, email: created.email },
  });

  revalidatePath("/super-admin");
  return created;
}

export async function updatePlatformSettingsAction(input: {
  platformName: string;
  shortName: string;
  tagline: string;
  logoUrl?: string | null;
  primaryColor: string;
  secondaryColor: string;
  supportEmail: string;
  supportPhone: string;
  allowUniversitySignup: boolean;
  maintenanceMode: boolean;
  dpdpNoticeText: string;
}) {
  const actor = await assertSuperAdminAction();
  const updated = await prisma.platformSetting.upsert({
    where: { key: "DEFAULT" },
    update: input,
    create: { key: "DEFAULT", ...input },
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "PLATFORM_SETTINGS_UPDATED",
    entityType: "PlatformSetting",
    entityId: updated.id,
    details: { platformName: input.platformName, maintenanceMode: input.maintenanceMode },
  });

  revalidatePath("/super-admin");
  revalidatePath("/");
  return updated;
}

export async function createPlatformAnnouncementAction(input: {
  title: string;
  content: string;
  audience: string;
  priority: AnnouncementPriority;
  isPinned: boolean;
}) {
  const actor = await assertSuperAdminAction();
  const created = await prisma.announcement.create({
    data: {
      universityId: null, // Platform-wide announcement
      title: input.title.trim(),
      content: input.content.trim(),
      audience: input.audience,
      priority: input.priority,
      isPinned: input.isPinned,
      authorId: actor.id,
    },
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "PLATFORM_ANNOUNCEMENT_CREATED",
    entityType: "Announcement",
    entityId: created.id,
    details: { title: created.title, audience: created.audience },
  });

  revalidatePath("/super-admin");
  revalidatePath("/notices");
  return created;
}

export async function resolveSecurityAlertAction(alertId: string) {
  const actor = await assertSuperAdminAction();
  await prisma.securityAlert.update({
    where: { id: alertId },
    data: {
      resolved: true,
      resolvedById: actor.id,
      resolvedAt: new Date(),
    },
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "SECURITY_ALERT_RESOLVED",
    entityType: "SecurityAlert",
    entityId: alertId,
    details: {},
  });

  revalidatePath("/super-admin");
}

export async function updateSupportRequestAction(input: {
  requestId: string;
  status: TicketStatus;
  resolution?: string;
}) {
  const actor = await assertSuperAdminAction();
  await prisma.supportRequest.update({
    where: { id: input.requestId },
    data: {
      status: input.status,
      resolution: input.resolution?.trim() || undefined,
      resolvedById: input.status === TicketStatus.RESOLVED ? actor.id : undefined,
    },
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "SUPPORT_REQUEST_UPDATED",
    entityType: "SupportRequest",
    entityId: input.requestId,
    details: { status: input.status },
  });

  revalidatePath("/super-admin");
}

export async function startSupportAccessAction(input: {
  universityId: string;
  supportTicketNo?: string;
  reason: string;
}) {
  const actor = await assertSuperAdminAction();
  if (!input.reason.trim() || input.reason.trim().length < 10) {
    throw new Error("Audited support access requires a clear justification (at least 10 characters).");
  }

  const uni = await prisma.university.findUnique({ where: { id: input.universityId } });
  if (!uni || uni.status !== UniversityStatus.ACTIVE) {
    throw new Error("Target university must be ACTIVE to initiate support access.");
  }

  const expiresAt = new Date(Date.now() + 30 * 60_000); // Strict 30-minute time-boxed session
  const grant = await prisma.supportAccessGrant.create({
    data: {
      superAdminId: actor.id,
      universityId: uni.id,
      supportTicketNo: input.supportTicketNo?.trim() || null,
      reason: input.reason.trim(),
      expiresAt,
    },
  });

  await recordSecurityAlert({
    universityId: uni.id,
    userId: actor.id,
    email: actor.email,
    severity: AlertSeverity.MEDIUM,
    alertType: "SUPPORT_ACCESS",
    description: `Audited 30-minute Super Admin support session started for ${uni.code}. Reason: ${input.reason.trim()}`,
  });

  await logAudit({
    universityId: uni.id,
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "SUPPORT_ACCESS_GRANTED",
    entityType: "SupportAccessGrant",
    entityId: grant.id,
    details: { universityCode: uni.code, reason: input.reason.trim(), expiresAt: expiresAt.toISOString() },
  });

  revalidatePath("/super-admin");
  revalidatePath("/dashboard");
  return grant;
}

export async function revokeSupportAccessAction() {
  const actor = await assertSuperAdminAction();
  await prisma.supportAccessGrant.updateMany({
    where: { superAdminId: actor.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "SUPPORT_ACCESS_REVOKED",
    entityType: "SupportAccessGrant",
    entityId: actor.id,
    details: {},
  });

  revalidatePath("/super-admin");
  revalidatePath("/dashboard");
}
