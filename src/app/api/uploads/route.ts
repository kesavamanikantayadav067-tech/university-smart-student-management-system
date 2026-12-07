import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { verifyFileMagicBytes } from "@/lib/security";
import { assertTenantOwnership, STUDENT_DIRECTORY_ROLES } from "@/lib/rbac";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/csv",
  "text/plain",
]);

const PUBLIC_BRANDING_CATEGORIES = new Set([
  "UNIVERSITY_LOGO",
  "UNIVERSITY_HEADER",
  "UNIVERSITY_FAVICON",
  "PLATFORM_LOGO",
]);

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await req.formData();
  const file = formData.get("file");
  const category = String(formData.get("category") || "DOCUMENT").toUpperCase();
  const requestedStudentId = formData.get("studentId") ? String(formData.get("studentId")) : null;

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
  }
  if (!ALLOWED_MIME.has(file.type)) {
    return NextResponse.json(
      { error: `Unsupported file type (${file.type}). Allowed: PDF, PNG, JPEG, WEBP, CSV.` },
      { status: 400 }
    );
  }
  if (file.size > MAX_BYTES || file.size === 0) {
    return NextResponse.json({ error: "File must be between 1 byte and 5 MB." }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!verifyFileMagicBytes(buffer, file.type)) {
    return NextResponse.json(
      { error: "File signature does not match declared MIME type." },
      { status: 400 }
    );
  }

  // Determine strict tenant & authorization scope
  let universityId: string | null = session.user.universityId;
  let targetStudentId: string | null = requestedStudentId || session.user.studentId;
  const isPublic = PUBLIC_BRANDING_CATEGORIES.has(category);

  if (category === "PLATFORM_LOGO") {
    if (session.user.role !== Role.SUPER_ADMIN) {
      return NextResponse.json({ error: "Forbidden: Platform Super Admin only." }, { status: 403 });
    }
    universityId = null;
    targetStudentId = null;
  } else if (category.startsWith("UNIVERSITY_")) {
    if (!universityId || !["COLLEGE_ADMIN", "PRINCIPAL"].includes(session.user.role)) {
      return NextResponse.json({ error: "Forbidden: University Admin required." }, { status: 403 });
    }
    targetStudentId = null;
  } else {
    if (!universityId) {
      return NextResponse.json({ error: "Tenant university context required." }, { status: 403 });
    }
    if (session.user.role === Role.STUDENT) {
      targetStudentId = session.user.studentId;
    } else if (targetStudentId) {
      const stu = await prisma.student.findUnique({
        where: { id: targetStudentId },
        select: { universityId: true },
      });
      if (!stu) {
        return NextResponse.json({ error: "Student not found" }, { status: 404 });
      }
      await assertTenantOwnership(stu.universityId, universityId, session.user, "UploadedFile.Student");
    } else if (!STUDENT_DIRECTORY_ROLES.includes(session.user.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const ext = path.extname(file.name).replace(/[^a-zA-Z0-9.]/g, "") || ".bin";
  const storedName = `${crypto.randomUUID()}${ext}`;
  try {
    const uploadDir = process.env.VERCEL
      ? path.join("/tmp", "unismart-uploads")
      : path.join(/*turbopackIgnore: true*/ process.cwd(), ".uploads");
    await fs.mkdir(uploadDir, { recursive: true });
    await fs.writeFile(path.join(/*turbopackIgnore: true*/ uploadDir, storedName), buffer);
  } catch {
    // Database storage (contentBytes) serves as authoritative store in read-only/serverless environments
  }

  const record = await prisma.uploadedFile.create({
    data: {
      universityId,
      originalName: file.name.slice(0, 180),
      storedName,
      mimeType: file.type,
      sizeBytes: file.size,
      contentBytes: buffer,
      category,
      uploadedById: session.user.id,
      studentId: targetStudentId || null,
      isPublic,
    },
  });

  const fileUrl = `/api/files/${record.id}`;

  // Persist photo/branding references directly when applicable
  if (category === "ID_PHOTO" && targetStudentId) {
    await prisma.student.update({
      where: { id: targetStudentId },
      data: { photoUrl: fileUrl },
    });
  } else if (category === "UNIVERSITY_LOGO" && universityId) {
    await prisma.university.update({
      where: { id: universityId },
      data: { logoUrl: fileUrl },
    });
  } else if (category === "UNIVERSITY_HEADER" && universityId) {
    await prisma.university.update({
      where: { id: universityId },
      data: { headerImageUrl: fileUrl },
    });
  } else if (category === "PLATFORM_LOGO") {
    await prisma.platformSetting.upsert({
      where: { key: "DEFAULT" },
      update: { logoUrl: fileUrl },
      create: { key: "DEFAULT", logoUrl: fileUrl },
    });
  }

  return NextResponse.json({
    id: record.id,
    originalName: record.originalName,
    url: fileUrl,
    sizeBytes: record.sizeBytes,
  });
}
