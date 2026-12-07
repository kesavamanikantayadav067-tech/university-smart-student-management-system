import { ADMISSION_STAFF_ROLES, requireTenantContext } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { AdmissionForm } from "@/components/students/admission-form";

export const dynamic = "force-dynamic";

export default async function NewAdmissionPage() {
  const { universityId } = await requireTenantContext(ADMISSION_STAFF_ROLES);

  const programs = await prisma.program.findMany({
    where: { universityId },
    include: {
      batches: {
        include: {
          semesters: {
            where: { isCurrent: true },
            include: { sections: true },
          },
        },
      },
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Student Admissions &amp; Onboarding</h1>
        <p className="text-sm text-muted-foreground">
          Multi-step institutional registration with APAAR/ABC ID &amp; cryptographic QR ID generation
        </p>
      </div>
      <AdmissionForm programs={programs} />
    </div>
  );
}
