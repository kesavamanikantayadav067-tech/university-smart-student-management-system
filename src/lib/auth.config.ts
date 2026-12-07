import type { NextAuthConfig } from "next-auth";
import type { Role } from "@prisma/client";

export const authConfig = {
  trustHost: true,
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 12, // 12 hours institutional session window
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id as string;
        token.role = (user as { role: Role }).role;
        token.universityId = (user as { universityId?: string | null }).universityId ?? null;
        token.universityCode = (user as { universityCode?: string | null }).universityCode ?? null;
        token.universityName = (user as { universityName?: string | null }).universityName ?? null;
        token.universityLogoUrl = (user as { universityLogoUrl?: string | null }).universityLogoUrl ?? null;
        token.facultyId = (user as { facultyId?: string | null }).facultyId ?? null;
        token.staffId = (user as { staffId?: string | null }).staffId ?? null;
        token.studentId = (user as { studentId?: string | null }).studentId ?? null;
        token.parentId = (user as { parentId?: string | null }).parentId ?? null;
        token.departmentId = (user as { departmentId?: string | null }).departmentId ?? null;
        token.isHod = Boolean((user as { isHod?: boolean }).isHod);
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as Role;
        session.user.universityId = (token.universityId as string | null) ?? null;
        session.user.universityCode = (token.universityCode as string | null) ?? null;
        session.user.universityName = (token.universityName as string | null) ?? null;
        session.user.universityLogoUrl = (token.universityLogoUrl as string | null) ?? null;
        session.user.facultyId = (token.facultyId as string | null) ?? null;
        session.user.staffId = (token.staffId as string | null) ?? null;
        session.user.studentId = (token.studentId as string | null) ?? null;
        session.user.parentId = (token.parentId as string | null) ?? null;
        session.user.departmentId = (token.departmentId as string | null) ?? null;
        session.user.isHod = Boolean(token.isHod);
      }
      return session;
    },
  },
  providers: [],
} satisfies NextAuthConfig;
