import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { z } from "zod";
import { Role, UniversityStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { NotificationService } from "@/lib/notifications";
import { validateStrongPassword } from "@/lib/security";

const registerSchema = z.object({
  universityCode: z.string().min(2),
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  password: z.string().min(8),
  accountType: z.enum(["STUDENT", "PARENT"]).default("PARENT"),
  linkedEnrollmentNo: z.string().optional(),
  parentAccessCode: z.string().optional(),
  consentAccepted: z.boolean().refine((v) => v === true, "Privacy consent is required under DPDP Act, 2023."),
});

export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`register:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const parsed = registerSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid registration data" },
      { status: 400 }
    );
  }

  const pwdErr = validateStrongPassword(parsed.data.password);
  if (pwdErr) {
    return NextResponse.json({ error: pwdErr }, { status: 400 });
  }

  const uni = await prisma.university.findFirst({
    where: {
      OR: [
        { code: { equals: parsed.data.universityCode.trim(), mode: "insensitive" } },
        { slug: { equals: parsed.data.universityCode.trim().toLowerCase(), mode: "insensitive" } },
      ],
      status: UniversityStatus.ACTIVE,
      deletedAt: null,
    },
  });

  if (!uni) {
    return NextResponse.json(
      { error: "Selected university code does not exist or is not active." },
      { status: 404 }
    );
  }

  const email = parsed.data.email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const activationToken = crypto.randomBytes(24).toString("hex");
  const emailVerificationToken = crypto.randomBytes(24).toString("hex");
  const role = parsed.data.accountType === "PARENT" ? Role.PARENT : Role.STUDENT;

  const user = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: {
        universityId: uni.id,
        name: parsed.data.name.trim(),
        email,
        phone: parsed.data.phone.trim(),
        passwordHash,
        role,
        isActive: false,
        activationToken,
        emailVerificationToken,
        emailVerificationExp: new Date(Date.now() + 24 * 60 * 60 * 1000),
        consentGivenAt: new Date(),
        privacyPolicyVersion: "2026.1",
      },
    });

    if (role === Role.PARENT) {
      const parentProfile = await tx.parentProfile.create({
        data: {
          universityId: uni.id,
          userId: createdUser.id,
          phone: parsed.data.phone.trim(),
        },
      });
      if (parsed.data.linkedEnrollmentNo?.trim()) {
        // Strictly verify child is in the SAME university AND parentAccessCode matches (or guardianEmail matches)
        await tx.student.updateMany({
          where: {
            universityId: uni.id,
            enrollmentNo: parsed.data.linkedEnrollmentNo.trim(),
            OR: [
              { guardianEmail: email },
              ...(parsed.data.parentAccessCode?.trim()
                ? [{ parentAccessCode: parsed.data.parentAccessCode.trim() }]
                : []),
            ],
          },
          data: { parentId: parentProfile.id },
        });
      }
    }

    return createdUser;
  });

  const activationLink = `${req.nextUrl.origin}/activate?token=${activationToken}`;
  await NotificationService.sendEmail({
    universityId: uni.id,
    eventType: "ACCOUNT_ACTIVATION",
    recipientName: user.name,
    recipientEmail: user.email,
    subject: `Activate Your ${uni.shortName} Account`,
    body: `Click or submit your activation link to verify email and activate your account: ${activationLink}`,
    payload: { universityCode: uni.code, role },
  });

  return NextResponse.json({
    success: true,
    universityCode: uni.code,
    message: "Account created! Check your email for the activation link to verify and sign in.",
  });
}
