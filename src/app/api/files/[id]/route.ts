import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { Role } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { assertTenantOwnership, resolveAuthorizedTenant } from "@/lib/rbac";

function resolveUploadBaseDir() {
  return process.env.VERCEL
    ? path.join("/tmp", "unismart-uploads")
    : path.join(/*turbopackIgnore: true*/ process.cwd(), ".uploads");
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const record = await prisma.uploadedFile.findUnique({ where: { id } });
  if (!record) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  if (!record.isPublic) {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const tenant = await resolveAuthorizedTenant(session.user);
    if (!tenant) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await assertTenantOwnership(record.universityId, tenant.universityId, session.user, "UploadedFile");

    if (
      session.user.role === Role.STUDENT &&
      record.uploadedById !== session.user.id &&
      record.studentId !== session.user.studentId &&
      record.category !== "MATERIAL"
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (session.user.role === Role.PARENT && record.studentId) {
      const linked = await prisma.student.findFirst({
        where: { id: record.studentId, parentId: session.user.parentId ?? "__none__" },
      });
      if (!linked) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }
  }

  try {
    const data = record.contentBytes
      ? Buffer.from(record.contentBytes)
      : await fs.readFile(path.join(/*turbopackIgnore: true*/ resolveUploadBaseDir(), record.storedName));
    return new NextResponse(data, {
      headers: {
        "Content-Type": record.mimeType,
        "Content-Disposition": `inline; filename="${record.originalName}"`,
        "Cache-Control": record.isPublic ? "public, max-age=3600" : "private, no-store",
      },
    });
  } catch {
    return NextResponse.json({ error: "File missing from storage" }, { status: 404 });
  }
}

export async function DELETE(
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

  if (record.category === "PLATFORM_LOGO") {
    if (session.user.role !== Role.SUPER_ADMIN) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  } else {
    const tenant = await resolveAuthorizedTenant(session.user);
    if (!tenant) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await assertTenantOwnership(record.universityId, tenant.universityId, session.user, "UploadedFile.Delete");

    const isOwner = record.uploadedById === session.user.id || record.studentId === session.user.studentId;
    const isAdmin = ["COLLEGE_ADMIN", "PRINCIPAL", "ADMISSION_OFFICER"].includes(session.user.role);
    if (!isOwner && !isAdmin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const filePath = path.join(/*turbopackIgnore: true*/ resolveUploadBaseDir(), record.storedName);
  await fs.unlink(filePath).catch(() => {});

  await prisma.uploadedFile.delete({ where: { id } });

  if (record.category === "ID_PHOTO" && record.studentId) {
    await prisma.student.updateMany({
      where: { id: record.studentId },
      data: { photoUrl: null },
    });
  } else if (record.category === "UNIVERSITY_LOGO" && record.universityId) {
    await prisma.university.update({
      where: { id: record.universityId },
      data: { logoUrl: null },
    });
  } else if (record.category === "PLATFORM_LOGO") {
    await prisma.platformSetting.updateMany({
      where: { key: "DEFAULT" },
      data: { logoUrl: null },
    });
  }

  return NextResponse.json({ success: true });
}
