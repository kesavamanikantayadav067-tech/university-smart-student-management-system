import { requireTenantContext, TEACHING_ROLES } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { NoticesClient } from "@/components/notices/notices-client";

export const dynamic = "force-dynamic";

export default async function NoticesPage() {
  const { user, universityId } = await requireTenantContext();

  const notices = await prisma.announcement.findMany({
    where: {
      OR: [{ universityId }, { universityId: null }],
    },
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    include: { author: { select: { name: true } } },
  });

  const canPost = [
    ...TEACHING_ROLES,
    "PLACEMENT_OFFICER",
    "RECEPTIONIST",
    "HR_MANAGER",
  ].includes(user.role);

  return (
    <NoticesClient
      canPost={canPost}
      notices={notices.map((n) => ({
        id: n.id,
        title: n.universityId === null ? `[Platform] ${n.title}` : n.title,
        content: n.content,
        audience: n.audience,
        priority: n.priority,
        isPinned: n.isPinned,
        authorName: n.author.name,
        createdAt: n.createdAt.toISOString(),
      }))}
    />
  );
}
