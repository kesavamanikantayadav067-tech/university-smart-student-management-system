import { requireTenantContext, UNIVERSITY_ADMIN_ROLES } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { NotificationsClient } from "@/components/notifications/notifications-client";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const { universityId } = await requireTenantContext(UNIVERSITY_ADMIN_ROLES);

  const logs = await prisma.notificationLog.findMany({
    where: { universityId },
    orderBy: { createdAt: "desc" },
    take: 60,
  });

  return (
    <NotificationsClient
      logs={logs.map((l) => ({
        id: l.id,
        channel: l.channel,
        eventType: l.eventType,
        recipientName: l.recipientName,
        recipientEmail: l.recipientEmail,
        recipientPhone: l.recipientPhone,
        subject: l.subject,
        body: l.body,
        payloadJson: l.payloadJson,
        attachmentName: l.attachmentName,
        status: l.status,
        providerMessageId: l.providerMessageId,
        createdAt: l.createdAt.toISOString(),
      }))}
    />
  );
}
