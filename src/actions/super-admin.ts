"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z, ZodError } from "zod";
import {
  AlertSeverity,
  AnnouncementPriority,
  Prisma,
  Role,
  TicketStatus,
  UniversityStatus,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertSuperAdminAction } from "@/lib/rbac";
import { NotificationService } from "@/lib/notifications";
import { provisionApprovedUniversityDefaults } from "@/lib/tenant-seed";
import { recordSecurityAlert, slugifyCode, validateStrongPassword } from "@/lib/security";

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

function formatActionError(err: unknown): string {
  if (err instanceof ZodError) {
    return err.issues
      .map((issue) => (issue.path.length > 0 ? `${issue.path.join(".")}: ${issue.message}` : issue.message))
      .join(" • ");
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      return "A record with this unique code or email already exists.";
    }
    if (err.code === "P2003") {
      return "Referenced administrator or university record could not be verified. Please refresh or sign in again.";
    }
    if (err.code === "P2025") {
      return "Target university or record was not found.";
    }
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return "An unexpected error occurred while processing the request.";
}

const addUniversitySchema = z.object({
  name: z.string().trim().min(3, "University full name must be at least 3 characters."),
  shortName: z.string().trim().min(2, "Short name must be at least 2 characters."),
  code: z.string().trim().min(3, "University code must be at least 3 characters.").max(20, "University code cannot exceed 20 characters."),
  email: z.string().trim().email("Enter a valid official university email address."),
  phone: z.string().trim().min(8, "Enter a valid university phone number (min 8 digits).").max(24),
  address: z.string().trim().min(5, "Complete campus address is required (min 5 characters)."),
  city: z.string().trim().min(2, "City is required."),
  state: z.string().trim().min(2, "State / Province is required."),
  website: z.string().trim().optional(),
  registrarName: z.string().trim().min(2, "Registrar / Head name is required."),
  accreditation: z.string().trim().optional(),
  subscriptionPlan: z.string().default("INSTITUTIONAL"),
  adminName: z.string().trim().min(2, "University Administrator full name is required."),
  adminEmail: z.string().trim().email("Enter a valid University Administrator email address."),
  adminPassword: z.string().min(8, "Administrator password must be at least 8 characters."),
});

