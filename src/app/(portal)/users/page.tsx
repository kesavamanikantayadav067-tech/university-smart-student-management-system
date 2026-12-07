import { GOVERNANCE_ROLES, requireTenantContext } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { UsersClient } from "@/components/users/users-client";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const { universityId } = await requireTenantContext(GOVERNANCE_ROLES);

  const [users, audits] = await Promise.all([
    prisma.user.findMany({
      where: { universityId },
      orderBy: [{ role: "asc" }, { name: "asc" }],
    }),
    prisma.auditLog.findMany({
      where: { universityId },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
  ]);

  return (
    <UsersClient
      users={users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        isActive: u.isActive,
        lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
      }))}
      audits={audits.map((a) => ({
        id: a.id,
        actorEmail: a.actorEmail,
        actorRole: a.actorRole,
        action: a.action,
        entityType: a.entityType,
        entityId: a.entityId,
        detailsJson: a.detailsJson,
        createdAt: a.createdAt.toISOString(),
      }))}
    />
  );
}
