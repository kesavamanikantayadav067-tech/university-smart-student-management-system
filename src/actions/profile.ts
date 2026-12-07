"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { validateStrongPassword } from "@/lib/security";

const profileSchema = z.object({
  name: z.string().min(2),
  phone: z.string().optional(),
});

export async function updateProfileAction(input: z.infer<typeof profileSchema>) {
  const user = await requireUser();
  const parsed = profileSchema.parse(input);
  await prisma.user.update({
    where: { id: user.id },
    data: { name: parsed.name.trim(), phone: parsed.phone?.trim() || null },
  });
  revalidatePath("/profile");
}

export async function changePasswordAction(input: {
  currentPassword: string;
  newPassword: string;
}) {
  const sessionUser = await requireUser();
  const err = validateStrongPassword(input.newPassword);
  if (err) throw new Error(err);

  const dbUser = await prisma.user.findUnique({ where: { id: sessionUser.id } });
  if (!dbUser) throw new Error("User not found.");

  const ok = await bcrypt.compare(input.currentPassword, dbUser.passwordHash);
  if (!ok) throw new Error("Current password is incorrect.");

  const passwordHash = await bcrypt.hash(input.newPassword, 12);
  await prisma.user.update({
    where: { id: dbUser.id },
    data: { passwordHash },
  });

  await logAudit({
    universityId: sessionUser.universityId,
    actorId: sessionUser.id,
    actorEmail: sessionUser.email,
    actorRole: sessionUser.role,
    action: "PASSWORD_CHANGED",
    entityType: "User",
    entityId: dbUser.id,
    details: {},
  });

  revalidatePath("/profile");
}

export async function toggleTwoFactorAction(enabled: boolean) {
  const sessionUser = await requireUser();
  await prisma.user.update({
    where: { id: sessionUser.id },
    data: { twoFactorEnabled: enabled },
  });
  await logAudit({
    universityId: sessionUser.universityId,
    actorId: sessionUser.id,
    actorEmail: sessionUser.email,
    actorRole: sessionUser.role,
    action: "TWO_FACTOR_TOGGLED",
    entityType: "User",
    entityId: sessionUser.id,
    details: { enabled },
  });
  revalidatePath("/profile");
}
