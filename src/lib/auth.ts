import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { AlertSeverity, Role, UniversityStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { authConfig } from "@/lib/auth.config";
import { checkRateLimit } from "@/lib/rate-limit";
import { recordSecurityAlert } from "@/lib/security";

class AuthErrorWithCode extends CredentialsSignin {
  constructor(code: string) {
    super();
    this.code = code;
  }
}

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  universityCode: z.string().optional(),
  loginMode: z.enum(["UNIVERSITY", "PLATFORM"]).optional(),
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
        universityCode: { label: "University Code", type: "text" },
        loginMode: { label: "Login Mode", type: "text" },
        otp: { label: "2FA OTP", type: "text" },
      },
      async authorize(credentials, request) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const normalizedEmail = parsed.data.email.toLowerCase().trim();
        const rawUniCode = parsed.data.universityCode?.trim() || "";
        const ip =
          request?.headers?.get("x-forwarded-for")?.split(",")[0]?.trim() ||
          request?.headers?.get("x-real-ip") ||
          "unknown";
        const ua = request?.headers?.get("user-agent")?.slice(0, 180) || "web";

        const rl = checkRateLimit(`auth:${normalizedEmail}:${ip}`, 20, 60_000);
        if (!rl.allowed) {
          await recordSecurityAlert({
            email: normalizedEmail,
            severity: AlertSeverity.HIGH,
            alertType: "BRUTE_FORCE",
            description: `Login rate limit exceeded for ${normalizedEmail}`,
            ipAddress: ip,
            userAgent: ua,
          });
          throw new AuthErrorWithCode("RATE_LIMITED");
        }

        let targetUniversity = null;
        if (rawUniCode) {
          targetUniversity = await prisma.university.findFirst({
            where: {
              OR: [
                { code: { equals: rawUniCode, mode: "insensitive" } },
                { slug: { equals: rawUniCode.toLowerCase(), mode: "insensitive" } },
              ],
              deletedAt: null,
            },
          });

          if (!targetUniversity) {
            throw new AuthErrorWithCode("UNIVERSITY_NOT_FOUND");
          }
          if (targetUniversity.status === UniversityStatus.PENDING) {
            throw new AuthErrorWithCode("UNIVERSITY_PENDING");
          }
          if (targetUniversity.status !== UniversityStatus.ACTIVE) {
            throw new AuthErrorWithCode("UNIVERSITY_SUSPENDED");
          }
        }

        const user = await prisma.user.findUnique({
          where: { email: normalizedEmail },
          include: {
            university: true,
            facultyProfile: { select: { id: true, departmentId: true, isHod: true } },
            staffProfile: { select: { id: true } },
            studentProfile: { select: { id: true } },
            parentProfile: { select: { id: true } },
          },
        });

        if (!user) {
          await prisma.loginHistory.create({
            data: {
              universityId: targetUniversity?.id ?? null,
              email: normalizedEmail,
              status: "FAILED",
              ipAddress: ip,
              userAgent: ua,
            },
          });
          return null;
        }

        // Enforce strict university boundary
        if (user.role === Role.SUPER_ADMIN) {
          if (rawUniCode) {
            throw new AuthErrorWithCode("CROSS_TENANT_DENIED");
          }
        } else {
          if (!targetUniversity) {
            throw new AuthErrorWithCode("UNIVERSITY_CODE_REQUIRED");
          }
          if (user.universityId !== targetUniversity.id) {
            await recordSecurityAlert({
              universityId: targetUniversity.id,
              userId: user.id,
              email: normalizedEmail,
              severity: AlertSeverity.CRITICAL,
              alertType: "CROSS_TENANT_ATTEMPT",
              description: `User ${normalizedEmail} attempted login inside foreign university ${targetUniversity.code}`,
              ipAddress: ip,
              userAgent: ua,
            });
            await prisma.loginHistory.create({
              data: {
                universityId: targetUniversity.id,
                userId: user.id,
                email: normalizedEmail,
                status: "FAILED",
                ipAddress: ip,
                userAgent: ua,
              },
            });
            throw new AuthErrorWithCode("CROSS_TENANT_DENIED");
          }
        }

        if (!user.isActive) {
          throw new AuthErrorWithCode("ACCOUNT_INACTIVE");
        }

        if (user.lockedUntil && user.lockedUntil > new Date()) {
          await prisma.loginHistory.create({
            data: {
              universityId: user.universityId,
              userId: user.id,
              email: normalizedEmail,
              status: "LOCKED",
              ipAddress: ip,
              userAgent: ua,
            },
          });
          throw new AuthErrorWithCode("ACCOUNT_LOCKED");
        }

        const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!valid) {
          const nextAttempts = user.failedLoginAttempts + 1;
          const shouldLock = nextAttempts >= 5;
          await prisma.user.update({
            where: { id: user.id },
            data: {
              failedLoginAttempts: nextAttempts,
              lockedUntil: shouldLock ? new Date(Date.now() + 15 * 60_000) : null,
            },
          });
          if (shouldLock) {
            await recordSecurityAlert({
              universityId: user.universityId,
              userId: user.id,
              email: normalizedEmail,
              severity: AlertSeverity.HIGH,
              alertType: "ACCOUNT_LOCKED",
              description: `Account locked for 15 minutes after ${nextAttempts} failed login attempts.`,
              ipAddress: ip,
              userAgent: ua,
            });
          }
          await prisma.loginHistory.create({
            data: {
              universityId: user.universityId,
              userId: user.id,
              email: normalizedEmail,
              status: shouldLock ? "LOCKED" : "FAILED",
              ipAddress: ip,
              userAgent: ua,
            },
          });
          if (shouldLock) throw new AuthErrorWithCode("ACCOUNT_LOCKED");
          return null;
        }

        // Enforce 2FA OTP if enabled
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
              data: {
                universityId: user.universityId,
                userId: user.id,
                email: normalizedEmail,
                status: "2FA_REQUIRED",
                ipAddress: ip,
                userAgent: ua,
              },
            });
            throw new AuthErrorWithCode("2FA_REQUIRED");
          }
        }

        // Suspicious new-IP detection
        if (user.lastLoginIp && user.lastLoginIp !== ip && ip !== "unknown") {
          await recordSecurityAlert({
            universityId: user.universityId,
            userId: user.id,
            email: normalizedEmail,
            severity: AlertSeverity.LOW,
            alertType: "SUSPICIOUS_IP",
            description: `Sign-in from new IP address ${ip} (previous: ${user.lastLoginIp})`,
            ipAddress: ip,
            userAgent: ua,
          });
        }

        await prisma.$transaction([
          prisma.user.update({
            where: { id: user.id },
            data: {
              failedLoginAttempts: 0,
              lockedUntil: null,
              lastLoginAt: new Date(),
              lastLoginIp: ip,
              twoFactorOtp: null,
              twoFactorOtpExp: null,
            },
          }),
          prisma.loginHistory.create({
            data: {
              universityId: user.universityId,
              userId: user.id,
              email: normalizedEmail,
              status: "SUCCESS",
              ipAddress: ip,
              userAgent: ua,
            },
          }),
        ]);

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          universityId: user.universityId,
          universityCode: user.university?.code ?? null,
          universityName: user.university?.shortName ?? null,
          universityLogoUrl: user.university?.logoUrl ?? null,
          facultyId: user.facultyProfile?.id ?? null,
          staffId: user.staffProfile?.id ?? null,
          studentId: user.studentProfile?.id ?? null,
          parentId: user.parentProfile?.id ?? null,
          departmentId: user.facultyProfile?.departmentId ?? null,
          isHod: user.facultyProfile?.isHod ?? false,
        };
      },
    }),
  ],
});
