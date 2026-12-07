import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { z } from "zod";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { NotificationService } from "@/lib/notifications";

const registerSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  password: z.string().min(6),
  accountType: z.enum(["STUDENT", "PARENT"]).default("PARENT"),
  linkedEnrollmentNo: z.string().optional(),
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

  const email = parsed.data.email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json({ error: "An account with this email already exists." }, { status: 409 });
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const activationToken = crypto.randomBytes(20).toString("hex");
  const role = parsed.data.accountType === "PARENT" ? Role.PARENT : Role.STUDENT;

  const user = await prisma.user.create({
    data: {
      name: parsed.data.name.trim(),
      email,
      phone: parsed.data.phone.trim(),
      passwordHash,
      role,
      isActive: false,
      activationToken,
    },
  });

  if (role === Role.PARENT) {
    const parentProfile = await prisma.parentProfile.create({
      data: {
        userId: user.id,
        phone: parsed.data.phone.trim(),
      },
    });
    if (parsed.data.linkedEnrollmentNo?.trim()) {
      await prisma.student.updateMany({
        where: { enrollmentNo: parsed.data.linkedEnrollmentNo.trim() },
        data: { parentId: parentProfile.id },
      });
    }
  }

  const activationLink = `${req.nextUrl.origin}/register?activate=${activationToken}`;
  await NotificationService.sendEmail({
    eventType: "ACCOUNT_ACTIVATION",
    recipientName: user.name,
    recipientEmail: user.email,
    subject: "Activate Your Vanguard University ERP Account",
    body: `Click or submit your activation token to verify your account: ${activationLink}`,
    payload: { activationToken, activationLink, role },
  });

  return NextResponse.json({
    success: true,
    message: "Account created! Verify activation token to sign in.",
    sandboxActivationToken: activationToken,
  });
}
