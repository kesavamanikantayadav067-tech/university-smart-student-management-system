import { EXECUTIVE_ADMIN_ROLES, requireRole } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { AdmissionsClient } from "@/components/admissions/admissions-client";

export const dynamic = "force-dynamic";

export default async function AdmissionsPage() {
  await requireRole(EXECUTIVE_ADMIN_ROLES);

  const [applications, programs] = await Promise.all([
    prisma.admissionApplication.findMany({ orderBy: { previousScorePct: "desc" } }),
    prisma.program.findMany(),
  ]);
  const progMap = new Map(programs.map((p) => [p.id, p.name]));

  return (
    <AdmissionsClient
      applications={applications.map((a) => ({
        id: a.id,
        applicationNo: a.applicationNo,
        applicantName: a.applicantName,
        email: a.email,
        phone: a.phone,
        programName: progMap.get(a.programId) ?? "Program",
        previousSchool: a.previousSchool,
        previousScorePct: a.previousScorePct,
        meritRank: a.meritRank,
        categoryQuota: a.categoryQuota,
        status: a.status,
        remarks: a.remarks,
      }))}
    />
  );
}
