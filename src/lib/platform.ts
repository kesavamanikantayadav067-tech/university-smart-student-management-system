import { cache } from "react";
import { prisma } from "@/lib/prisma";

export const getPlatformSettings = cache(async () => {
  const existing = await prisma.platformSetting.findUnique({ where: { key: "DEFAULT" } });
  if (existing) return existing;
  return {
    id: "default",
    key: "DEFAULT",
    platformName: process.env.PLATFORM_NAME || "UNIVERSITY SMART STUDENT MANAGEMENT SYSTEM",
    shortName: "UniSmart SMS",
    tagline: "Enterprise Multi-University Academic & Institutional Operating System",
    logoUrl: null as string | null,
    faviconUrl: null as string | null,
    primaryColor: "#2563eb",
    secondaryColor: "#0f172a",
    supportEmail: "support@unismart.edu",
    supportPhone: "+91-0000-000000",
    privacyPolicyVersion: "2026.1",
    dpdpNoticeText:
      "Personal data is processed strictly for institutional education administration in accordance with the Digital Personal Data Protection Act, 2023.",
    allowUniversitySignup: true,
    maintenanceMode: false,
    updatedAt: new Date(),
  };
});

export const getUniversityBranding = cache(async (universityId?: string | null) => {
  if (!universityId) return null;
  return prisma.university.findUnique({
    where: { id: universityId },
    select: {
      id: true,
      name: true,
      shortName: true,
      code: true,
      slug: true,
      email: true,
      phone: true,
      address: true,
      website: true,
      registrarName: true,
      accreditation: true,
      logoUrl: true,
      headerImageUrl: true,
      faviconUrl: true,
      primaryColor: true,
      secondaryColor: true,
      status: true,
      academicYearLabel: true,
      minAttendancePct: true,
      rolePermissionsJson: true,
    },
  });
});

export async function getActiveUniversityByCode(codeOrSlug: string) {
  const normalized = codeOrSlug.trim();
  if (!normalized) return null;
  return prisma.university.findFirst({
    where: {
      OR: [
        { code: { equals: normalized, mode: "insensitive" } },
        { slug: { equals: normalized.toLowerCase(), mode: "insensitive" } },
      ],
      deletedAt: null,
    },
  });
}
