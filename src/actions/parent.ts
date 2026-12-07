"use server";

import { revalidatePath } from "next/cache";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertRoleAction } from "@/lib/rbac";

export async function sendParentMessageAction(input: {
  studentId: string;
  facultyId: string;
  subject: string;
  message: string;
}) {
  const actor = await assertRoleAction([Role.PARENT, Role.SUPER_ADMIN]);
  const parent = actor.parentId
    ? await prisma.parentProfile.findUnique({ where: { id: actor.parentId } })
    : await prisma.parentProfile.findFirst();
  if (!parent) throw new Error("Parent profile not found.");

  // Verify child belongs to parent
  const child = await prisma.student.findFirst({
    where: { id: input.studentId, ...(actor.role === Role.PARENT ? { parentId: parent.id } : {}) },
  });
  if (!child) throw new Error("Forbidden: Student is not linked to this parent account.");

  const msg = await prisma.parentMessage.create({
    data: {
      parentId: parent.id,
      facultyId: input.facultyId,
      studentId: input.studentId,
      subject: input.subject,
      message: input.message,
    },
  });

  revalidatePath("/parent");
  return msg;
}

export async function submitParentComplaintAction(input: {
  studentId: string;
  category: string;
  priority: string;
  subject: string;
  description: string;
}) {
  const actor = await assertRoleAction([Role.PARENT]);
  const ticket = await prisma.helpdeskTicket.create({
    data: {
      ticketNumber: `TKT-PAR-${Date.now().toString().slice(-4)}`,
      studentId: input.studentId,
      raisedByUserId: actor.id,
      category: input.category,
      priority: input.priority,
      subject: input.subject,
      description: input.description,
    },
  });
  revalidatePath("/parent");
  revalidatePath("/certificates");
  return ticket;
}
