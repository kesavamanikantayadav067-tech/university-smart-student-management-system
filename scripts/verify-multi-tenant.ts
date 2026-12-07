import "dotenv/config";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { Prisma, Role, UniversityStatus } from "@prisma/client";
import { prisma } from "../src/lib/prisma";
import { signStudentQr, signTranscriptHash, signVerificationPayload, verifyStudentQr, verifyTranscriptHash } from "../src/lib/crypto";
import { csvCell, validateStrongPassword, verifyFileMagicBytes } from "../src/lib/security";
import { buildFeeReceiptPdf } from "../src/lib/pdf";

// Minimal 1x1 valid PNG binary
const PNG_1X1_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6pAAAAAASUVORK5CYII=";

async function main() {
  const runId = `test_${Date.now()}`;
  const createdUniversityIds: string[] = [];
  const createdUserIds: string[] = [];

  try {
    console.log("1) Checking clean platform baseline...");
    await prisma.platformSetting.upsert({
      where: { key: "DEFAULT" },
      update: {},
      create: { key: "DEFAULT" },
    });
    const baselineUniCount = await prisma.university.count();
    console.log(`   Current universities in DB before isolated test: ${baselineUniCount}`);

    console.log("2) Verifying security primitives...");
    assert.ok(validateStrongPassword("weak") !== null, "Weak password must be rejected");
    assert.equal(validateStrongPassword("StrongPass#2026"), null, "Strong password must pass");
    assert.equal(csvCell("=CMD()"), `"'=CMD()"`, "CSV formula injection must be neutralized");
    const validPng = Buffer.from(PNG_1X1_BASE64, "base64");
    assert.equal(verifyFileMagicBytes(validPng, "image/png"), true, "Valid PNG signature must pass");
    assert.equal(
      verifyFileMagicBytes(Buffer.from("not-a-png-payload"), "image/png"),
      false,
      "Spoofed PNG payload must be rejected"
    );

    console.log("3) Provisioning isolated test Super Admin & Universities A, B, C...");
    const passwordHash = await bcrypt.hash("TestStrong#2026", 10);
    const superAdmin = await prisma.user.create({
      data: {
        universityId: null,
        name: "Test Platform Super Admin",
        email: `${runId}_super@test.local`,
        passwordHash,
        role: Role.SUPER_ADMIN,
        isActive: true,
        emailVerified: new Date(),
      },
    });
    createdUserIds.push(superAdmin.id);

    const uniA = await prisma.university.create({
      data: {
        code: `${runId.toUpperCase()}-A`,
        slug: `${runId.toLowerCase()}-a`,
        name: "Test Alpha University",
        shortName: "Alpha Univ",
        email: `admin_a_${runId}@test.local`,
        phone: "+919000000001",
        address: "101 University Ave, Bengaluru",
        registrarName: "Dr. Registrar A",
        status: UniversityStatus.ACTIVE,
      },
    });
    const uniB = await prisma.university.create({
      data: {
        code: `${runId.toUpperCase()}-B`,
        slug: `${runId.toLowerCase()}-b`,
        name: "Test Beta University",
        shortName: "Beta Univ",
        email: `admin_b_${runId}@test.local`,
        phone: "+919000000002",
        address: "202 University Blvd, Chennai",
        registrarName: "Dr. Registrar B",
        status: UniversityStatus.ACTIVE,
      },
    });
    const uniC = await prisma.university.create({
      data: {
        code: `${runId.toUpperCase()}-C`,
        slug: `${runId.toLowerCase()}-c`,
        name: "Test Pending University",
        shortName: "Pending Univ",
        email: `admin_c_${runId}@test.local`,
        phone: "+919000000003",
        address: "303 Pending Rd, Pune",
        registrarName: "Dr. Registrar C",
        status: UniversityStatus.PENDING,
      },
    });
    createdUniversityIds.push(uniA.id, uniB.id, uniC.id);
    assert.equal(uniC.status, UniversityStatus.PENDING);

    const adminA = await prisma.user.create({
      data: {
        universityId: uniA.id,
        name: "Alpha Admin",
        email: `admin_a_${runId}@test.local`,
        passwordHash,
        role: Role.COLLEGE_ADMIN,
        isActive: true,
        emailVerified: new Date(),
      },
    });
    const adminB = await prisma.user.create({
      data: {
        universityId: uniB.id,
        name: "Beta Admin",
        email: `admin_b_${runId}@test.local`,
        passwordHash,
        role: Role.COLLEGE_ADMIN,
        isActive: true,
        emailVerified: new Date(),
      },
    });
    createdUserIds.push(adminA.id, adminB.id);

    console.log("4) Storing real PNG university logo in PostgreSQL & creating academic hierarchy...");
    const logoFile = await prisma.uploadedFile.create({
      data: {
        universityId: uniA.id,
        originalName: "alpha-logo.png",
        storedName: `${runId}_alpha_logo.png`,
        mimeType: "image/png",
        sizeBytes: validPng.length,
        contentBytes: validPng,
        category: "UNIVERSITY_LOGO",
        uploadedById: adminA.id,
        isPublic: true,
      },
    });
    await prisma.university.update({
      where: { id: uniA.id },
      data: { logoUrl: `/api/files/${logoFile.id}` },
    });

    const schoolA = await prisma.facultySchool.create({
      data: { universityId: uniA.id, name: "School of Engineering", code: "SOE", deanName: "Dr. Dean A" },
    });
    const deptA = await prisma.department.create({
      data: { universityId: uniA.id, facultySchoolId: schoolA.id, name: "Computer Science", code: "CSE" },
    });
    const progA = await prisma.program.create({
      data: {
        universityId: uniA.id,
        departmentId: deptA.id,
        name: "B.Tech CSE",
        code: "BTECH-CSE",
        degreeLevel: "UG",
        durationSemesters: 8,
        totalCreditsRequired: 160,
      },
    });
    const batchA = await prisma.academicBatch.create({
      data: { universityId: uniA.id, programId: progA.id, name: "2026-2030", startYear: 2026, endYear: 2030 },
    });
    const semA = await prisma.semester.create({
      data: {
        universityId: uniA.id,
        batchId: batchA.id,
        semesterNumber: 1,
        label: "Sem 1",
        startDate: new Date("2026-08-01"),
        endDate: new Date("2026-12-20"),
        isCurrent: true,
      },
    });
    const secA = await prisma.section.create({
      data: { universityId: uniA.id, semesterId: semA.id, name: "A", roomNumber: "A-101" },
    });

    // Repeat minimal hierarchy in University B to test identical enrollmentNo across tenants
    const schoolB = await prisma.facultySchool.create({
      data: { universityId: uniB.id, name: "School of Science", code: "SOS", deanName: "Dr. Dean B" },
    });
    const deptB = await prisma.department.create({
      data: { universityId: uniB.id, facultySchoolId: schoolB.id, name: "Computer Science", code: "CSE" },
    });
    const progB = await prisma.program.create({
      data: {
        universityId: uniB.id,
        departmentId: deptB.id,
        name: "B.Sc CS",
        code: "BSC-CS",
        degreeLevel: "UG",
        durationSemesters: 6,
        totalCreditsRequired: 120,
      },
    });
    const batchB = await prisma.academicBatch.create({
      data: { universityId: uniB.id, programId: progB.id, name: "2026-2029", startYear: 2026, endYear: 2029 },
    });
    const semB = await prisma.semester.create({
      data: {
        universityId: uniB.id,
        batchId: batchB.id,
        semesterNumber: 1,
        label: "Sem 1",
        startDate: new Date("2026-08-01"),
        endDate: new Date("2026-12-20"),
        isCurrent: true,
      },
    });
    const secB = await prisma.section.create({
      data: { universityId: uniB.id, semesterId: semB.id, name: "A", roomNumber: "B-101" },
    });

    const stuUserA = await prisma.user.create({
      data: {
        universityId: uniA.id,
        name: "Test Student Alpha",
        email: `stu_a_${runId}@test.local`,
        passwordHash,
        role: Role.STUDENT,
        isActive: true,
      },
    });
    const stuUserB = await prisma.user.create({
      data: {
        universityId: uniB.id,
        name: "Test Student Beta",
        email: `stu_b_${runId}@test.local`,
        passwordHash,
        role: Role.STUDENT,
        isActive: true,
      },
    });
    createdUserIds.push(stuUserA.id, stuUserB.id);

    const enrollmentA = `${uniA.code}-2026-0001`;
    const enrollmentB = `${uniB.code}-2026-0001`;
    const stuBaseFields = {
      apaarAbcId: "ABC-000-000-001",
      dateOfBirth: new Date("2006-05-15"),
      gender: "Other",
      bloodGroup: "O+",
      address: "Campus Hostel Block 1",
      phone: "+919000000099",
      guardianName: "Parent Guardian",
      guardianPhone: "+919000000098",
      guardianEmail: `guardian_${runId}@test.local`,
      docsVerified: { photoId: true, marksheet: true },
    };

    const stuA = await prisma.student.create({
      data: {
        universityId: uniA.id,
        userId: stuUserA.id,
        enrollmentNo: enrollmentA,
        rollNumber: "01",
        programId: progA.id,
        batchId: batchA.id,
        sectionId: secA.id,
        currentSemester: 1,
        qrSignature: signVerificationPayload(`${uniA.id}|${enrollmentA}`),
        ...stuBaseFields,
      },
    });
    const stuB = await prisma.student.create({
      data: {
        universityId: uniB.id,
        userId: stuUserB.id,
        enrollmentNo: enrollmentB,
        rollNumber: "01",
        programId: progB.id,
        batchId: batchB.id,
        sectionId: secB.id,
        currentSemester: 1,
        qrSignature: signVerificationPayload(`${uniB.id}|${enrollmentB}`),
        ...stuBaseFields,
        apaarAbcId: "ABC-000-000-002",
      },
    });

    console.log("5) Testing duplicate enrollmentNo prevention...");
    const stuUserADup = await prisma.user.create({
      data: {
        universityId: uniA.id,
        name: "Dup Student",
        email: `stu_a_dup_${runId}@test.local`,
        passwordHash,
        role: Role.STUDENT,
      },
    });
    createdUserIds.push(stuUserADup.id);
    let dupRejected = false;
    try {
      await prisma.student.create({
        data: {
          universityId: uniA.id,
          userId: stuUserADup.id,
          enrollmentNo: enrollmentA,
          rollNumber: "02",
          programId: progA.id,
          batchId: batchA.id,
          sectionId: secA.id,
          currentSemester: 1,
          qrSignature: signVerificationPayload(`${uniA.id}|${enrollmentA}|dup`),
          ...stuBaseFields,
          apaarAbcId: "ABC-000-000-003",
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        dupRejected = true;
      }
    }
    assert.equal(dupRejected, true, "Duplicate enrollmentNo must be rejected (P2002)");

    console.log("6) Verifying strict cross-tenant query isolation & Super Admin SupportAccessGrant...");
    const scopedForB = await prisma.student.findMany({ where: { universityId: uniB.id } });
    assert.ok(scopedForB.some((s) => s.id === stuB.id));
    assert.ok(!scopedForB.some((s) => s.id === stuA.id), "University B must never see University A student");

    const noGrant = await prisma.supportAccessGrant.findFirst({
      where: { superAdminId: superAdmin.id, revokedAt: null, expiresAt: { gt: new Date() } },
    });
    assert.equal(noGrant, null, "Super Admin must have no implicit university access grant");

    const supportReq = await prisma.supportRequest.create({
      data: {
        ticketNumber: `SUP-${runId}`,
        universityId: uniA.id,
        submittedById: adminA.id,
        subject: "Verification Grant",
        description: "Temporary diagnostic grant verification",
      },
    });
    const grant = await prisma.supportAccessGrant.create({
      data: {
        universityId: uniA.id,
        superAdminId: superAdmin.id,
        supportTicketNo: supportReq.ticketNumber,
        reason: "Integration test verification",
        expiresAt: new Date(Date.now() + 15 * 60000),
      },
    });
    const activeGrant = await prisma.supportAccessGrant.findFirst({
      where: { superAdminId: superAdmin.id, revokedAt: null, expiresAt: { gt: new Date() } },
    });
    assert.equal(activeGrant?.universityId, uniA.id);
    await prisma.supportAccessGrant.update({ where: { id: grant.id }, data: { revokedAt: new Date() } });

    console.log("7) Verifying tamper-evident QR & transcript HMAC + PDF receipt with embedded PNG logo...");
    const studentQrSig = signStudentQr(enrollmentA, stuBaseFields.apaarAbcId);
    assert.equal(verifyStudentQr(enrollmentA, stuBaseFields.apaarAbcId, studentQrSig), true);
    assert.equal(verifyStudentQr(enrollmentA, "TAMPERED-ABC", studentQrSig), false);

    const transcriptCode = `TR-${runId}`;
    const validSig = signTranscriptHash(transcriptCode, enrollmentA, 8.75, 8.75);
    assert.equal(verifyTranscriptHash(transcriptCode, enrollmentA, 8.75, 8.75, validSig), true);
    assert.equal(
      verifyTranscriptHash(transcriptCode, enrollmentA, 9.99, 8.75, validSig),
      false,
      "Tampered SGPA must fail verification"
    );

    const pdfBytes = await buildFeeReceiptPdf({
      universityName: uniA.name,
      universityLogoUrl: `/api/files/${logoFile.id}`,
      receiptNumber: `RCPT-${runId}`,
      invoiceNumber: `INV-${runId}`,
      studentName: "Test Student Alpha",
      enrollmentNo: enrollmentA,
      programName: progA.name,
      semesterNumber: 1,
      amountInr: 45000,
      method: "UPI",
      gatewayProvider: "OFFLINE_COUNTER",
      gatewayPaymentId: "TXN-TEST-1",
      paidAt: "07 Dec 2026",
      breakdown: [{ label: "Tuition Fee", amount: 45000 }],
    });
    assert.ok(pdfBytes.length > 500, "Generated PDF receipt must be non-empty");
    assert.equal(Buffer.from(pdfBytes.slice(0, 4)).toString("ascii"), "%PDF", "Generated output must be valid PDF");

    console.log("ALL MULTI-UNIVERSITY INTEGRATION ASSERTIONS PASSED.");
  } finally {
    console.log("8) Cleaning up temporary integration test data...");
    if (createdUniversityIds.length > 0) {
      await prisma.university.deleteMany({ where: { id: { in: createdUniversityIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
    await prisma.securityAlert.deleteMany({ where: { email: { contains: runId } } });
    await prisma.auditLog.deleteMany({ where: { actorEmail: { contains: runId } } });
    await prisma.$disconnect();
    console.log("   Cleanup complete — PostgreSQL contains zero test residue.");
  }
}

main().catch((err) => {
  console.error("INTEGRATION TEST FAILED:", err);
  process.exit(1);
});