export async function addUniversityAction(
  input: z.infer<typeof addUniversitySchema>
): Promise<ActionResult<{ id: string; code: string; slug: string; name: string; adminEmail: string }>> {
  try {
    const actor = await assertSuperAdminAction();
    const parsed = addUniversitySchema.parse(input);

    const pwdErr = validateStrongPassword(parsed.adminPassword);
    if (pwdErr) return { ok: false, error: pwdErr };

    const code = slugifyCode(parsed.code);
    if (code.length < 3) {
      return { ok: false, error: "University code must contain at least 3 letters or numbers." };
    }
    const slug = code.toLowerCase();
    const uniEmail = parsed.email.toLowerCase();
    const adminEmail = parsed.adminEmail.toLowerCase();

    const passwordHash = await bcrypt.hash(parsed.adminPassword, 12);

    const result = await prisma.$transaction(async (tx) => {
      const [existingByCode, existingByUniEmail, existingUser] = await Promise.all([
        tx.university.findFirst({ where: { OR: [{ code }, { slug }] }, select: { id: true, code: true } }),
        tx.university.findFirst({
          where: { email: { equals: uniEmail, mode: "insensitive" }, deletedAt: null },
          select: { id: true, email: true },
        }),
        tx.user.findUnique({ where: { email: adminEmail }, select: { id: true, email: true } }),
      ]);

      if (existingByCode) {
        throw new Error(`University code ${code} already exists.`);
      }
      if (existingByUniEmail) {
        throw new Error(`A university with official email ${uniEmail} already exists.`);
      }
      if (existingUser) {
        throw new Error(`Administrator email ${adminEmail} is already registered.`);
      }

      // Create university initially as PENDING, then activate only after admin & defaults succeed
      const createdUni = await tx.university.create({
        data: {
          name: parsed.name,
          shortName: parsed.shortName,
          code,
          slug,
          email: uniEmail,
          phone: parsed.phone,
          address: parsed.address,
          city: parsed.city,
          state: parsed.state,
          website: parsed.website || "",
          registrarName: parsed.registrarName,
          accreditation: parsed.accreditation || "UGC Recognized",
          subscriptionPlan: parsed.subscriptionPlan,
          status: UniversityStatus.PENDING,
        },
      });

      const admin = await tx.user.create({
        data: {
          universityId: createdUni.id,
          name: parsed.adminName,
          email: adminEmail,
          phone: parsed.phone,
          passwordHash,
          role: Role.COLLEGE_ADMIN,
          isActive: true,
          emailVerified: new Date(),
          consentGivenAt: new Date(),
          privacyPolicyVersion: "2026.1",
        },
      });

      await provisionApprovedUniversityDefaults(tx, createdUni);

      const activatedUni = await tx.university.update({
        where: { id: createdUni.id },
        data: {
          status: UniversityStatus.ACTIVE,
          approvedAt: new Date(),
          approvedById: actor.id,
        },
      });

      await tx.auditLog.create({
        data: {
          universityId: activatedUni.id,
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "UNIVERSITY_ADDED",
          entityType: "University",
          entityId: activatedUni.id,
          detailsJson: { code: activatedUni.code, adminEmail: admin.email },
          ipAddress: "internal",
        },
      });

      return { uni: activatedUni, admin };
    });

    revalidatePath("/super-admin");
    revalidatePath("/universities");
    revalidatePath("/login");
    return {
      ok: true,
      data: {
        id: result.uni.id,
        code: result.uni.code,
        slug: result.uni.slug,
        name: result.uni.name,
        adminEmail: result.admin.email,
      },
    };
  } catch (err) {
    console.error("[addUniversityAction]", err);
    return { ok: false, error: formatActionError(err) };
  }
}

export async function reviewUniversityRegistrationAction(input: {
  universityId: string;
  decision: "APPROVE" | "REJECT";
  reason?: string;
}): Promise<ActionResult> {
  try {
    const actor = await assertSuperAdminAction();
    const uni = await prisma.university.findUnique({
      where: { id: input.universityId },
      include: { users: { where: { role: Role.COLLEGE_ADMIN } } },
    });
    if (!uni) return { ok: false, error: "University not found." };

    if (input.decision === "APPROVE") {
      await prisma.$transaction(async (tx) => {
        await provisionApprovedUniversityDefaults(tx, uni);
        await tx.user.updateMany({
          where: { universityId: uni.id, role: Role.COLLEGE_ADMIN },
          data: { isActive: true, emailVerified: new Date() },
        });
        await tx.university.update({
          where: { id: uni.id },
          data: {
            status: UniversityStatus.ACTIVE,
            approvedAt: new Date(),
            approvedById: actor.id,
            rejectedReason: null,
          },
        });
        await tx.auditLog.create({
          data: {
            universityId: uni.id,
            actorId: actor.id,
            actorEmail: actor.email,
            actorRole: actor.role,
            action: "UNIVERSITY_APPROVED",
            entityType: "University",
            entityId: uni.id,
            detailsJson: { code: uni.code },
            ipAddress: "internal",
          },
        });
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
        }).catch(() => {});
      }
    } else {
      if (!input.reason?.trim()) {
        return { ok: false, error: "Rejection reason is required." };
      }
      await prisma.$transaction(async (tx) => {
        await tx.university.update({
          where: { id: uni.id },
          data: {
            status: UniversityStatus.REJECTED,
            rejectedReason: input.reason!.trim(),
          },
        });
        await tx.auditLog.create({
          data: {
            universityId: uni.id,
            actorId: actor.id,
            actorEmail: actor.email,
            actorRole: actor.role,
            action: "UNIVERSITY_REJECTED",
            entityType: "University",
            entityId: uni.id,
            detailsJson: { code: uni.code, reason: input.reason!.trim() },
            ipAddress: "internal",
          },
        });
      });
    }

    revalidatePath("/super-admin");
    revalidatePath("/universities");
    return { ok: true, data: undefined };
  } catch (err) {
    console.error("[reviewUniversityRegistrationAction]", err);
    return { ok: false, error: formatActionError(err) };
  }
}

