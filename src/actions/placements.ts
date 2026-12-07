"use server";

import { revalidatePath } from "next/cache";
import { PlacementAppStatus, PlacementDriveStatus, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertTenantAction,
  assertTenantOwnership,
  PLACEMENT_STAFF_ROLES,
} from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { NotificationService } from "@/lib/notifications";
import { formatDate } from "@/lib/utils";

export async function createPlacementDriveAction(input: {
  companyName: string;
  roleTitle: string;
  packageLpa: number;
  location: string;
  driveDate: string;
  deadline: string;
  minCgpa: number;
  maxBacklogs: number;
  allowedBranches: string[];
  description: string;
}) {
  const tenant = await assertTenantAction(PLACEMENT_STAFF_ROLES);
  const drive = await prisma.placementDrive.create({
    data: {
      universityId: tenant.universityId,
      companyName: input.companyName,
      roleTitle: input.roleTitle,
      packageLpa: input.packageLpa,
      location: input.location,
      driveDate: new Date(input.driveDate),
      deadline: new Date(input.deadline),
      minCgpa: input.minCgpa,
      maxBacklogs: input.maxBacklogs,
      allowedBranches: input.allowedBranches,
      description: input.description,
      status: PlacementDriveStatus.OPEN,
    },
  });

  const eligibleStudents = await prisma.student.findMany({
    where: {
      universityId: tenant.universityId,
      status: "ACTIVE",
      cgpa: { gte: input.minCgpa },
      activeBacklogs: { lte: input.maxBacklogs },
      program: {
        department: {
          code: { in: input.allowedBranches },
        },
      },
    },
    take: 25,
    include: { user: { select: { name: true, email: true } } },
  });

  for (const st of eligibleStudents) {
    await NotificationService.triggerPlacementDriveAlert({
      universityId: tenant.universityId,
      studentName: st.user.name,
      studentEmail: st.user.email,
      studentPhone: st.phone,
      companyName: drive.companyName,
      roleTitle: drive.roleTitle,
      packageLpa: drive.packageLpa,
      deadlineLabel: formatDate(drive.deadline),
    });
  }

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "PLACEMENT_DRIVE_CREATED",
    entityType: "PlacementDrive",
    entityId: drive.id,
    details: { company: drive.companyName, notifiedCount: eligibleStudents.length },
  });

  revalidatePath("/placements");
  revalidatePath("/notifications");
  return drive;
}

export async function applyPlacementDriveAction(driveId: string, resumeUrl?: string) {
  const tenant = await assertTenantAction([Role.STUDENT]);
  if (!tenant.user.studentId) throw new Error("Student profile missing.");

  const [drive, student] = await Promise.all([
    prisma.placementDrive.findUnique({ where: { id: driveId } }),
    prisma.student.findUnique({
      where: { id: tenant.user.studentId },
      include: { program: { include: { department: true } } },
    }),
  ]);

  if (!drive || !student) throw new Error("Drive or student not found.");
  await assertTenantOwnership(drive.universityId, tenant.universityId, tenant.user, "PlacementDrive");

  if (drive.status !== PlacementDriveStatus.OPEN) {
    throw new Error("Applications are closed for this drive.");
  }
  if (student.cgpa < drive.minCgpa) {
    throw new Error(`Ineligible: Minimum CGPA ${drive.minCgpa} required (yours: ${student.cgpa}).`);
  }
  if (student.activeBacklogs > drive.maxBacklogs) {
    throw new Error(`Ineligible: Max ${drive.maxBacklogs} active backlogs allowed (yours: ${student.activeBacklogs}).`);
  }
  if (!drive.allowedBranches.includes(student.program.department.code)) {
    throw new Error(`Ineligible: Branch ${student.program.department.code} not in allowed branches.`);
  }

  const app = await prisma.placementApplication.create({
    data: {
      driveId,
      studentId: student.id,
      resumeUrl: resumeUrl || null,
    },
  });

  revalidatePath("/placements");
  return app;
}

export async function updatePlacementApplicationStatusAction(
  applicationId: string,
  status: PlacementAppStatus,
  remarks?: string
) {
  const tenant = await assertTenantAction(PLACEMENT_STAFF_ROLES);
  const existing = await prisma.placementApplication.findUnique({
    where: { id: applicationId },
    include: { drive: true },
  });
  if (!existing) throw new Error("Application not found.");
  await assertTenantOwnership(existing.drive.universityId, tenant.universityId, tenant.user, "PlacementApp");

  const app = await prisma.placementApplication.update({
    where: { id: applicationId },
    data: { status, remarks },
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "PLACEMENT_STATUS_UPDATED",
    entityType: "PlacementApplication",
    entityId: applicationId,
    details: { status, remarks },
  });

  revalidatePath("/placements");
  return app;
}
