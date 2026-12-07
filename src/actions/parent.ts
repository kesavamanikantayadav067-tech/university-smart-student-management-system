"use server";

import { revalidatePath } from "next/cache";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { assertTenantAction, assertTenantOwnership } from "@/lib/rbac";

export async function sendParentMessageAction(input: {
  studentId: string;
  facultyId: string;
  subject: string;
  message: string;
}) {
  const tenant = await assertTenantAction([Role.PARENT, Role.COLLEGE_ADMIN]);
  const parent = tenant.user.parentId
    ? await prisma.parentProfile.findUnique({ where: { id: tenant.user.parentId } })
    : await prisma.parentProfile.findFirst({ where: { universityId: tenant.universityId } });
  if (!parent) throw new Error("Parent profile not found.");

  const [child, faculty] = await Promise.all([
    prisma.student.findFirst({
      where: {
        id: input.studentId,
        universityId: tenant.universityId,
        ...(tenant.user.role === Role.PARENT ? { parentId: parent.id } : {}),
      },
    }),
    prisma.facultyProfile.findUnique({ where: { id: input.facultyId } }),
  ]);
  if (!child) throw new Error("Forbidden: Student is not linked to this parent account.");
  if (!faculty) throw new Error("Faculty not found.");
  await assertTenantOwnership(faculty.universityId, tenant.universityId, tenant.user, "ParentMessage.Faculty");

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
  const tenant = await assertTenantAction([Role.PARENT]);
  if (!tenant.user.parentId) throw new Error("Parent profile missing.");

  const child = await prisma.student.findFirst({
    where: {
      id: input.studentId,
      universityId: tenant.universityId,
      parentId: tenant.user.parentId,
    },
  });
  if (!child) throw new Error("Forbidden: Child not linked to parent account.");

  const ticket = await prisma.helpdeskTicket.create({
    data: {
      universityId: tenant.universityId,
      ticketNumber: `TKT-PAR-${Date.now().toString().slice(-6)}`,
      studentId: child.id,
      raisedByUserId: tenant.user.id,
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