export async function toggleUniversityStatusAction(input: {
  universityId: string;
  suspend: boolean;
  reason?: string;
}): Promise<ActionResult> {
  try {
    const actor = await assertSuperAdminAction();
    const uni = await prisma.university.findUnique({ where: { id: input.universityId } });
    if (!uni || uni.deletedAt) return { ok: false, error: "University not found." };

    if (input.suspend && !input.reason?.trim()) {
      return { ok: false, error: "A suspension reason must be recorded." };
    }

    await prisma.$transaction(async (tx) => {
      await tx.university.update({
        where: { id: uni.id },
        data: {
          status: input.suspend ? UniversityStatus.SUSPENDED : UniversityStatus.ACTIVE,
          suspendedReason: input.suspend ? input.reason!.trim() : null,
        },
      });

      await tx.auditLog.create({
        data: {
          universityId: uni.id,
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: input.suspend ? "UNIVERSITY_SUSPENDED" : "UNIVERSITY_REACTIVATED",
          entityType: "University",
          entityId: uni.id,
          detailsJson: { code: uni.code, reason: input.reason ?? null },
          ipAddress: "internal",
        },
      });
    });

    revalidatePath("/super-admin");
    revalidatePath("/universities");
    return { ok: true, data: undefined };
  } catch (err) {
    console.error("[toggleUniversityStatusAction]", err);
    return { ok: false, error: formatActionError(err) };
  }
}

export async function deleteUniversityAction(input: {
  universityId: string;
  confirmCode: string;
  reason: string;
}): Promise<ActionResult> {
  try {
    const actor = await assertSuperAdminAction();
    if (!input.reason.trim() || input.reason.trim().length < 5) {
      return { ok: false, error: "Please record a detailed audit reason before deleting a university." };
    }

    const uni = await prisma.university.findUnique({ where: { id: input.universityId } });
    if (!uni) return { ok: false, error: "University not found." };
    if (uni.code.toUpperCase() !== input.confirmCode.trim().toUpperCase()) {
      return { ok: false, error: `Confirmation code mismatch. Type "${uni.code}" exactly to confirm deletion.` };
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
      await tx.auditLog.create({
        data: {
          universityId: uni.id,
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "UNIVERSITY_DELETED",
          entityType: "University",
          entityId: uni.id,
          detailsJson: { code: uni.code, name: uni.name, reason: input.reason.trim() },
          ipAddress: "internal",
        },
      });
    });

    revalidatePath("/super-admin");
    revalidatePath("/universities");
    return { ok: true, data: undefined };
  } catch (err) {
    console.error("[deleteUniversityAction]", err);
    return { ok: false, error: formatActionError(err) };
  }
}

export async function updateUniversitySubscriptionAction(input: {
  universityId: string;
  subscriptionPlan: string;
  subscriptionStatus: string;
}): Promise<ActionResult> {
  try {
    const actor = await assertSuperAdminAction();
    await prisma.$transaction(async (tx) => {
      await tx.university.update({
        where: { id: input.universityId },
        data: {
          subscriptionPlan: input.subscriptionPlan,
          subscriptionStatus: input.subscriptionStatus,
        },
      });
      await tx.auditLog.create({
        data: {
          universityId: input.universityId,
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "UNIVERSITY_SUBSCRIPTION_UPDATED",
          entityType: "University",
          entityId: input.universityId,
          detailsJson: input as Prisma.InputJsonValue,
          ipAddress: "internal",
        },
      });
    });

    revalidatePath("/super-admin");
    return { ok: true, data: undefined };
  } catch (err) {
    console.error("[updateUniversitySubscriptionAction]", err);
    return { ok: false, error: formatActionError(err) };
  }
}

