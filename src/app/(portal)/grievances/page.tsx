import { requireTenantContext, UNIVERSITY_ADMIN_ROLES } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { GrievancesClient } from "@/components/grievances/grievances-client";

export const dynamic = "force-dynamic";

export default async function GrievancesPage() {
  const { user, universityId } = await requireTenantContext();
  const canManage = [...UNIVERSITY_ADMIN_ROLES, "DEPARTMENT_HEAD", "RECEPTIONIST", "HR_MANAGER"].includes(user.role);

  const [grievances, privacyRequests] = await Promise.all([
    prisma.grievance.findMany({
      where: {
        universityId,
        ...(!canManage ? { submittedById: user.id } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    prisma.dataPrivacyRequest.findMany({
      where: {
        universityId,
        ...(!UNIVERSITY_ADMIN_ROLES.includes(user.role) ? { userId: user.id } : {}),
      },
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true, email: true } } },
    }),
  ]);

  return (
    <GrievancesClient
      canManageGrievances={canManage}
      canManagePrivacy={UNIVERSITY_ADMIN_ROLES.includes(user.role)}
      grievances={grievances.map((g) => ({
        id: g.id,
        grievanceNo: g.grievanceNo,
        isAnonymous: g.isAnonymous,
        category: g.category,
        subject: g.subject,
        description: g.description,
        status: g.status,
        assignedToName: g.assignedToName,
        resolutionNotes: g.resolutionNotes,
        createdAt: g.createdAt.toISOString(),
      }))}
      privacyRequests={privacyRequests.map((p) => ({
        id: p.id,
        userName: p.user.name,
        userEmail: p.user.email,
        requestType: p.requestType,
        status: p.status,
        notes: p.notes,
        createdAt: p.createdAt.toISOString(),
      }))}
    />
  );
}
