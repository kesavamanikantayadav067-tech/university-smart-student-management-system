import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { NotificationService } from "@/lib/notifications";

export async function POST(req: NextRequest) {
  const { email, password } = (await req.json()) as { email?: string; password?: string };
  if (!email || !password) {
    return NextResponse.json({ error: "Email and password required" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
  }

  const otp = String(crypto.randomInt(100000, 999999));
  await prisma.user.update({
    where: { id: user.id },
    data: {
      twoFactorOtp: otp,
      twoFactorOtpExp: new Date(Date.now() + 10 * 60 * 1000),
    },
  });

  await NotificationService.sendEmail({
    eventType: "2FA_OTP",
    recipientName: user.name,
    recipientEmail: user.email,
    subject: "Your 6-Digit 2FA Login OTP — Vanguard ERP",
    body: `Your one-time verification code is ${otp}. Valid for 10 minutes.`,
    payload: { otp },
  });

  return NextResponse.json({
    sent: true,
    sandboxOtpPreview: otp,
  });
}
