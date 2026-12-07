import { EXECUTIVE_ADMIN_ROLES, requireRole } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { SettingsClient } from "@/components/settings/settings-client";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requireRole(EXECUTIVE_ADMIN_ROLES);

  const settings = await prisma.institutionSetting.findUnique({ where: { key: "DEFAULT" } });

  return (
    <SettingsClient
      initial={{
        institutionName: settings?.institutionName ?? "Vanguard Institute of Technology & Management",
        shortName: settings?.shortName ?? "Vanguard University",
        address: settings?.address ?? "Sector 14, Knowledge Corridor, Bengaluru 560103",
        contactEmail: settings?.contactEmail ?? "registrar@vanguard.edu.in",
        contactPhone: settings?.contactPhone ?? "+91-80-4100-2026",
        academicYearLabel: settings?.academicYearLabel ?? "2026-2027",
        minAttendancePct: settings?.minAttendancePct ?? 75,
        notificationsEnabled: settings?.notificationsEnabled ?? true,
      }}
    />
  );
}