export async function createUniversityAdminAction(input: {
  universityId: string;
  name: string;
  email: string;
  phone?: string;
  password: string;
}): Promise<ActionResult<{ id: string; email: string }>> {
  try {
    const actor = await assertSuperAdminAction();
    if (!input.universityId) {
      return { ok: false, error: "Please select an active target university." };
    }
    const pwdErr = validateStrongPassword(input.password);
    if (pwdErr) return { ok: false, error: pwdErr };

    const email = input.email.toLowerCase().trim();
    const passwordHash = await bcrypt.hash(input.password, 12);

    const created = await prisma.$transaction(async (tx) => {
      const uni = await tx.university.findUnique({ where: { id: input.universityId } });
      if (!uni || uni.deletedAt || uni.status !== UniversityStatus.ACTIVE) {
        throw new Error("Target university must be ACTIVE to add an administrator.");
      }

      const existing = await tx.user.findUnique({ where: { email } });
      if (existing) throw new Error("A user with this email already exists.");

      const user = await tx.user.create({
        data: {
          universityId: uni.id,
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

      await tx.auditLog.create({
        data: {
          universityId: uni.id,
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "UNIVERSITY_ADMIN_CREATED",
          entityType: "User",
          entityId: user.id,
          detailsJson: { universityId: uni.id, email: user.email },
          ipAddress: "internal",
        },
      });

      return user;
    });

    revalidatePath("/super-admin");
    return { ok: true, data: { id: created.id, email: created.email } };
  } catch (err) {
    console.error("[createUniversityAdminAction]", err);
    return { ok: false, error: formatActionError(err) };
  }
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
}): Promise<ActionResult> {
  try {
    const actor = await assertSuperAdminAction();
    await prisma.$transaction(async (tx) => {
      const updated = await tx.platformSetting.upsert({
        where: { key: "DEFAULT" },
        update: input,
        create: { key: "DEFAULT", ...input },
      });

      await tx.auditLog.create({
        data: {
          universityId: null,
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "PLATFORM_SETTINGS_UPDATED",
          entityType: "PlatformSetting",
          entityId: updated.id,
          detailsJson: { platformName: input.platformName, maintenanceMode: input.maintenanceMode },
          ipAddress: "internal",
        },
      });
    });

    revalidatePath("/super-admin");
    revalidatePath("/");
    return { ok: true, data: undefined };
  } catch (err) {
    console.error("[updatePlatformSettingsAction]", err);
    return { ok: false, error: formatActionError(err) };
  }
}

export async function createPlatformAnnouncementAction(input: {
  title: string;
  content: string;
  audience: string;
  priority: AnnouncementPriority;
  isPinned: boolean;
}): Promise<ActionResult> {
  try {
    const actor = await assertSuperAdminAction();
    await prisma.$transaction(async (tx) => {
      const created = await tx.announcement.create({
        data: {
          universityId: null,
          title: input.title.trim(),
          content: input.content.trim(),
          audience: input.audience,
          priority: input.priority,
          isPinned: input.isPinned,
          authorId: actor.id,
        },
      });

      await tx.auditLog.create({
        data: {
          universityId: null,
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "PLATFORM_ANNOUNCEMENT_CREATED",
          entityType: "Announcement",
          entityId: created.id,
          detailsJson: { title: created.title, audience: created.audience },
          ipAddress: "internal",
        },
      });
    });

    revalidatePath("/super-admin");
    revalidatePath("/notices");
    return { ok: true, data: undefined };
  } catch (err) {
    console.error("[createPlatformAnnouncementAction]", err);
    return { ok: false, error: formatActionError(err) };
  }
}

export async function resolveSecurityAlertAction(alertId: string): Promise<ActionResult> {
  try {
    const actor = await assertSuperAdminAction();
    await prisma.$transaction(async (tx) => {
      await tx.securityAlert.update({
        where: { id: alertId },
        data: {
          resolved: true,
          resolvedById: actor.id,
          resolvedAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          universityId: null,
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "SECURITY_ALERT_RESOLVED",
          entityType: "SecurityAlert",
          entityId: alertId,
          detailsJson: {},
          ipAddress: "internal",
        },
      });
    });

    revalidatePath("/super-admin");
    return { ok: true, data: undefined };
  } catch (err) {
    console.error("[resolveSecurityAlertAction]", err);
    return { ok: false, error: formatActionError(err) };
  }
}

export async function updateSupportRequestAction(input: {
  requestId: string;
  status: TicketStatus;
  resolution?: string;
}): Promise<ActionResult> {
  try {
    const actor = await assertSuperAdminAction();
    await prisma.$transaction(async (tx) => {
      await tx.supportRequest.update({
        where: { id: input.requestId },
        data: {
          status: input.status,
          resolution: input.resolution?.trim() || undefined,
          resolvedById: input.status === TicketStatus.RESOLVED ? actor.id : undefined,
        },
      });

      await tx.auditLog.create({
        data: {
          universityId: null,
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "SUPPORT_REQUEST_UPDATED",
          entityType: "SupportRequest",
          entityId: input.requestId,
          detailsJson: { status: input.status },
          ipAddress: "internal",
        },
      });
    });

    revalidatePath("/super-admin");
    return { ok: true, data: undefined };
  } catch (err) {
    console.error("[updateSupportRequestAction]", err);
    return { ok: false, error: formatActionError(err) };
  }
}

export async function startSupportAccessAction(input: {
  universityId: string;
  supportTicketNo?: string;
  reason: string;
}): Promise<ActionResult<{ id: string }>> {
  try {
    const actor = await assertSuperAdminAction();
    if (!input.universityId) {
      return { ok: false, error: "Please select an active target university." };
    }
    if (!input.reason.trim() || input.reason.trim().length < 10) {
      return { ok: false, error: "Audited support access requires a clear justification (at least 10 characters)." };
    }

    const uni = await prisma.university.findUnique({ where: { id: input.universityId } });
    if (!uni || uni.status !== UniversityStatus.ACTIVE) {
      return { ok: false, error: "Target university must be ACTIVE to initiate support access." };
    }

    const expiresAt = new Date(Date.now() + 30 * 60_000);
    const grant = await prisma.$transaction(async (tx) => {
      const created = await tx.supportAccessGrant.create({
        data: {
          superAdminId: actor.id,
          universityId: uni.id,
          supportTicketNo: input.supportTicketNo?.trim() || null,
          reason: input.reason.trim(),
          expiresAt,
        },
      });

      await tx.auditLog.create({
        data: {
          universityId: uni.id,
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "SUPPORT_ACCESS_GRANTED",
          entityType: "SupportAccessGrant",
          entityId: created.id,
          detailsJson: {
            universityCode: uni.code,
            reason: input.reason.trim(),
            expiresAt: expiresAt.toISOString(),
          },
          ipAddress: "internal",
        },
      });

      return created;
    });

    await recordSecurityAlert({
      universityId: uni.id,
      userId: actor.id,
      email: actor.email,
      severity: AlertSeverity.MEDIUM,
      alertType: "SUPPORT_ACCESS",
      description: `Audited 30-minute Super Admin support session started for ${uni.code}. Reason: ${input.reason.trim()}`,
    });

    revalidatePath("/super-admin");
    revalidatePath("/dashboard");
    return { ok: true, data: { id: grant.id } };
  } catch (err) {
    console.error("[startSupportAccessAction]", err);
    return { ok: false, error: formatActionError(err) };
  }
}

export async function revokeSupportAccessAction(): Promise<ActionResult> {
  try {
    const actor = await assertSuperAdminAction();
    await prisma.$transaction(async (tx) => {
      await tx.supportAccessGrant.updateMany({
        where: { superAdminId: actor.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          universityId: null,
          actorId: actor.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "SUPPORT_ACCESS_REVOKED",
          entityType: "SupportAccessGrant",
          entityId: actor.id,
          detailsJson: {},
          ipAddress: "internal",
        },
      });
    });

    revalidatePath("/super-admin");
    revalidatePath("/dashboard");
    return { ok: true, data: undefined };
  } catch (err) {
    console.error("[revokeSupportAccessAction]", err);
    return { ok: false, error: formatActionError(err) };
  }
}
