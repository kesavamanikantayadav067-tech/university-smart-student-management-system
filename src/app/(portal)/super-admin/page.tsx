import { Role } from "@prisma/client";
import { requireSuperAdmin } from "@/lib/rbac";
import { getPlatformSettings } from "@/lib/platform";
import { prisma } from "@/lib/prisma";
import { SuperAdminClient } from "@/components/super-admin/super-admin-client";

export const dynamic = "force-dynamic";

async function measureDbLatencyMs() {
  const pingStart = Date.now();
  await prisma.$queryRaw`SELECT 1`;
  return Date.now() - pingStart;
}

export default async function SuperAdminPage() {
  const actor = await requireSuperAdmin();
  const dbLatencyMs = await measureDbLatencyMs();

  const [
    platform,
    universities,
    totalStudentsAggregate,
    totalFacultyAggregate,
    alerts,
    supportRequests,
    announcements,
    audits,
    activeSupportGrant,
  ] = await Promise.all([
    getPlatformSettings(),
    prisma.university.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      include: {
        users: {
          where: { role: Role.COLLEGE_ADMIN },
          select: { id: true, name: true, email: true, isActive: true },
        },
        _count: {
          select: {
            students: true,
            facultyProfiles: true,
            departments: true,
          },
        },
      },
    }),
    prisma.student.count(),
    prisma.facultyProfile.count(),
    prisma.securityAlert.findMany({
      orderBy: { createdAt: "desc" },
      take: 40,
      include: { university: { select: { code: true } } },
    }),
    prisma.supportRequest.findMany({
      orderBy: { createdAt: "desc" },
      take: 40,
      include: {
        university: { select: { code: true } },
        submittedBy: { select: { email: true } },
      },
    }),
    prisma.announcement.findMany({
      where: { universityId: null },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
    prisma.auditLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
    prisma.supportAccessGrant.findFirst({
      where: {
        superAdminId: actor.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
      include: { university: { select: { name: true, code: true } } },
    }),
  ]);

  const activeCount = universities.filter((u) => u.status === "ACTIVE").length;
  const pendingCount = universities.filter((u) => u.status === "PENDING").length;
  const suspendedCount = universities.filter((u) => u.status === "SUSPENDED").length;

  return (
    <SuperAdminClient
      stats={{
        totalUniversities: universities.length,
        activeUniversities: activeCount,
        pendingUniversities: pendingCount,
        suspendedUniversities: suspendedCount,
        totalStudentsAggregate,
        totalFacultyAggregate,
        openAlerts: alerts.filter((a) => !a.resolved).length,
        openSupportRequests: supportRequests.filter((s) => s.status !== "RESOLVED").length,
        dbLatencyMs,
      }}
      universities={universities.map((u) => ({
        id: u.id,
        name: u.name,
        shortName: u.shortName,
        code: u.code,
        slug: u.slug,
        email: u.email,
        phone: u.phone,
        city: u.city,
        state: u.state,
        logoUrl: u.logoUrl,
        status: u.status,
        subscriptionPlan: u.subscriptionPlan,
        subscriptionStatus: u.subscriptionStatus,
        createdAt: u.createdAt.toISOString(),
        studentCount: u._count.students,
        facultyCount: u._count.facultyProfiles,
        departmentCount: u._count.departments,
        admins: u.users,
      }))}
      alerts={alerts.map((a) => ({
        id: a.id,
        universityCode: a.university?.code ?? null,
        email: a.email,
        severity: a.severity,
        alertType: a.alertType,
        description: a.description,
        ipAddress: a.ipAddress,
        resolved: a.resolved,
        createdAt: a.createdAt.toISOString(),
      }))}
      supportRequests={supportRequests.map((s) => ({
        id: s.id,
        ticketNumber: s.ticketNumber,
        universityCode: s.university?.code ?? "N/A",
        submittedByEmail: s.submittedBy?.email ?? "unknown",
        category: s.category,
        priority: s.priority,
        subject: s.subject,
        description: s.description,
        status: s.status,
        resolution: s.resolution,
        createdAt: s.createdAt.toISOString(),
      }))}
      announcements={announcements.map((n) => ({
        id: n.id,
        title: n.title,
        content: n.content,
        audience: n.audience,
        priority: n.priority,
        isPinned: n.isPinned,
        createdAt: n.createdAt.toISOString(),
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
      activeSupportGrant={
        activeSupportGrant && activeSupportGrant.university
          ? {
              id: activeSupportGrant.id,
              universityName: activeSupportGrant.university.name,
              universityCode: activeSupportGrant.university.code,
              reason: activeSupportGrant.reason,
              expiresAt: activeSupportGrant.expiresAt.toISOString(),
            }
          : null
      }
      platformSetting={{
        platformName: platform.platformName,
        shortName: platform.shortName,
        tagline: platform.tagline,
        logoUrl: platform.logoUrl,
        primaryColor: platform.primaryColor,
        secondaryColor: platform.secondaryColor,
        supportEmail: platform.supportEmail,
        supportPhone: platform.supportPhone,
        allowUniversitySignup: platform.allowUniversitySignup,
        maintenanceMode: platform.maintenanceMode,
        dpdpNoticeText: platform.dpdpNoticeText,
      }}
    />
  );
}
