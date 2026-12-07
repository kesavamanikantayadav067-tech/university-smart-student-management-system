import { Role } from "@prisma/client";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: "Super Administrator",
  COLLEGE_ADMIN: "College Administrator",
  PRINCIPAL: "Principal / Director",
  DEPARTMENT_HEAD: "Department Head (HOD)",
  FACULTY: "Faculty / Teacher",
  STUDENT: "Student",
  PARENT: "Parent / Guardian",
  FINANCE_OFFICER: "Accountant / Finance",
  LIBRARIAN: "Librarian",
  EXAM_CONTROLLER: "Examination Controller",
  HOSTEL_WARDEN: "Hostel Warden",
  TRANSPORT_MANAGER: "Transport Manager",
  PLACEMENT_OFFICER: "Placement Officer",
};

export const EXECUTIVE_ADMIN_ROLES: Role[] = ["SUPER_ADMIN", "COLLEGE_ADMIN", "PRINCIPAL"];
export const TEACHING_ROLES: Role[] = ["SUPER_ADMIN", "COLLEGE_ADMIN", "PRINCIPAL", "DEPARTMENT_HEAD", "FACULTY"];
export const EXAM_STAFF_ROLES: Role[] = ["SUPER_ADMIN", "COLLEGE_ADMIN", "PRINCIPAL", "DEPARTMENT_HEAD", "FACULTY", "EXAM_CONTROLLER"];
export const FINANCE_STAFF_ROLES: Role[] = ["SUPER_ADMIN", "COLLEGE_ADMIN", "PRINCIPAL", "FINANCE_OFFICER"];
export const LIBRARY_STAFF_ROLES: Role[] = ["SUPER_ADMIN", "COLLEGE_ADMIN", "LIBRARIAN", "PLACEMENT_OFFICER"];
export const HOSTEL_STAFF_ROLES: Role[] = ["SUPER_ADMIN", "COLLEGE_ADMIN", "HOSTEL_WARDEN", "PLACEMENT_OFFICER"];
export const TRANSPORT_STAFF_ROLES: Role[] = ["SUPER_ADMIN", "COLLEGE_ADMIN", "TRANSPORT_MANAGER", "PLACEMENT_OFFICER"];
export const STUDENT_DIRECTORY_ROLES: Role[] = [
  "SUPER_ADMIN",
  "COLLEGE_ADMIN",
  "PRINCIPAL",
  "DEPARTMENT_HEAD",
  "FACULTY",
  "FINANCE_OFFICER",
  "LIBRARIAN",
  "EXAM_CONTROLLER",
  "HOSTEL_WARDEN",
  "TRANSPORT_MANAGER",
  "PLACEMENT_OFFICER",
];

export async function getSessionUser() {
  const session = await auth();
  return session?.user ?? null;
}

export async function requireUser() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

export async function requireRole(allowedRoles: Role[]) {
  const user = await requireUser();
  if (!allowedRoles.includes(user.role)) {
    redirect("/dashboard");
  }
  return user;
}

export async function assertRoleAction(allowedRoles: Role[]) {
  const session = await auth();
  if (!session?.user) {
    throw new Error("Unauthorized: Please sign in.");
  }
  if (!allowedRoles.includes(session.user.role)) {
    throw new Error("Forbidden: Insufficient permissions for this operation.");
  }
  return session.user;
}
