import { AlertSeverity, Role, UniversityStatus } from "@prisma/client";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { recordSecurityAlert } from "@/lib/security";

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Platform Super Admin",
  COLLEGE_ADMIN: "University Admin",
  PRINCIPAL: "Principal / Director",
  DEPARTMENT_HEAD: "Head of Department (HOD)",
  FACULTY: "Faculty / Teacher",
  EXAM_CONTROLLER: "Examination Controller",
  FINANCE_OFFICER: "Accountant / Finance",
  ADMISSION_OFFICER: "Admission Officer",
  LIBRARIAN: "Librarian",
  RECEPTIONIST: "Receptionist",
  STUDENT: "Student",
  PARENT: "Parent / Guardian",
  TRANSPORT_MANAGER: "Transport Manager",
  HOSTEL_WARDEN: "Hostel Warden",
  HR_MANAGER: "HR / Staff Manager",
  PLACEMENT_OFFICER: "Placement Officer",
};

export const UNIVERSITY_ADMIN_ROLES: Role[] = ["COLLEGE_ADMIN", "PRINCIPAL"];
export const EXECUTIVE_ADMIN_ROLES: Role[] = ["SUPER_ADMIN", "COLLEGE_ADMIN", "PRINCIPAL"];
export const GOVERNANCE_ROLES: Role[] = ["COLLEGE_ADMIN", "PRINCIPAL", "HR_MANAGER"];
export const ADMISSION_STAFF_ROLES: Role[] = [
  "COLLEGE_ADMIN",
  "PRINCIPAL",
  "ADMISSION_OFFICER",
  "RECEPTIONIST",
];
export const TEACHING_ROLES: Role[] = [
  "COLLEGE_ADMIN",
  "PRINCIPAL",
  "DEPARTMENT_HEAD",
  "FACULTY",
];
export const EXAM_STAFF_ROLES: Role[] = [
  "COLLEGE_ADMIN",
  "PRINCIPAL",
  "DEPARTMENT_HEAD",
  "FACULTY",
  "EXAM_CONTROLLER",
];
export const FINANCE_STAFF_ROLES: Role[] = ["COLLEGE_ADMIN", "PRINCIPAL", "FINANCE_OFFICER"];
export const LIBRARY_STAFF_ROLES: Role[] = ["COLLEGE_ADMIN", "LIBRARIAN"];
export const HOSTEL_STAFF_ROLES: Role[] = ["COLLEGE_ADMIN", "HOSTEL_WARDEN"];
export const TRANSPORT_STAFF_ROLES: Role[] = ["COLLEGE_ADMIN", "TRANSPORT_MANAGER"];
export const HR_STAFF_ROLES: Role[] = ["COLLEGE_ADMIN", "PRINCIPAL", "HR_MANAGER"];
export const PLACEMENT_STAFF_ROLES: Role[] = ["COLLEGE_ADMIN", "PRINCIPAL", "PLACEMENT_OFFICER"];

export const STUDENT_DIRECTORY_ROLES: Role[] = [
  "COLLEGE_ADMIN",
  "PRINCIPAL",
  "DEPARTMENT_HEAD",
  "FACULTY",
  "EXAM_CONTROLLER",
  "FINANCE_OFFICER",
  "ADMISSION_OFFICER",
  "LIBRARIAN",
  "RECEPTIONIST",
  "TRANSPORT_MANAGER",
  "HOSTEL_WARDEN",
  "HR_MANAGER",
  "PLACEMENT_OFFICER",
];

export const PERMISSION_MODULES = [
  "students.view",
  "students.manage",
  "admissions.manage",
  "academics.manage",
  "attendance.mark",
  "exams.manage",
  "exams.publish",
  "fees.manage",
  "library.manage",
  "hostel.manage",
  "transport.manage",
  "placements.manage",
  "certificates.manage",
  "hr.manage",
  "grievances.manage",
  "notices.manage",
  "settings.manage",
  "users.manage",
  "reports.export",
] as const;

