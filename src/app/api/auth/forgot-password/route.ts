import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { NotificationService } from "@/lib/notifications";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`forgot:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const body = (await req.json()) as { email?: string; universityCode?: string };
  const email = body.email?.toLowerCase().trim();
  if (!email) {
    return NextResponse.json({ error: "Email is required" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { email },
    include: { university: { select: { code: true, shortName: true } } },
  });

  // Always return generic success message to prevent account enumeration
  if (!user || !user.isActive) {
    return NextResponse.json({
      success: true,
      message: "If an active account matches this email, password reset instructions have been sent.",
    });
  }

  if (body.universityCode && user.university?.code.toUpperCase() !== body.universityCode.trim().toUpperCase()) {
    return NextResponse.json({
      success: true,
      message: "If an active account matches this email, password reset instructions have been sent.",
    });
  }

  const resetToken = crypto.randomBytes(24).toString("hex");
  const resetTokenExp = new Date(Date.now() + 30 * 60 * 1000);

  await prisma.user.update({
    where: { id: user.id },
    data: { resetToken, resetTokenExp },
  });

  const resetUrl = `${req.nextUrl.origin}/reset-password?token=${resetToken}`;
  await NotificationService.sendEmail({
    universityId: user.universityId,
    eventType: "PASSWORD_RESET",
    recipientName: user.name,
    recipientEmail: user.email,
    subject: `Password Reset Request — ${user.university?.shortName || "UniSmart SMS"}`,
    body: `Use this link within 30 minutes to reset your password: ${resetUrl}`,
    payload: { resetUrl },
  });

  return NextResponse.json({
    success: true,
    message: "If an active account matches this email, password reset instructions have been sent.",
  });
}
