import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { authConfig } from "@/lib/auth.config";
import { checkRateLimit } from "@/lib/rate-limit";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  otp: z.string().optional(),
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        otp: { label: "2FA OTP", type: "text" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const normalizedEmail = parsed.data.email.toLowerCase().trim();
        const rl = checkRateLimit(`auth:${normalizedEmail}`, 25, 60_000);
        if (!rl.allowed) {
          throw new Error("Too many login attempts. Please wait a minute.");
        }

        const user = await prisma.user.findUnique({
          where: { email: normalizedEmail },
          include: {
            facultyProfile: { select: { id: true, departmentId: true, isHod: true } },
            studentProfile: { select: { id: true } },
            parentProfile: { select: { id: true } },
          },
        });

        if (!user || !user.isActive) {
          await prisma.loginHistory.create({
            data: { email: normalizedEmail, status: "FAILED", userAgent: "web" },
          });
          return null;
        }

        const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!valid) {
          await prisma.loginHistory.create({
            data: { userId: user.id, email: normalizedEmail, status: "FAILED", userAgent: "web" },
          });
          return null;
        }

        // Enforce 2FA OTP if user enabled twoFactorEnabled
        if (user.twoFactorEnabled) {
          const suppliedOtp = parsed.data.otp?.trim();
          const validOtp =
            suppliedOtp &&
            user.twoFactorOtp &&
            user.twoFactorOtp === suppliedOtp &&
            user.twoFactorOtpExp &&
            user.twoFactorOtpExp > new Date();

          if (!validOtp) {
            await prisma.loginHistory.create({
              data: { userId: user.id, email: normalizedEmail, status: "2FA_REQUIRED", userAgent: "web" },
            });
            throw new Error("2FA_REQUIRED");
          }
        }

        await prisma.$transaction([
          prisma.user.update({
            where: { id: user.id },
            data: { lastLoginAt: new Date(), twoFactorOtp: null, twoFactorOtpExp: null },
          }),
          prisma.loginHistory.create({
            data: { userId: user.id, email: normalizedEmail, status: "SUCCESS", userAgent: "web" },
          }),
        ]);

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          facultyId: user.facultyProfile?.id ?? null,
          studentId: user.studentProfile?.id ?? null,
          parentId: user.parentProfile?.id ?? null,
          departmentId: user.facultyProfile?.departmentId ?? null,
          isHod: user.facultyProfile?.isHod ?? false,
        };
      },
    }),
  ],
});
