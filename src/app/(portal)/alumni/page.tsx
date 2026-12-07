import { PLACEMENT_STAFF_ROLES, requireTenantContext } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { AlumniClient } from "@/components/alumni/alumni-client";

export const dynamic = "force-dynamic";

export default async function AlumniPage() {
  const { user, universityId } = await requireTenantContext([...PLACEMENT_STAFF_ROLES, "STUDENT"]);

  const alumni = await prisma.alumniProfile.findMany({
    where: { universityId },
    orderBy: { graduationYear: "desc" },
    include: {
      student: {
        include: {
          user: { select: { name: true, email: true } },
          program: { select: { code: true } },
        },
      },
    },
  });

  return (
    <AlumniClient
      canManage={PLACEMENT_STAFF_ROLES.includes(user.role)}
      currentStudentId={user.studentId}
      alumni={alumni.map((a) => ({
        id: a.id,
        studentId: a.studentId,
        name: a.student.user.name,
        email: a.student.user.email,
        enrollmentNo: a.student.enrollmentNo,
        programCode: a.student.program.code,
        graduationYear: a.graduationYear,
        degreeAwarded: a.degreeAwarded,
        finalCgpa: a.finalCgpa,
        currentCompany: a.currentCompany,
        currentRole: a.currentRole,
        city: a.city,
        linkedInUrl: a.linkedInUrl,
        isMentorAvailable: a.isMentorAvailable,
      }))}
    />
  );
}
