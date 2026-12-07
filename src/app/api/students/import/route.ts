import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { CategoryQuota, Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { signStudentQr } from "@/lib/crypto";
import { logAudit } from "@/lib/audit";

const rowSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  gender: z.string().min(1),
  bloodGroup: z.string().default("O+"),
  categoryQuota: z.nativeEnum(CategoryQuota).default(CategoryQuota.GENERAL),
  guardianName: z.string().min(2),
  guardianPhone: z.string().min(8),
  guardianEmail: z.string().email(),
  address: z.string().default("Campus Residency, Bengaluru"),
  programCode: z.string().default("BTECH-CSE"),
  sectionId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user || session.user.role !== Role.SUPER_ADMIN) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await req.json()) as { rows?: unknown[] };
  if (!Array.isArray(body.rows) || body.rows.length === 0) {
    return NextResponse.json({ error: "No rows provided" }, { status: 400 });
  }

  const defaultProgram = await prisma.program.findFirst({
    include: {
      batches: {
        include: {
          semesters: {
            where: { isCurrent: true },
            include: { sections: true },
          },
        },
      },
    },
  });

  if (!defaultProgram || !defaultProgram.batches[0]?.semesters[0]?.sections[0]) {
    return NextResponse.json({ error: "No active academic batch/section configured" }, { status: 400 });
  }

  const passwordHash = await bcrypt.hash("Password123!", 10);
  const errors: { row: number; message: string }[] = [];
  let createdCount = 0;

  for (let i = 0; i < body.rows.length; i++) {
    const parsed = rowSchema.safeParse(body.rows[i]);
    if (!parsed.success) {
      errors.push({
        row: i + 1,
        message: parsed.error.issues.map((iss) => `${iss.path.join(".")}: ${iss.message}`).join("; "),
      });
      continue;
    }

    const d = parsed.data;
    const existing = await prisma.user.findUnique({ where: { email: d.email.toLowerCase() } });
    if (existing) {
      errors.push({ row: i + 1, message: `Email ${d.email} already exists` });
      continue;
    }

    const program =
      (await prisma.program.findUnique({
        where: { code: d.programCode },
        include: {
          batches: {
            include: {
              semesters: { where: { isCurrent: true }, include: { sections: true } },
            },
          },
        },
      })) ?? defaultProgram;

    const batch = program.batches[0];
    const semester = batch?.semesters[0];
    const section = semester?.sections[0];
    if (!batch || !semester || !section) {
      errors.push({ row: i + 1, message: `Program ${d.programCode} has no active section` });
      continue;
    }

    const seq = Math.floor(1000 + Math.random() * 8999);
    const branch = program.code.includes("MBA") ? "MBA" : "CSE";
    const enrollmentNo = `UNI-2026-${branch}-${seq}`;
    const apaarAbcId = `4920${Date.now().toString().slice(-8)}`;
    const rollNumber = `${branch}-${semester.semesterNumber}${seq}`;

    const user = await prisma.user.create({
      data: {
        name: d.name,
        email: d.email.toLowerCase(),
        passwordHash,
        role: Role.STUDENT,
        phone: d.phone,
      },
    });

    await prisma.student.create({
      data: {
        userId: user.id,
        enrollmentNo,
        apaarAbcId,
        rollNumber,
        programId: program.id,
        batchId: batch.id,
        sectionId: section.id,
        currentSemester: semester.semesterNumber,
        dateOfBirth: new Date("2006-05-15"),
        gender: d.gender,
        bloodGroup: d.bloodGroup,
        categoryQuota: d.categoryQuota,
        address: d.address,
        phone: d.phone,
        guardianName: d.guardianName,
        guardianPhone: d.guardianPhone,
        guardianEmail: d.guardianEmail,
        docsVerified: { marksheet10th: true, marksheet12th: true, idProof: true, transferCert: true, photo: true },
        qrSignature: signStudentQr(enrollmentNo, apaarAbcId),
      },
    });

    createdCount += 1;
  }

  await logAudit({
    actorId: session.user.id,
    actorEmail: session.user.email,
    actorRole: session.user.role,
    action: "BULK_CSV_IMPORT",
    entityType: "Student",
    entityId: "bulk-import",
    details: { createdCount, errorCount: errors.length },
  });

  return NextResponse.json({ createdCount, errors });
}
