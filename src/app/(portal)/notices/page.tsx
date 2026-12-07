import { requireUser } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { NoticesClient } from "@/components/notices/notices-client";

export const dynamic = "force-dynamic";

export default async function NoticesPage() {
  const user = await requireUser();
  const notices = await prisma.announcement.findMany({
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    include: { author: { select: { name: true } } },
  });

  return (
    <NoticesClient
      canPost={["SUPER_ADMIN", "FACULTY", "PLACEMENT_OFFICER"].includes(user.role)}
      notices={notices.map((n) => ({
        id: n.id,
        title: n.title,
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
