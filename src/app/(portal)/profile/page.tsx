import { ROLE_LABELS, requireUser } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { ProfileClient } from "@/components/profile/profile-client";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const sessionUser = await requireUser();

  const [dbUser, history] = await Promise.all([
    prisma.user.findUnique({ where: { id: sessionUser.id } }),
    prisma.loginHistory.findMany({
      where: { userId: sessionUser.id },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  return (
    <ProfileClient
      user={{
        name: dbUser?.name ?? sessionUser.name,
        email: sessionUser.email,
        phone: dbUser?.phone ?? "",
        roleLabel: ROLE_LABELS[sessionUser.role],
        universityCode: sessionUser.universityCode ?? null,
        twoFactorEnabled: dbUser?.twoFactorEnabled ?? false,
      }}
      loginHistory={history.map((h) => ({
        id: h.id,
        email: h.email,
        status: h.status,
        createdAt: h.createdAt.toISOString(),
      }))}
    />
  );
}
