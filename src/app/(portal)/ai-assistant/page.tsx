import { requireTenantContext } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { calculateAttendanceStats } from "@/lib/utils";
import { AiAssistantClient } from "@/components/ai/ai-assistant-client";

export const dynamic = "force-dynamic";

export default async function AiAssistantPage() {
  const { user, universityId } = await requireTenantContext();
  const isStudent = user.role === "STUDENT";

  const students = await prisma.student.findMany({
    where: {
      universityId,
      ...(isStudent && user.studentId ? { id: user.studentId } : {}),
    },
    take: 30,
    include: {
      user: { select: { name: true } },
      attendances: { select: { status: true } },
    },
  });

  const atRiskList = students
    .map((s) => ({
      name: s.user.name,
      enrollmentNo: s.enrollmentNo,
      attendancePct: calculateAttendanceStats(s.attendances).percentage,
      cgpa: s.cgpa,
      backlogs: s.activeBacklogs,
    }))
    .filter((x) => x.attendancePct < 75 || x.backlogs > 0 || x.cgpa < 7.0);

  const aiConfigured = Boolean(
    process.env.OLLAMA_BASE_URL || process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY
  );

  return <AiAssistantClient aiConfigured={aiConfigured} atRiskList={atRiskList} />;
}
