import { notFound, redirect } from "next/navigation";
import { requireUser } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { calculateAttendanceStats } from "@/lib/utils";
import { StudentProfileTabs } from "@/components/students/student-profile-tabs";

export const dynamic = "force-dynamic";

export default async function StudentProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;

  if (user.role === "STUDENT" && user.studentId !== id) {
    redirect(user.studentId ? `/students/${user.studentId}` : "/dashboard");
  }

  const student = await prisma.student.findUnique({
    where: { id },
    include: {
      user: { select: { name: true, email: true } },
      program: { include: { department: true } },
      batch: true,
      section: true,
      attendances: { select: { status: true } },
      examMarks: {
        include: { courseOffering: { include: { course: true } } },
      },
      feeInvoices: { orderBy: { createdAt: "desc" } },
      hostelAllotments: {
        where: { isActive: true },
        include: { room: { include: { block: true } } },
      },
      bookLoans: { where: { status: { in: ["ISSUED", "OVERDUE"] } } },
      uploadedFiles: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!student) notFound();

  const attStats = calculateAttendanceStats(student.attendances);

  return (
    <StudentProfileTabs
      canEditDocs={["SUPER_ADMIN", "COLLEGE_ADMIN", "PRINCIPAL"].includes(user.role)}
      student={{
        id: student.id,
        name: student.user.name,
        email: student.user.email,
        phone: student.phone,
        enrollmentNo: student.enrollmentNo,
        apaarAbcId: student.apaarAbcId,
        rollNumber: student.rollNumber,
        programName: student.program.name,
        departmentCode: student.program.department.code,
        batchName: student.batch.name,
        semesterNumber: student.currentSemester,
        sectionName: student.section.name,
        bloodGroup: student.bloodGroup,
        categoryQuota: student.categoryQuota,
        address: student.address,
        guardianName: student.guardianName,
        guardianRelation: student.guardianRelation,
        guardianPhone: student.guardianPhone,
        guardianEmail: student.guardianEmail,
        parentAccessCode: student.parentAccessCode,
        cgpa: student.cgpa,
        activeBacklogs: student.activeBacklogs,
        status: student.status,
        qrSignature: student.qrSignature,
        docsVerified: (student.docsVerified as Record<string, boolean>) ?? {},
        attendancePct: attStats.percentage,
        isShortage: attStats.isShortage,
        marks: student.examMarks.map((m) => ({
          code: m.courseOffering.course.code,
          title: m.courseOffering.course.title,
          credits: m.courseOffering.course.credits,
          total: m.totalMarks,
          grade: m.letterGrade,
        })),
        invoices: student.feeInvoices.map((inv) => ({
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          totalAmount: inv.totalAmount,
          paidAmount: inv.paidAmount,
          status: inv.status,
          dueDate: inv.dueDate.toISOString(),
        })),
        hostelSummary: student.hostelAllotments[0]
          ? `${student.hostelAllotments[0].room.block.name} (${student.hostelAllotments[0].room.roomNumber})`
          : "Day Scholar",
        libraryCount: student.bookLoans.length,
        uploadedFiles: student.uploadedFiles.map((f) => ({
          id: f.id,
          originalName: f.originalName,
          category: f.category,
          createdAt: f.createdAt.toISOString(),
        })),
      }}
    />
  );
}
