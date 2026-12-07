"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { assertRoleAction, EXECUTIVE_ADMIN_ROLES } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";

export async function updateInstitutionSettingsAction(input: {
  institutionName: string;
  shortName: string;
  address: string;
  contactEmail: string;
  contactPhone: string;
  academicYearLabel: string;
  minAttendancePct: number;
  notificationsEnabled: boolean;
}) {
  const actor = await assertRoleAction(EXECUTIVE_ADMIN_ROLES);
  const updated = await prisma.institutionSetting.upsert({
    where: { key: "DEFAULT" },
    update: input,
    create: {
      key: "DEFAULT",
      ...input,
      gradingRulesJson: [
        { grade: "O", minMarks: 90, point: 10 },
        { grade: "A+", minMarks: 80, point: 9 },
        { grade: "A", minMarks: 70, point: 8 },
        { grade: "B+", minMarks: 60, point: 7 },
        { grade: "B", minMarks: 50, point: 6 },
        { grade: "C", minMarks: 40, point: 5 },
        { grade: "F", minMarks: 0, point: 0 },
      ],
    },
  });

  await logAudit({
    actorId: actor.id,
    actorEmail: actor.email,
    actorRole: actor.role,
    action: "INSTITUTION_SETTINGS_UPDATED",
    entityType: "InstitutionSetting",
    entityId: updated.id,
    details: input,
  });

  revalidatePath("/settings");
  return updated;
}
