import { FINANCE_STAFF_ROLES, requireRole } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { CertificatesClient } from "@/components/certificates/certificates-client";

export const dynamic = "force-dynamic";

export default async function CertificatesPage() {
  const user = await requireRole([...FINANCE_STAFF_ROLES, "STUDENT", "PARENT"]);
  const isStudent = user.role === "STUDENT";

  const [requests, tickets] = await Promise.all([
    prisma.certificateRequest.findMany({
      where: isStudent && user.studentId ? { studentId: user.studentId } : {},
      orderBy: { createdAt: "desc" },
      include: { student: { include: { user: { select: { name: true } } } } },
    }),
    prisma.helpdeskTicket.findMany({
      where: isStudent && user.studentId ? { studentId: user.studentId } : {},
      orderBy: { createdAt: "desc" },
      include: { student: { include: { user: { select: { name: true } } } } },
    }),
  ]);

  return (
    <CertificatesClient
      data={{
        role: user.role,
        requests: requests.map((r) => ({
          id: r.id,
          requestNumber: r.requestNumber,
          studentName: r.student.user.name,
          enrollmentNo: r.student.enrollmentNo,
          certificateType: r.certificateType,
          purpose: r.purpose,
          status: r.status,
          accountsCleared: r.accountsCleared,
          libraryCleared: r.libraryCleared,
          hostelCleared: r.hostelCleared,
          issuedCode: r.issuedCode,
          remarks: r.remarks,
          createdAt: r.createdAt.toISOString(),
        })),
        tickets: tickets.map((t) => ({
          id: t.id,
          ticketNumber: t.ticketNumber,
          studentName: t.student?.user.name ?? "Institutional User",
          category: t.category,
          subject: t.subject,
          description: t.description,
          status: t.status,
          resolution: t.resolution,
        })),
      }}
    />
  );
}
