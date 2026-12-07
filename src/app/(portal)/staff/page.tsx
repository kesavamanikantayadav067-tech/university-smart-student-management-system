import { HR_STAFF_ROLES, requireTenantContext } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { StaffClient } from "@/components/staff/staff-client";

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  const { universityId } = await requireTenantContext(HR_STAFF_ROLES);

  const [staff, attendances, salaries] = await Promise.all([
    prisma.staffProfile.findMany({
      where: { universityId },
      include: { user: { select: { name: true, email: true, role: true, isActive: true } } },
      orderBy: { employeeId: "asc" },
    }),
    prisma.staffAttendance.findMany({
      where: { staff: { universityId } },
      include: { staff: { include: { user: { select: { name: true } } } } },
      orderBy: { date: "desc" },
      take: 30,
    }),
    prisma.staffSalaryRecord.findMany({
      where: { staff: { universityId } },
      include: { staff: { include: { user: { select: { name: true } } } } },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  return (
    <StaffClient
      staff={staff.map((s) => ({
        id: s.id,
        name: s.user.name,
        email: s.user.email,
        role: s.user.role,
        employeeId: s.employeeId,
        departmentName: s.departmentName,
        designation: s.designation,
        staffCategory: s.staffCategory,
        phone: s.phone,
        basicSalary: s.basicSalary,
        status: s.status,
      }))}
      attendances={attendances.map((a) => ({
        id: a.id,
        staffName: a.staff.user.name,
        date: a.date.toISOString(),
        status: a.status,
        remarks: a.remarks,
      }))}
      salaries={salaries.map((sal) => ({
        id: sal.id,
        staffName: sal.staff.user.name,
        monthLabel: sal.monthLabel,
        basicPay: sal.basicPay,
        allowances: sal.allowances,
        deductions: sal.deductions,
        netSalary: sal.netSalary,
        status: sal.status,
      }))}
    />
  );
}
