import { Role, UniversityStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getPlatformSettings } from "@/lib/platform";
import { UniversityLoginForm } from "@/components/auth/university-login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ uni?: string }>;
}) {
  const { uni: uniParam } = await searchParams;
  const [platform, universities, superAdminCount] = await Promise.all([
    getPlatformSettings(),
    prisma.university.findMany({
      where: { status: UniversityStatus.ACTIVE, deletedAt: null },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        shortName: true,
        code: true,
        slug: true,
        city: true,
        state: true,
        logoUrl: true,
        headerImageUrl: true,
        primaryColor: true,
        accreditation: true,
      },
    }),
    prisma.user.count({ where: { role: Role.SUPER_ADMIN } }),
  ]);

  const preselected = uniParam
    ? universities.find(
        (u) =>
          u.code.toUpperCase() === uniParam.trim().toUpperCase() ||
          u.slug.toLowerCase() === uniParam.trim().toLowerCase()
      ) ?? null
    : null;

  return (
    <UniversityLoginForm
      platformName={platform.platformName}
      platformLogoUrl={platform.logoUrl}
      universities={universities}
      lockedUniversity={preselected}
      hasSuperAdmin={superAdminCount > 0}
    />
  );
}
