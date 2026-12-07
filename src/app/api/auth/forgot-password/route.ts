import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { NotificationService } from "@/lib/notifications";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req.headers);
  const rl = checkRateLimit(`forgot:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const body = (await req.json()) as { email?: string };
  const email = body.email?.toLowerCase().trim();
  if (!email) {
    return NextResponse.json({ error: "Email is required" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    return NextResponse.json({ success: true, message: "If the email exists, a reset token has been sent." });
  }

  const resetToken = crypto.randomBytes(16).toString("hex");
  const resetTokenExp = new Date(Date.now() + 30 * 60 * 1000);

  await prisma.user.update({
    where: { id: user.id },
    data: { resetToken, resetTokenExp },
  });

  const resetUrl = `${req.nextUrl.origin}/reset-password?token=${resetToken}`;
  await NotificationService.sendEmail({
    eventType: "PASSWORD_RESET",
    recipientName: user.name,
    recipientEmail: user.email,
    subject: "Password Reset Request — Vanguard University ERP",
    body: `Reset your password using this link (expires in 30 minutes): ${resetUrl}`,
    payload: { resetToken, resetUrl },
  });

  return NextResponse.json({
    success: true,
    message: "Password reset instructions dispatched.",
    sandboxResetUrl: `/reset-password?token=${resetToken}`,
  });
}
