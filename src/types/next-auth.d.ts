import type { Role } from "@prisma/client";
import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface User {
    role: Role;
    universityId?: string | null;
    universityCode?: string | null;
    universityName?: string | null;
    universityLogoUrl?: string | null;
    facultyId?: string | null;
    staffId?: string | null;
    studentId?: string | null;
    parentId?: string | null;
    departmentId?: string | null;
    isHod?: boolean;
  }

  interface Session {
    user: {
      id: string;
      name: string;
      email: string;
      role: Role;
      universityId: string | null;
      universityCode: string | null;
      universityName: string | null;
      universityLogoUrl: string | null;
      facultyId: string | null;
      staffId: string | null;
      studentId: string | null;
      parentId: string | null;
      departmentId: string | null;
      isHod: boolean;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id: string;
    role: Role;
    universityId?: string | null;
    universityCode?: string | null;
    universityName?: string | null;
    universityLogoUrl?: string | null;
    facultyId?: string | null;
    staffId?: string | null;
    studentId?: string | null;
    parentId?: string | null;
    departmentId?: string | null;
    isHod?: boolean;
  }
}
