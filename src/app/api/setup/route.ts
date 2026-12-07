import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { validateStrongPassword } from "@/lib/security";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const setupSchema = z.object({
  platformName: z.string().min(3).max(120),
  shortName: z.string().min(2).max(40),
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8),
  phone: z.string().min(8).optional(),
});

export async function GET() {
  const count = await prisma.user.count({ where: { role: Role.SUPER_ADMIN } });
  return NextResponse.json({ initialized: count > 0 });
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`setup:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const existingSuperAdmins = await prisma.user.count({ where: { role: Role.SUPER_ADMIN } });
  if (existingSuperAdmins > 0) {
    return NextResponse.json(
      { error: "Platform Super Admin is already initialized. Use /login to sign in." },
      { status: 403 }
    );
  }

  const parsed = setupSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid setup payload" },
      { status: 400 }
    );
  }

  const pwdErr = validateStrongPassword(parsed.data.password);
  if (pwdErr) {
    return NextResponse.json({ error: pwdErr }, { status: 400 });
  }

  const email = parsed.data.email.toLowerCase().trim();
  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  await prisma.$transaction(async (tx) => {
    await tx.platformSetting.upsert({
      where: { key: "DEFAULT" },
      update: {
        platformName: parsed.data.platformName.trim(),
        shortName: parsed.data.shortName.trim(),
      },
      create: {
        key: "DEFAULT",
        platformName: parsed.data.platformName.trim(),
        shortName: parsed.data.shortName.trim(),
      },
    });

    const superAdmin = await tx.user.create({
      data: {
        universityId: null,
        name: parsed.data.name.trim(),
        email,
        phone: parsed.data.phone?.trim() || null,
        passwordHash,
        role: Role.SUPER_ADMIN,
        isActive: true,
        emailVerified: new Date(),
        consentGivenAt: new Date(),
        privacyPolicyVersion: "2026.1",
      },
    });

    await tx.auditLog.create({
      data: {
        universityId: null,
        actorId: superAdmin.id,
        actorEmail: superAdmin.email,
        actorRole: Role.SUPER_ADMIN,
        action: "PLATFORM_INITIALIZED",
        entityType: "PlatformSetting",
        entityId: "DEFAULT",
        detailsJson: { platformName: parsed.data.platformName.trim() },
        ipAddress: ip,
      },
    });
  });

  return NextResponse.json({ success: true, message: "Platform Super Admin initialized successfully." });
}
