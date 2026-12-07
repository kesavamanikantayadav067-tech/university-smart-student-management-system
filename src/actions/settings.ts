"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertTenantAction } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { DEFAULT_GRADING_RULES } from "@/lib/tenant-seed";

export async function updateInstitutionSettingsAction(input: {
  institutionName: string;
  shortName: string;
  address: string;
  city: string;
  state: string;
  website: string;
  registrarName: string;
  accreditation: string;
  contactEmail: string;
  contactPhone: string;
  academicYearLabel: string;
  minAttendancePct: number;
  notificationsEnabled: boolean;
  primaryColor: string;
  secondaryColor: string;
  logoUrl?: string | null;
  headerImageUrl?: string | null;
  razorpayKeyId?: string;
  razorpayKeySecret?: string;
  stripePublishableKey?: string;
  stripeSecretKey?: string;
  gradingRulesJson?: unknown;
  rolePermissionsJson?: Record<string, string[]>;
}) {
  const tenant = await assertTenantAction(["COLLEGE_ADMIN", "PRINCIPAL"]);

  const existingUni = await prisma.university.findUnique({ where: { id: tenant.universityId } });
  if (!existingUni) throw new Error("University record missing.");

  await prisma.$transaction(async (tx) => {
    await tx.university.update({
      where: { id: tenant.universityId },
      data: {
        name: input.institutionName.trim(),
        shortName: input.shortName.trim(),
        address: input.address.trim(),
        city: input.city.trim(),
        state: input.state.trim(),
        website: input.website.trim(),
        registrarName: input.registrarName.trim(),
        accreditation: input.accreditation.trim(),
        email: input.contactEmail.trim().toLowerCase(),
        phone: input.contactPhone.trim(),
        academicYearLabel: input.academicYearLabel.trim(),
        minAttendancePct: input.minAttendancePct,
        notificationsEnabled: input.notificationsEnabled,
        primaryColor: input.primaryColor,
        secondaryColor: input.secondaryColor,
        logoUrl: input.logoUrl !== undefined ? input.logoUrl : existingUni.logoUrl,
        headerImageUrl: input.headerImageUrl !== undefined ? input.headerImageUrl : existingUni.headerImageUrl,
        ...(input.razorpayKeyId !== undefined ? { razorpayKeyId: input.razorpayKeyId.trim() || null } : {}),
        ...(input.razorpayKeySecret ? { razorpayKeySecret: input.razorpayKeySecret.trim() } : {}),
        ...(input.stripePublishableKey !== undefined
          ? { stripePublishableKey: input.stripePublishableKey.trim() || null }
          : {}),
        ...(input.stripeSecretKey ? { stripeSecretKey: input.stripeSecretKey.trim() } : {}),
        ...(input.gradingRulesJson !== undefined
          ? { gradingRulesJson: input.gradingRulesJson as Prisma.InputJsonValue }
          : {}),
        ...(input.rolePermissionsJson !== undefined
          ? { rolePermissionsJson: input.rolePermissionsJson as Prisma.InputJsonValue }
          : {}),
      },
    });

    await tx.institutionSetting.upsert({
      where: { universityId: tenant.universityId },
      update: {
        institutionName: input.institutionName.trim(),
        shortName: input.shortName.trim(),
        address: input.address.trim(),
        contactEmail: input.contactEmail.trim().toLowerCase(),
        contactPhone: input.contactPhone.trim(),
        academicYearLabel: input.academicYearLabel.trim(),
        minAttendancePct: input.minAttendancePct,
        notificationsEnabled: input.notificationsEnabled,
        ...(input.gradingRulesJson !== undefined
          ? { gradingRulesJson: input.gradingRulesJson as Prisma.InputJsonValue }
          : {}),
      },
      create: {
        universityId: tenant.universityId,
        institutionName: input.institutionName.trim(),
        shortName: input.shortName.trim(),
        address: input.address.trim(),
        contactEmail: input.contactEmail.trim().toLowerCase(),
        contactPhone: input.contactPhone.trim(),
        academicYearLabel: input.academicYearLabel.trim(),
        minAttendancePct: input.minAttendancePct,
        notificationsEnabled: input.notificationsEnabled,
        gradingRulesJson: (input.gradingRulesJson ?? DEFAULT_GRADING_RULES) as Prisma.InputJsonValue,
      },
    });
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "INSTITUTION_SETTINGS_UPDATED",
    entityType: "University",
    entityId: tenant.universityId,
    details: {
      institutionName: input.institutionName,
      shortName: input.shortName,
      academicYearLabel: input.academicYearLabel,
      minAttendancePct: input.minAttendancePct,
    },
  });

  revalidatePath("/settings");
  revalidatePath("/dashboard");
  revalidatePath("/");
}
