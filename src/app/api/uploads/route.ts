import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_MIME = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "text/csv",
  "text/plain",
]);

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const formData = await req.formData();
  const file = formData.get("file");
  const category = String(formData.get("category") || "DOCUMENT");
  const studentId = formData.get("studentId") ? String(formData.get("studentId")) : session.user.studentId;

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
  }
  if (!ALLOWED_MIME.has(file.type)) {
    return NextResponse.json(
      { error: `Unsupported file type (${file.type}). Allowed: PDF, PNG, JPEG, CSV.` },
      { status: 400 }
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "File exceeds 5 MB limit." }, { status: 400 });
  }

  const ext = path.extname(file.name).replace(/[^a-zA-Z0-9.]/g, "") || ".bin";
  const storedName = `${crypto.randomUUID()}${ext}`;
  const uploadDir = process.env.VERCEL
    ? path.join("/tmp", "vanguard-uploads")
    : path.join(/*turbopackIgnore: true*/ process.cwd(), ".uploads");
  await fs.mkdir(uploadDir, { recursive: true });

  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(path.join(/*turbopackIgnore: true*/ uploadDir, storedName), buffer);

  const record = await prisma.uploadedFile.create({
    data: {
      originalName: file.name.slice(0, 180),
      storedName,
      mimeType: file.type,
      sizeBytes: file.size,
      category,
      uploadedById: session.user.id,
      studentId: studentId || null,
    },
  });

  return NextResponse.json({
    id: record.id,
    originalName: record.originalName,
    url: `/api/files/${record.id}`,
    sizeBytes: record.sizeBytes,
  });
}
