import type { NextAuthConfig } from "next-auth";
import type { Role } from "@prisma/client";

export const authConfig = {
  trustHost: true,
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * 7,
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id as string;
        token.role = (user as { role: Role }).role;
        token.facultyId = (user as { facultyId?: string | null }).facultyId ?? null;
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
        session.user.facultyId = (token.facultyId as string | null) ?? null;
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
