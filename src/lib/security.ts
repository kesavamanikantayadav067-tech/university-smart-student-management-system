import { AlertSeverity } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const STRONG_PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,128}$/;

export function validateStrongPassword(password: string): string | null {
  if (!STRONG_PASSWORD_REGEX.test(password)) {
    return "Password must be 8–128 characters and include uppercase, lowercase, number, and special character.";
  }
  return null;
}

/**
 * Neutralizes spreadsheet formula injection in CSV/Excel exports.
 */
export function csvCell(value: unknown): string {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Verifies file magic bytes to reject spoofed MIME uploads.
 */
export function verifyFileMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 4) return false;
  if (mimeType === "image/png") {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mimeType === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === "image/webp") {
    return (
      buffer.length >= 12 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP"
    );
  }
  if (mimeType === "application/pdf") {
    return buffer.toString("ascii", 0, 4) === "%PDF";
  }
  if (mimeType === "text/csv" || mimeType === "text/plain") {
    return !buffer.includes(0x00);
  }
  return false;
}

export async function recordSecurityAlert(input: {
  universityId?: string | null;
  userId?: string | null;
  email?: string | null;
  severity: AlertSeverity;
  alertType: string;
  description: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}) {
  try {
    await prisma.securityAlert.create({
      data: {
        universityId: input.universityId ?? null,
        userId: input.userId ?? null,
        email: input.email ?? null,
        severity: input.severity,
        alertType: input.alertType,
        description: input.description,
        ipAddress: input.ipAddress ?? null,
        userAgent: input.userAgent ?? null,
      },
    });
  } catch {
    // Non-blocking telemetry
  }
}

export function slugifyCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
}