export type PermissionKey = (typeof PERMISSION_MODULES)[number];

export const DEFAULT_ROLE_PERMISSIONS: Record<Role, PermissionKey[]> = {
  SUPER_ADMIN: [], // Platform-scoped unless explicit SupportAccessGrant exists
  COLLEGE_ADMIN: [...PERMISSION_MODULES],
  PRINCIPAL: [...PERMISSION_MODULES],
  DEPARTMENT_HEAD: [
    "students.view",
    "academics.manage",
    "attendance.mark",
    "exams.manage",
    "grievances.manage",
    "notices.manage",
    "reports.export",
  ],
  FACULTY: ["students.view", "academics.manage", "attendance.mark", "exams.manage", "notices.manage"],
  EXAM_CONTROLLER: ["students.view", "exams.manage", "exams.publish", "certificates.manage", "reports.export"],
  FINANCE_OFFICER: ["students.view", "fees.manage", "certificates.manage", "reports.export"],
  ADMISSION_OFFICER: ["students.view", "students.manage", "admissions.manage", "reports.export"],
  LIBRARIAN: ["students.view", "library.manage", "certificates.manage"],
  RECEPTIONIST: ["students.view", "admissions.manage", "grievances.manage", "notices.manage"],
  STUDENT: [],
  PARENT: [],
  TRANSPORT_MANAGER: ["students.view", "transport.manage"],
  HOSTEL_WARDEN: ["students.view", "hostel.manage", "certificates.manage"],
  HR_MANAGER: ["hr.manage", "users.manage", "reports.export", "notices.manage"],
  PLACEMENT_OFFICER: ["students.view", "placements.manage", "notices.manage", "reports.export"],
};

export interface TenantContext {
  user: NonNullable<Awaited<ReturnType<typeof getSessionUser>>>;
  universityId: string;
  isSupportAccess: boolean;
  supportReason?: string;
}

export async function getSessionUser() {
  const session = await auth();
  return session?.user ?? null;
}

export async function requireUser() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, isActive: true, role: true, universityId: true, email: true },
  });
  if (!dbUser || !dbUser.isActive) {
    redirect("/session-expired");
  }
  return { ...user, email: dbUser.email, role: dbUser.role, universityId: dbUser.universityId };
}

export async function requireSuperAdmin() {
  const user = await requireUser();
  if (user.role !== "SUPER_ADMIN" || user.universityId !== null) {
    redirect("/unauthorized");
  }
  return user;
}

export async function assertSuperAdminAction() {
  const user = await getSessionUser();
  if (!user) throw new Error("Unauthorized: Please sign in.");
  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, email: true, role: true, universityId: true, isActive: true },
  });
  if (!dbUser || !dbUser.isActive) {
    throw new Error("Session expired or account inactive. Please sign in again.");
  }
  if (dbUser.role !== "SUPER_ADMIN" || dbUser.universityId !== null) {
    throw new Error("Forbidden: Platform Super Admin access required.");
  }
  return { ...user, id: dbUser.id, email: dbUser.email, role: dbUser.role, universityId: dbUser.universityId };
}

/**
 * Resolves the authoritative tenant universityId from the server session or an active, audited
 * SupportAccessGrant for SUPER_ADMIN. Never trusts browser-supplied university IDs.
 */
export async function resolveAuthorizedTenant(user: NonNullable<Awaited<ReturnType<typeof getSessionUser>>>) {
  const dbUser = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, isActive: true, role: true, universityId: true },
  });
  if (!dbUser || !dbUser.isActive) {
    return null;
  }

  if (dbUser.role === "SUPER_ADMIN") {
    const activeGrant = await prisma.supportAccessGrant.findFirst({
      where: {
        superAdminId: dbUser.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });
    if (!activeGrant) {
      return null;
    }
    return {
      universityId: activeGrant.universityId,
      isSupportAccess: true,
      supportReason: activeGrant.reason,
    };
  }

  if (!dbUser.universityId) return null;

  const uni = await prisma.university.findUnique({
    where: { id: dbUser.universityId },
    select: { status: true, deletedAt: true },
  });
  if (!uni || uni.deletedAt || uni.status !== UniversityStatus.ACTIVE) {
    return null;
  }

  return {
    universityId: dbUser.universityId,
    isSupportAccess: false,
  };
}

