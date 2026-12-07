"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { AttendanceStatus, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  assertTenantAction,
  assertTenantOwnership,
  HR_STAFF_ROLES,
  PLACEMENT_STAFF_ROLES,
} from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { validateStrongPassword } from "@/lib/security";

export async function createStaffProfileAction(input: {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: Role;
  employeeId: string;
  departmentName: string;
  designation: string;
  staffCategory: string;
  basicSalary: number;
}) {
  const tenant = await assertTenantAction(HR_STAFF_ROLES);
  if (input.role === Role.SUPER_ADMIN || input.role === Role.STUDENT || input.role === Role.PARENT) {
    throw new Error("Invalid staff role.");
  }
  const pwdErr = validateStrongPassword(input.password);
  if (pwdErr) throw new Error(pwdErr);

  const email = input.email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new Error("An account with this email already exists.");

  const passwordHash = await bcrypt.hash(input.password, 12);
  const staff = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        universityId: tenant.universityId,
        name: input.name.trim(),
        email,
        phone: input.phone.trim(),
        passwordHash,
        role: input.role,
        isActive: true,
        emailVerified: new Date(),
        consentGivenAt: new Date(),
        privacyPolicyVersion: "2026.1",
      },
    });

    return tx.staffProfile.create({
      data: {
        universityId: tenant.universityId,
        userId: user.id,
        employeeId: input.employeeId.toUpperCase().trim(),
        departmentName: input.departmentName.trim(),
        designation: input.designation.trim(),
        staffCategory: input.staffCategory.trim(),
        phone: input.phone.trim(),
        basicSalary: input.basicSalary,
      },
    });
  });

  await logAudit({
    universityId: tenant.universityId,
    actorId: tenant.user.id,
    actorEmail: tenant.user.email,
    actorRole: tenant.user.role,
    action: "STAFF_CREATED",
    entityType: "StaffProfile",
    entityId: staff.id,
    details: { employeeId: staff.employeeId, role: input.role },
  });

  revalidatePath("/staff");
  revalidatePath("/users");
  return staff;
}

export async function markStaffAttendanceAction(input: {
  staffId: string;
  date: string;
  status: AttendanceStatus;
  remarks?: string;
}) {
  const tenant = await assertTenantAction(HR_STAFF_ROLES);
  const staff = await prisma.staffProfile.findUnique({ where: { id: input.staffId } });
  if (!staff) throw new Error("Staff profile not found.");
  await assertTenantOwnership(staff.universityId, tenant.universityId, tenant.user, "StaffAttendance");

  const d = new Date(`${input.date}T00:00:00Z`);
  await prisma.staffAttendance.upsert({
    where: { staffId_date: { staffId: staff.id, date: d } },
    update: { status: input.status, remarks: input.remarks },
    create: { staffId: staff.id, date: d, status: input.status, remarks: input.remarks },
  });

  revalidatePath("/staff");
}

export async function generateStaffSalaryAction(input: {
  staffId: string;
  monthLabel: string;
  allowances: number;
  deductions: number;
}) {
  const tenant = await assertTenantAction([...HR_STAFF_ROLES, Role.FINANCE_OFFICER]);
  const staff = await prisma.staffProfile.findUnique({ where: { id: input.staffId } });
  if (!staff) throw new Error("Staff profile not found.");
  await assertTenantOwnership(staff.universityId, tenant.universityId, tenant.user, "StaffSalary");

  const netSalary = Math.max(0, staff.basicSalary + input.allowances - input.deductions);
  const record = await prisma.staffSalaryRecord.upsert({
    where: { staffId_monthLabel: { staffId: staff.id, monthLabel: input.monthLabel.trim() } },
    update: {
      basicPay: staff.basicSalary,
      allowances: input.allowances,
      deductions: input.deductions,
      netSalary,
      status: "PAID",
      paidAt: new Date(),
    },
    create: {
      staffId: staff.id,
      monthLabel: input.monthLabel.trim(),
      basicPay: staff.basicSalary,
      allowances: input.allowances,
      deductions: input.deductions,
      netSalary,
      status: "PAID",
      paidAt: new Date(),
    },
  });

  revalidatePath("/staff");
  return record;
}

export async function updateAlumniProfileAction(input: {
  alumniId: string;
  currentCompany: string;
  currentRole: string;
  city: string;
  linkedInUrl?: string;
  isMentorAvailable: boolean;
}) {
  const tenant = await assertTenantAction([...PLACEMENT_STAFF_ROLES, Role.STUDENT]);
  const alumni = await prisma.alumniProfile.findUnique({ where: { id: input.alumniId } });
  if (!alumni) throw new Error("Alumni profile not found.");
  await assertTenantOwnership(alumni.universityId, tenant.universityId, tenant.user, "AlumniProfile");

  if (tenant.user.role === Role.STUDENT && alumni.studentId !== tenant.user.studentId) {
    throw new Error("Forbidden: You can only update your own alumni record.");
  }

  await prisma.alumniProfile.update({
    where: { id: alumni.id },
    data: {
      currentCompany: input.currentCompany.trim(),
      currentRole: input.currentRole.trim(),
      city: input.city.trim(),
      linkedInUrl: input.linkedInUrl?.trim() || null,
      isMentorAvailable: input.isMentorAvailable,
    },
  });

  revalidatePath("/alumni");
}
