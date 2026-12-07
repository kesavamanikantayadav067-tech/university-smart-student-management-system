import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { z } from "zod";
import { CategoryQuota, Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { signStudentQr } from "@/lib/crypto";
import { logAudit } from "@/lib/audit";
import { ADMISSION_STAFF_ROLES, resolveAuthorizedTenant } from "@/lib/rbac";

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
  address: z.string().default("Registered Student Address"),
  programCode: z.string().default("BTECH-CSE"),
  sectionId: z.string().optional(),
});

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user || !ADMISSION_STAFF_ROLES.includes(session.user.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const tenant = await resolveAuthorizedTenant(session.user);
  if (!tenant) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = (await req.json()) as { rows?: unknown[] };
  if (!Array.isArray(body.rows) || body.rows.length === 0) {
    return NextResponse.json({ error: "No rows provided" }, { status: 400 });
  }

  const [university, defaultProgram] = await Promise.all([
    prisma.university.findUnique({ where: { id: tenant.universityId } }),
    prisma.program.findFirst({
      where: { universityId: tenant.universityId },
      include: {
        department: true,
        batches: {
          include: {
            semesters: { where: { isCurrent: true }, include: { sections: true } },
          },
        },
      },
    }),
  ]);

  if (!defaultProgram || !defaultProgram.batches[0]?.semesters[0]?.sections[0]) {
    return NextResponse.json(
      { error: "No active academic batch/section configured for this university" },
      { status: 400 }
    );
  }

  const uniCode = (university?.code || "UNI").replace(/[^A-Z0-9]/gi, "").toUpperCase();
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
        where: { universityId_code: { universityId: tenant.universityId, code: d.programCode } },
        include: {
          department: true,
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

    const seq = String(1000 + i + (await prisma.student.count({ where: { universityId: tenant.universityId } })));
    const branch = program.department.code;
    const enrollmentNo = `${uniCode}-${new Date().getFullYear()}-${branch}-${seq}`;
    const apaarAbcId = `4920${crypto.randomInt(10000000, 99999999)}`;
    const rollNumber = `${branch}-${semester.semesterNumber}${seq}`;
    const passwordHash = await bcrypt.hash(`${crypto.randomBytes(8).toString("hex")}A1!`, 10);

    const user = await prisma.user.create({
      data: {
        universityId: tenant.universityId,
        name: d.name.trim(),
        email: d.email.toLowerCase().trim(),
        passwordHash,
        role: Role.STUDENT,
        phone: d.phone,
        isActive: true,
        emailVerified: new Date(),
        consentGivenAt: new Date(),
        privacyPolicyVersion: "2026.1",
      },
    });

    await prisma.student.create({
      data: {
        universityId: tenant.universityId,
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
        docsVerified: { marksheet10th: true, marksheet12th: true, idProof: true, transferCert: false, photo: false },
        qrSignature: signStudentQr(enrollmentNo, apaarAbcId),
      },
    });

    createdCount++;
  }

  await logAudit({
    universityId: tenant.universityId,
    actorId: session.user.id,
    actorEmail: session.user.email,
    actorRole: session.user.role,
    action: "BULK_CSV_IMPORT",
    entityType: "Student",
    entityId: "CSV_IMPORT",
    details: { createdCount, errorCount: errors.length },
  });

  return NextResponse.json({ createdCount, errors });
}
