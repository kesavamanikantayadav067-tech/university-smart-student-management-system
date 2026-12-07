import { requireUser, resolveAuthorizedTenant } from "@/lib/rbac";
import { getPlatformSettings, getUniversityBranding } from "@/lib/platform";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const [platform, tenant] = await Promise.all([
    getPlatformSettings(),
    resolveAuthorizedTenant(user),
  ]);

  const uniBranding = await getUniversityBranding(tenant?.universityId);

  return (
    <AppShell
      user={user}
      branding={{
        name: uniBranding?.shortName || platform.shortName,
        subLabel: uniBranding ? `${uniBranding.code} • ${uniBranding.academicYearLabel}` : platform.platformName,
        logoUrl: uniBranding?.logoUrl || platform.logoUrl,
        primaryColor: uniBranding?.primaryColor || platform.primaryColor,
        universityCode: uniBranding?.code || null,
        isSupportAccess: Boolean(tenant?.isSupportAccess),
        supportReason: tenant?.supportReason,
      }}
    >
      {children}
    </AppShell>
  );
}
