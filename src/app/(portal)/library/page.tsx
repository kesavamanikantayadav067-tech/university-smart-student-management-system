import { LIBRARY_STAFF_ROLES, requireTenantContext } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { LibraryClient } from "@/components/library/library-client";

export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const { user, universityId } = await requireTenantContext([...LIBRARY_STAFF_ROLES, "STUDENT"]);
  const canManage = LIBRARY_STAFF_ROLES.includes(user.role);

  const [books, loans, students] = await Promise.all([
    prisma.libraryBook.findMany({ where: { universityId }, orderBy: { title: "asc" } }),
    prisma.bookLoan.findMany({
      where: {
        book: { universityId },
        ...(user.role === "STUDENT" && user.studentId ? { studentId: user.studentId } : {}),
      },
      orderBy: { issuedAt: "desc" },
      include: {
        book: true,
        student: { include: { user: { select: { name: true } } } },
      },
    }),
    canManage
      ? prisma.student.findMany({
          where: { universityId },
          take: 50,
          orderBy: { enrollmentNo: "asc" },
          include: { user: { select: { name: true } } },
        })
      : Promise.resolve([]),
  ]);

  return (
    <LibraryClient
      data={{
        canManage,
        books,
        loans: loans.map((l) => ({
          id: l.id,
          bookTitle: l.book.title,
          isbn: l.book.isbn,
          studentName: l.student.user.name,
          enrollmentNo: l.student.enrollmentNo,
          issuedAt: l.issuedAt.toISOString(),
          dueDate: l.dueDate.toISOString(),
          status: l.status,
          fineAmount: l.fineAmount,
          renewalRequested: l.renewalRequested,
          renewedCount: l.renewedCount,
        })),
        students: students.map((s) => ({ id: s.id, name: s.user.name, enrollmentNo: s.enrollmentNo })),
      }}
    />
  );
}
