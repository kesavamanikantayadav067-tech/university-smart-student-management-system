import { requireTenantContext, UNIVERSITY_ADMIN_ROLES } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { SettingsClient } from "@/components/settings/settings-client";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { universityId } = await requireTenantContext(UNIVERSITY_ADMIN_ROLES);

  const [uni, supportTickets] = await Promise.all([
    prisma.university.findUniqueOrThrow({ where: { id: universityId } }),
    prisma.supportRequest.findMany({
      where: { universityId },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);

  return (
    <SettingsClient
      universityCode={uni.code}
      universitySlug={uni.slug}
      initial={{
        institutionName: uni.name,
        shortName: uni.shortName,
        address: uni.address,
        city: uni.city,
        state: uni.state,
        website: uni.website,
        registrarName: uni.registrarName,
        accreditation: uni.accreditation,
        contactEmail: uni.email,
        contactPhone: uni.phone,
        academicYearLabel: uni.academicYearLabel,
        minAttendancePct: uni.minAttendancePct,
        notificationsEnabled: uni.notificationsEnabled,
        primaryColor: uni.primaryColor,
        secondaryColor: uni.secondaryColor,
        logoUrl: uni.logoUrl,
        headerImageUrl: uni.headerImageUrl,
        razorpayKeyId: uni.razorpayKeyId || "",
        stripePublishableKey: uni.stripePublishableKey || "",
        hasRazorpaySecret: Boolean(uni.razorpayKeySecret),
        hasStripeSecret: Boolean(uni.stripeSecretKey),
      }}
      supportTickets={supportTickets.map((s) => ({
        id: s.id,
        ticketNumber: s.ticketNumber,
        category: s.category,
        priority: s.priority,
        subject: s.subject,
        status: s.status,
        resolution: s.resolution,
        createdAt: s.createdAt.toISOString(),
      }))}
    />
  );
}
