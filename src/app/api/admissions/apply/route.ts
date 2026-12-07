import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { CategoryQuota } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const applySchema = z.object({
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
});

export async function GET(req: NextRequest) {
  const appNo = req.nextUrl.searchParams.get("applicationNo")?.trim();
  if (!appNo) {
    const programs = await prisma.program.findMany({ select: { id: true, name: true, code: true } });
    return NextResponse.json({ programs });
  }
  const app = await prisma.admissionApplication.findUnique({ where: { applicationNo: appNo } });
  if (!app) {
    return NextResponse.json({ error: "Application not found" }, { status: 404 });
  }
  return NextResponse.json({ application: app });
}

export async function POST(req: NextRequest) {
  const parsed = applySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid application payload" },
      { status: 400 }
    );
  }

  const count = await prisma.admissionApplication.count();
  const applicationNo = `APP-2026-${String(count + 101).padStart(3, "0")}`;

  const created = await prisma.admissionApplication.create({
    data: {
      ...parsed.data,
      dateOfBirth: new Date(parsed.data.dateOfBirth),
      applicationNo,
      status: "SUBMITTED",
    },
  });

  return NextResponse.json({ success: true, applicationNo: created.applicationNo, id: created.id });
}
