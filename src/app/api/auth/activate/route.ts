import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  const body = (await req.json()) as { token?: string };
  if (!body.token) {
    return NextResponse.json({ error: "Activation token required" }, { status: 400 });
  }

  const user = await prisma.user.findFirst({ where: { activationToken: body.token } });
  if (!user) {
    return NextResponse.json({ error: "Invalid or expired activation token" }, { status: 404 });
  }

  await prisma.user.update({
    where: { id: user.id },
    data: {
      isActive: true,
      emailVerified: new Date(),
      activationToken: null,
    },
  });

  return NextResponse.json({ success: true, email: user.email });
}
