import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  const body = (await req.json()) as { token?: string };
  const token = body.token?.trim();
  if (!token) {
    return NextResponse.json({ error: "Verification token is required" }, { status: 400 });
  }

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ emailVerificationToken: token }, { activationToken: token }],
    },
  });

  if (!user) {
    return NextResponse.json({ error: "Invalid or expired verification token" }, { status: 404 });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      isActive: true,
      emailVerified: new Date(),
      emailVerificationToken: null,
      emailVerificationExp: null,
      activationToken: null,
    },
  });

  return NextResponse.json({ success: true, email: user.email });
}
