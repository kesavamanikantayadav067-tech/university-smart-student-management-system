import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { Role, UniversityStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { slugifyCode, validateStrongPassword } from "@/lib/security";
import { NotificationService } from "@/lib/notifications";

const registerUniversitySchema = z.object({
  name: z.string().min(3).max(160),
  shortName: z.string().min(2).max(40),
  code: z.string().min(3).max(20),
  email: z.string().email(),
  phone: z.string().min(8).max(20),
  address: z.string().min(5).max(240),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  website: z.string().url().optional().or(z.literal("")),
  registrarName: z.string().min(2).max(100),
  accreditation: z.string().max(120).optional(),
  primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  adminName: z.string().min(2).max(100),
  adminEmail: z.string().email(),
  adminPassword: z.string().min(8),
  consentAccepted: z.boolean().refine((v) => v === true, "DPDP privacy consent is required."),
});

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code")?.trim();
  const q = req.nextUrl.searchParams.get("q")?.trim();

  if (code) {
    const uni = await prisma.university.findFirst({
      where: {
        OR: [
          { code: { equals: code, mode: "insensitive" } },
          { slug: { equals: code.toLowerCase(), mode: "insensitive" } },
        ],
        deletedAt: null,
      },
      select: {
        id: true,
        name: true,
        shortName: true,
        code: true,
        slug: true,
        city: true,
        state: true,
        website: true,
        logoUrl: true,
        headerImageUrl: true,
        primaryColor: true,
        accreditation: true,
        status: true,
      },
    });
    if (!uni) {
      return NextResponse.json({ error: "University code not found" }, { status: 404 });
    }
    return NextResponse.json({ university: uni });
  }

  const universities = await prisma.university.findMany({
    where: {
      status: UniversityStatus.ACTIVE,
      deletedAt: null,
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" } },
              { shortName: { contains: q, mode: "insensitive" } },
              { code: { contains: q, mode: "insensitive" } },
              { city: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    take: 50,
    select: {
      id: true,
      name: true,
      shortName: true,
      code: true,
      slug: true,
      city: true,
      state: true,
      logoUrl: true,
      primaryColor: true,
      accreditation: true,
    },
  });

  return NextResponse.json({ universities });
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`uni-register:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many registration attempts. Please try later." }, { status: 429 });
  }

  const platform = await prisma.platformSetting.findUnique({ where: { key: "DEFAULT" } });
  if (platform && !platform.allowUniversitySignup) {
    return NextResponse.json(
      { error: "New university self-registration is currently closed by Platform Super Admin." },
      { status: 403 }
    );
  }

  const parsed = registerUniversitySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid university registration data" },
      { status: 400 }
    );
  }

  const pwdErr = validateStrongPassword(parsed.data.adminPassword);
  if (pwdErr) {
    return NextResponse.json({ error: pwdErr }, { status: 400 });
  }

  const code = slugifyCode(parsed.data.code);
  const slug = code.toLowerCase();
  if (code.length < 3) {
    return NextResponse.json({ error: "University code must be at least 3 alphanumeric characters." }, { status: 400 });
  }

  const adminEmail = parsed.data.adminEmail.toLowerCase().trim();
  const [existingUni, existingUser] = await Promise.all([
    prisma.university.findFirst({ where: { OR: [{ code }, { slug }] } }),
    prisma.user.findUnique({ where: { email: adminEmail } }),
  ]);

  if (existingUni) {
    return NextResponse.json({ error: `University code ${code} is already registered.` }, { status: 409 });
  }
  if (existingUser) {
    return NextResponse.json({ error: `Admin email ${adminEmail} is already in use.` }, { status: 409 });
  }

  const passwordHash = await bcrypt.hash(parsed.data.adminPassword, 12);

  const created = await prisma.$transaction(async (tx) => {
    const uni = await tx.university.create({
      data: {
        name: parsed.data.name.trim(),
        shortName: parsed.data.shortName.trim(),
        code,
        slug,
        email: parsed.data.email.toLowerCase().trim(),
        phone: parsed.data.phone.trim(),
        address: parsed.data.address.trim(),
        city: parsed.data.city.trim(),
        state: parsed.data.state.trim(),
        website: parsed.data.website?.trim() || "",
        registrarName: parsed.data.registrarName.trim(),
        accreditation: parsed.data.accreditation?.trim() || "UGC Recognized",
        primaryColor: parsed.data.primaryColor || "#1d4ed8",
        status: UniversityStatus.PENDING,
      },
    });

    const adminUser = await tx.user.create({
      data: {
        universityId: uni.id,
        name: parsed.data.adminName.trim(),
        email: adminEmail,
        phone: parsed.data.phone.trim(),
        passwordHash,
        role: Role.COLLEGE_ADMIN,
        isActive: false, // Activated upon Super Admin approval
        consentGivenAt: new Date(),
        privacyPolicyVersion: platform?.privacyPolicyVersion || "2026.1",
      },
    });

    return { uni, adminUser };
  });

  await NotificationService.sendEmail({
    universityId: created.uni.id,
    eventType: "UNIVERSITY_REGISTRATION_SUBMITTED",
    recipientName: created.adminUser.name,
    recipientEmail: created.adminUser.email,
    subject: `University Registration Received — ${created.uni.code}`,
    body: `Your registration for ${created.uni.name} (${created.uni.code}) is under Platform Super Admin review. You will be notified once approved.`,
    payload: { universityCode: created.uni.code, status: "PENDING" },
  });

  return NextResponse.json({
    success: true,
    universityCode: created.uni.code,
    status: created.uni.status,
    message: `Registration submitted for ${created.uni.name} (${created.uni.code}). Pending Super Admin approval.`,
  });
}