export async function requireTenantContext(allowedRoles?: Role[]): Promise<TenantContext> {
  const user = await requireUser();
  if (user.role === "SUPER_ADMIN") {
    const tenant = await resolveAuthorizedTenant(user);
    if (!tenant) {
      redirect("/super-admin?notice=support_access_required");
    }
    return { user, ...tenant };
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    redirect("/unauthorized");
  }

  const tenant = await resolveAuthorizedTenant(user);
  if (!tenant) {
    redirect("/unauthorized?reason=university_inactive");
  }

  return { user, ...tenant };
}

export async function requireRole(allowedRoles: Role[]) {
  const user = await requireUser();
  if (!allowedRoles.includes(user.role)) {
    redirect("/unauthorized");
  }
  return user;
}

export async function assertRoleAction(allowedRoles: Role[]) {
  const session = await auth();
  if (!session?.user) {
    throw new Error("Unauthorized: Please sign in.");
  }
  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, role: true, universityId: true, isActive: true },
  });
  if (!dbUser || !dbUser.isActive) {
    throw new Error("Session expired or account inactive. Please sign in again.");
  }
  if (!allowedRoles.includes(dbUser.role)) {
    throw new Error("Forbidden: Insufficient permissions for this operation.");
  }
  return { ...session.user, id: dbUser.id, email: dbUser.email, role: dbUser.role, universityId: dbUser.universityId };
}

export async function assertTenantAction(allowedRoles?: Role[]): Promise<TenantContext> {
  const session = await auth();
  if (!session?.user) {
    throw new Error("Unauthorized: Please sign in.");
  }
  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, role: true, universityId: true, isActive: true },
  });
  if (!dbUser || !dbUser.isActive) {
    throw new Error("Session expired or account inactive. Please sign in again.");
  }
  const user = {
    ...session.user,
    id: dbUser.id,
    email: dbUser.email,
    role: dbUser.role,
    universityId: dbUser.universityId,
  };

  if (user.role === "SUPER_ADMIN") {
    const tenant = await resolveAuthorizedTenant(user);
    if (!tenant) {
      throw new Error(
        "Forbidden: Super Admin cannot modify university tenant data without an active audited Support Access Grant."
      );
    }
    return { user, ...tenant };
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    throw new Error("Forbidden: Insufficient role permissions for this operation.");
  }

  const tenant = await resolveAuthorizedTenant(user);
  if (!tenant) {
    throw new Error("Forbidden: University environment is inactive, suspended, or missing.");
  }

  return { user, ...tenant };
}

export async function assertTenantOwnership(
  recordUniversityId: string | null | undefined,
  actorUniversityId: string,
  actor: { id: string; email: string },
  resource: string
) {
  if (!recordUniversityId || recordUniversityId !== actorUniversityId) {
    await recordSecurityAlert({
      universityId: actorUniversityId,
      userId: actor.id,
      email: actor.email,
      severity: AlertSeverity.CRITICAL,
      alertType: "CROSS_TENANT_ATTEMPT",
      description: `Blocked cross-university access attempt on ${resource} (record tenant: ${recordUniversityId ?? "null"}, actor tenant: ${actorUniversityId})`,
    });
    throw new Error("Forbidden: Cross-university access denied and security alert recorded.");
  }
}

export function hasModulePermission(
  role: Role,
  permission: PermissionKey,
  universityRolePerms?: Record<string, string[]> | null,
  userCustomPerms?: string[] | null
): boolean {
  if (role === "COLLEGE_ADMIN" || role === "PRINCIPAL") return true;
  if (userCustomPerms?.includes(permission)) return true;
  if (universityRolePerms?.[role]?.includes(permission)) return true;
  return DEFAULT_ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
