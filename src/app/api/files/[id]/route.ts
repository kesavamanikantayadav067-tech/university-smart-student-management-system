import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const record = await prisma.uploadedFile.findUnique({ where: { id } });
  if (!record) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  // Students can only download their own files or course materials/assignments
  if (
    session.user.role === "STUDENT" &&
    record.uploadedById !== session.user.id &&
    record.studentId !== session.user.studentId &&
    record.category !== "MATERIAL"
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const baseDir = process.env.VERCEL
    ? path.join("/tmp", "vanguard-uploads")
    : path.join(/*turbopackIgnore: true*/ process.cwd(), ".uploads");
  const filePath = path.join(/*turbopackIgnore: true*/ baseDir, record.storedName);
  try {
    const data = await fs.readFile(filePath);
    return new NextResponse(data, {
      headers: {
        "Content-Type": record.mimeType,
        "Content-Disposition": `inline; filename="${record.originalName}"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "File missing from storage" }, { status: 404 });
  }
}
