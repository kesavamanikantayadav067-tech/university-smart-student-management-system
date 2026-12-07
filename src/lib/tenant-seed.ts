import { Prisma } from "@prisma/client";

export const DEFAULT_GRADING_RULES = [
  { grade: "O", minMarks: 90, point: 10, label: "Outstanding" },
  { grade: "A+", minMarks: 80, point: 9, label: "Excellent" },
  { grade: "A", minMarks: 70, point: 8, label: "Very Good" },
  { grade: "B+", minMarks: 60, point: 7, label: "Good" },
  { grade: "B", minMarks: 50, point: 6, label: "Above Average" },
  { grade: "C", minMarks: 40, point: 5, label: "Pass" },
  { grade: "F", minMarks: 0, point: 0, label: "Fail / Re-Appear" },
];

export async function provisionApprovedUniversityDefaults(
  tx: Prisma.TransactionClient,
  uni: {
    id: string;
    name: string;
    shortName: string;
    address: string;
    email: string;
    phone: string;
    academicYearLabel: string;
    minAttendancePct: number;
  }
) {
  await tx.institutionSetting.upsert({
    where: { universityId: uni.id },
    update: {},
    create: {
      universityId: uni.id,
      institutionName: uni.name,
      shortName: uni.shortName,
      address: uni.address,
      contactEmail: uni.email,
      contactPhone: uni.phone,
      academicYearLabel: uni.academicYearLabel,
      minAttendancePct: uni.minAttendancePct,
      gradingRulesJson: DEFAULT_GRADING_RULES,
      notificationsEnabled: true,
    },
  });
}
