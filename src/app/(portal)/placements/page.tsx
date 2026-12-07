import { EXECUTIVE_ADMIN_ROLES, requireRole } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { PlacementsClient } from "@/components/placements/placements-client";

export const dynamic = "force-dynamic";

export default async function PlacementsPage() {
  const user = await requireRole([...EXECUTIVE_ADMIN_ROLES, "PLACEMENT_OFFICER", "STUDENT"]);
  const isStudent = user.role === "STUDENT";

  const [drives, student] = await Promise.all([
    prisma.placementDrive.findMany({
      orderBy: { driveDate: "asc" },
      include: {
        applications: {
          include: { student: { include: { user: { select: { name: true } } } } },
        },
      },
    }),
    isStudent && user.studentId
      ? prisma.student.findUnique({
          where: { id: user.studentId },
          include: { program: { include: { department: true } } },
        })
      : Promise.resolve(null),
  ]);

  return (
    <PlacementsClient
      data={{
        role: user.role,
        studentProfile: student
          ? {
              cgpa: student.cgpa,
              activeBacklogs: student.activeBacklogs,
              branch: student.program.department.code,
            }
          : null,
        drives: drives.map((d) => {
          const myApp = student ? d.applications.find((a) => a.studentId === student.id) : undefined;
          return {
            id: d.id,
            companyName: d.companyName,
            roleTitle: d.roleTitle,
            packageLpa: d.packageLpa,
            location: d.location,
            driveDate: d.driveDate.toISOString(),
            deadline: d.deadline.toISOString(),
            minCgpa: d.minCgpa,
            maxBacklogs: d.maxBacklogs,
            allowedBranches: d.allowedBranches,
            description: d.description,
            myAppStatus: myApp?.status ?? null,
            applications: isStudent
              ? []
              : d.applications.map((a) => ({
                  id: a.id,
                  studentName: a.student.user.name,
                  enrollmentNo: a.student.enrollmentNo,
                  cgpa: a.student.cgpa,
                  status: a.status,
                })),
          };
        }),
      }}
    />
  );
}
