import "dotenv/config";
import bcrypt from "bcryptjs";
import { Role } from "@prisma/client";
import { prisma } from "../src/lib/prisma";

/**
 * Production Bootstrap Seed (No demo universities, students, teachers, or fake records).
 * Ensures PlatformSetting exists and optionally creates the root Platform Super Admin if
 * SUPER_ADMIN_EMAIL & SUPER_ADMIN_PASSWORD are provided in the environment.
 */
async function main() {
  console.log("Bootstrapping UNIVERSITY SMART STUDENT MANAGEMENT SYSTEM...");

  await prisma.platformSetting.upsert({
    where: { key: "DEFAULT" },
    update: {},
    create: {
      key: "DEFAULT",
      platformName: process.env.PLATFORM_NAME || "UNIVERSITY SMART STUDENT MANAGEMENT SYSTEM",
      shortName: "UniSmart SMS",
      tagline: "Enterprise Multi-University Academic & Institutional Operating System",
    },
  });

  const adminEmail = process.env.SUPER_ADMIN_EMAIL?.toLowerCase().trim();
  const adminPassword = process.env.SUPER_ADMIN_PASSWORD;
  const adminName = process.env.SUPER_ADMIN_NAME?.trim() || "Platform Super Administrator";

  if (adminEmail && adminPassword) {
    const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (!existing) {
      const passwordHash = await bcrypt.hash(adminPassword, 12);
      await prisma.user.create({
        data: {
          universityId: null,
          name: adminName,
          email: adminEmail,
          passwordHash,
          role: Role.SUPER_ADMIN,
          isActive: true,
          emailVerified: new Date(),
          consentGivenAt: new Date(),
          privacyPolicyVersion: "2026.1",
        },
      });
      console.log(`Root Platform Super Admin initialized: ${adminEmail}`);
    }
  } else {
    console.log("No SUPER_ADMIN_EMAIL/PASSWORD in env — visit /setup on first launch to create root Super Admin.");
  }
}

main()
  .catch((err) => {
    console.error("Bootstrap seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
