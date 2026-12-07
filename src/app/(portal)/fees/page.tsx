import { FINANCE_STAFF_ROLES, requireTenantContext } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { FeesClient } from "@/components/fees/fees-client";

export const dynamic = "force-dynamic";

export default async function FeesPage() {
  const { user, universityId } = await requireTenantContext([...FINANCE_STAFF_ROLES, "STUDENT", "PARENT"]);
  const isStudent = user.role === "STUDENT";
  const isParent = user.role === "PARENT";
  const parentChildrenIds =
    isParent && user.parentId
      ? (
          await prisma.student.findMany({
            where: { universityId, parentId: user.parentId },
            select: { id: true },
          })
        ).map((s) => s.id)
      : [];

  const isFinance = FINANCE_STAFF_ROLES.includes(user.role);

  const [invoices, payments, programs, students, feeStructures, scholarships] = await Promise.all([
    prisma.feeInvoice.findMany({
      where: {
        universityId,
        ...(isStudent && user.studentId
          ? { studentId: user.studentId }
          : isParent
          ? { studentId: { in: parentChildrenIds } }
          : {}),
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      include: { student: { include: { user: { select: { name: true } } } } },
    }),
    prisma.paymentOrder.findMany({
      where: {
        universityId,
        status: "CAPTURED",
        ...(isStudent && user.studentId
          ? { studentId: user.studentId }
          : isParent
          ? { studentId: { in: parentChildrenIds } }
          : {}),
      },
      orderBy: { paidAt: "desc" },
      include: {
        invoice: { select: { invoiceNumber: true } },
        student: { include: { user: { select: { name: true } } } },
      },
    }),
    isFinance
      ? prisma.program.findMany({ where: { universityId }, orderBy: { code: "asc" } })
      : Promise.resolve([]),
    isFinance
      ? prisma.student.findMany({
          where: { universityId, status: "ACTIVE" },
          orderBy: { enrollmentNo: "asc" },
          include: { user: { select: { name: true } } },
        })
      : Promise.resolve([]),
    isFinance
      ? prisma.feeStructure.findMany({
          where: { universityId },
          include: { program: { select: { code: true, name: true } } },
          orderBy: [{ semesterNumber: "asc" }],
        })
      : Promise.resolve([]),
    isFinance
      ? prisma.scholarship.findMany({ where: { universityId }, orderBy: { code: "asc" } })
      : Promise.resolve([]),
  ]);

  return (
    <FeesClient
      role={user.role}
      programs={programs.map((p) => ({ id: p.id, label: `${p.code} — ${p.name}` }))}
      students={students.map((s) => ({
        id: s.id,
        label: `${s.user.name} (${s.enrollmentNo})`,
        semester: s.currentSemester,
      }))}
      feeStructures={feeStructures.map((fs) => ({
        id: fs.id,
        programLabel: `${fs.program.code} (${fs.program.name})`,
        semesterNumber: fs.semesterNumber,
        tuitionFee: fs.tuitionFee,
        examFee: fs.examFee,
        labFee: fs.labFee,
        libraryFee: fs.libraryFee,
        dueDate: fs.dueDate.toISOString(),
      }))}
      scholarships={scholarships.map((sc) => ({
        id: sc.id,
        name: sc.name,
        code: sc.code,
        discountPercent: sc.discountPercent,
        fixedAmount: sc.fixedAmount,
        criteria: sc.criteria,
      }))}
      invoices={invoices.map((i) => ({
        id: i.id,
        invoiceNumber: i.invoiceNumber,
        studentId: i.studentId,
        studentName: i.student.user.name,
        enrollmentNo: i.student.enrollmentNo,
        semesterNumber: i.semesterNumber,
        totalAmount: i.totalAmount,
        paidAmount: i.paidAmount,
        dueDate: i.dueDate.toISOString(),
        status: i.status,
        notes: i.notes,
      }))}
      payments={payments.map((p) => ({
        id: p.id,
        receiptNumber: p.receiptNumber,
        invoiceNumber: p.invoice.invoiceNumber,
        studentName: p.student.user.name,
        enrollmentNo: p.student.enrollmentNo,
        amountInr: Math.round(p.amountInPaise / 100),
        gatewayProvider: p.gatewayProvider,
        method: p.method,
        paidAt: p.paidAt ? p.paidAt.toISOString() : null,
        signatureVerified: p.signatureVerified,
      }))}
    />
  );
}
