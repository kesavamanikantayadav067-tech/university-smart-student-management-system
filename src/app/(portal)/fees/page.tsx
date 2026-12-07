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

  const [invoices, payments] = await Promise.all([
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
  ]);

  return (
    <FeesClient
      role={user.role}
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
