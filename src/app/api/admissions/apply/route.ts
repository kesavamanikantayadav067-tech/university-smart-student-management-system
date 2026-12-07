import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { CategoryQuota, UniversityStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

const applySchema = z.object({
  universityCode: z.string().min(2),
  applicantName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  dateOfBirth: z.string().min(4),
  gender: z.string().min(1),
  categoryQuota: z.nativeEnum(CategoryQuota).default(CategoryQuota.GENERAL),
  programId: z.string().min(1),
  previousSchool: z.string().min(2),
  previousScorePct: z.number().min(0).max(100),
  guardianName: z.string().min(2),
  guardianPhone: z.string().min(8),
  guardianEmail: z.string().email(),
  documentRef: z.string().optional(),
  consentAccepted: z.boolean().default(true),
});

export async function GET(req: NextRequest) {
  const appNo = req.nextUrl.searchParams.get("applicationNo")?.trim();
  const uniCode = req.nextUrl.searchParams.get("uni")?.trim();

  if (appNo) {
    const app = await prisma.admissionApplication.findUnique({
      where: { applicationNo: appNo },
      include: { university: { select: { name: true, code: true } } },
    });
    if (!app) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 });
    }
    return NextResponse.json({
      application: {
        applicationNo: app.applicationNo,
        applicantName: app.applicantName,
        status: app.status,
        remarks: app.remarks,
        universityName: app.university.name,
        universityCode: app.university.code,
      },
    });
  }

  const universities = await prisma.university.findMany({
    where: { status: UniversityStatus.ACTIVE, deletedAt: null },
    orderBy: { name: "asc" },
    select: { id: true, name: true, shortName: true, code: true },
  });

  const selectedUni = uniCode
    ? universities.find((u) => u.code.toUpperCase() === uniCode.toUpperCase())
    : universities[0];

  const programs = selectedUni
    ? await prisma.program.findMany({
        where: { universityId: selectedUni.id },
        select: { id: true, name: true, code: true },
      })
    : [];

  return NextResponse.json({ universities, programs, selectedUniversityCode: selectedUni?.code ?? null });
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`apply:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const parsed = applySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid application payload" },
      { status: 400 }
    );
  }

  const uni = await prisma.university.findFirst({
    where: {
      code: { equals: parsed.data.universityCode.trim(), mode: "insensitive" },
      status: UniversityStatus.ACTIVE,
      deletedAt: null,
    },
  });
  if (!uni) {
    return NextResponse.json({ error: "University code not found or inactive." }, { status: 404 });
  }

  const program = await prisma.program.findUnique({ where: { id: parsed.data.programId } });
  if (!program || program.universityId !== uni.id) {
    return NextResponse.json({ error: "Selected program does not belong to this university." }, { status: 400 });
  }

  const email = parsed.data.email.toLowerCase().trim();
  const duplicate = await prisma.admissionApplication.findFirst({
    where: { universityId: uni.id, email, programId: program.id },
  });
  if (duplicate) {
    return NextResponse.json(
      { error: `Duplicate application detected. Reference: ${duplicate.applicationNo}` },
      { status: 409 }
    );
  }

  const count = await prisma.admissionApplication.count({ where: { universityId: uni.id } });
  const applicationNo = `APP-${uni.code}-${new Date().getFullYear()}-${String(count + 101).padStart(3, "0")}`;

  const created = await prisma.admissionApplication.create({
    data: {
      universityId: uni.id,
      applicationNo,
      applicantName: parsed.data.applicantName.trim(),
      email,
      phone: parsed.data.phone.trim(),
      dateOfBirth: new Date(parsed.data.dateOfBirth),
      gender: parsed.data.gender,
      categoryQuota: parsed.data.categoryQuota,
      programId: program.id,
      previousSchool: parsed.data.previousSchool.trim(),
      previousScorePct: parsed.data.previousScorePct,
      guardianName: parsed.data.guardianName.trim(),
      guardianPhone: parsed.data.guardianPhone.trim(),
      guardianEmail: parsed.data.guardianEmail.trim(),
      documentRef: parsed.data.documentRef,
      consentGivenAt: new Date(),
      status: "SUBMITTED",
    },
  });

  return NextResponse.json({ success: true, applicationNo: created.applicationNo, id: created.id });
}
