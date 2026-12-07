import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  Award,
  BedDouble,
  BellRing,
  Briefcase,
  Building2,
  Bus,
  ClipboardCheck,
  CreditCard,
  Eye,
  FileBadge2,
  GraduationCap,
  Library,
  Megaphone,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { resolveAuthorizedTenant, requireUser, ROLE_LABELS, UNIVERSITY_ADMIN_ROLES } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { calculateAttendanceStats, formatCurrency, formatDate } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ExecutiveAnalyticsCharts } from "@/components/dashboard/analytics-charts";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await requireUser();
  const tenant = await resolveAuthorizedTenant(user);

  if (user.role === "SUPER_ADMIN" && !tenant) {
    redirect("/super-admin");
  }
  if (!tenant) {
    redirect("/unauthorized?reason=university_inactive");
  }

  const { universityId } = tenant;
  const university = await prisma.university.findUniqueOrThrow({ where: { id: universityId } });

  if (UNIVERSITY_ADMIN_ROLES.includes(user.role) || tenant.isSupportAccess) {
    const [
      studentCount,
      facultyCount,
      courseCount,
      students,
      invoices,
      departments,
      placementApps,
      notificationCount,
      recentAudits,
    ] = await Promise.all([
      prisma.student.count({ where: { universityId, status: "ACTIVE" } }),
      prisma.facultyProfile.count({ where: { universityId } }),
      prisma.course.count({ where: { universityId } }),
      prisma.student.findMany({
        where: { universityId },
        include: {
          user: { select: { name: true } },
          program: { include: { department: true } },
          attendances: { select: { status: true } },
        },
      }),
      prisma.feeInvoice.findMany({ where: { universityId } }),
      prisma.department.findMany({ where: { universityId } }),
      prisma.placementApplication.findMany({ where: { drive: { universityId } } }),
      prisma.notificationLog.count({ where: { universityId } }),
      prisma.auditLog.findMany({ where: { universityId }, take: 5, orderBy: { createdAt: "desc" } }),
    ]);

    const totalBilled = invoices.reduce((s, i) => s + i.totalAmount, 0);
    const totalCollected = invoices.reduce((s, i) => s + i.paidAmount, 0);
    const pendingDues = Math.max(0, totalBilled - totalCollected);
    const collectionRate = totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0;

    const shortageStudents = students
      .map((s) => ({ s, stats: calculateAttendanceStats(s.attendances) }))
      .filter((x) => x.stats.total > 0 && x.stats.percentage < university.minAttendancePct);

    const semNumbers = Array.from(new Set(invoices.map((i) => i.semesterNumber))).sort((a, b) => a - b);
    const feeData = semNumbers.map((sem) => ({
      name: `Sem ${sem}`,
      collected: invoices.filter((i) => i.semesterNumber === sem).reduce((s, i) => s + i.paidAmount, 0),
      pending: invoices
        .filter((i) => i.semesterNumber === sem)
        .reduce((s, i) => s + Math.max(0, i.totalAmount - i.paidAmount), 0),
    }));

    const deptAttendance = departments.map((d) => {
      const deptStudents = students.filter((st) => st.program.departmentId === d.id);
      const pcts = deptStudents
        .filter((st) => st.attendances.length > 0)
        .map((st) => calculateAttendanceStats(st.attendances).percentage);
      const avg = pcts.length > 0 ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : 0;
      const shortage = pcts.filter((p) => p < university.minAttendancePct).length;
      return { department: d.code, attendancePct: avg, shortageCount: shortage };
    });

    const sgpaDistribution = [
      { band: "<6.5", students: students.filter((s) => s.cgpa < 6.5).length },
      { band: "6.5-7.4", students: students.filter((s) => s.cgpa >= 6.5 && s.cgpa < 7.5).length },
      { band: "7.5-8.4", students: students.filter((s) => s.cgpa >= 7.5 && s.cgpa < 8.5).length },
      { band: "8.5-9.0", students: students.filter((s) => s.cgpa >= 8.5 && s.cgpa < 9.0).length },
      { band: "9.0+", students: students.filter((s) => s.cgpa >= 9.0).length },
    ];

    const placementFunnel = [
      { stage: "Applied", count: placementApps.length },
      {
        stage: "Shortlisted",
        count: placementApps.filter((a) => ["SHORTLISTED", "INTERVIEW", "OFFERED"].includes(a.status)).length,
      },
      {
        stage: "Interview",
        count: placementApps.filter((a) => ["INTERVIEW", "OFFERED"].includes(a.status)).length,
      },
      { stage: "Offered", count: placementApps.filter((a) => a.status === "OFFERED").length },
    ];

    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            {university.logoUrl && (
              <img
                src={university.logoUrl}
                alt={university.name}
                className="h-12 w-12 rounded-xl border border-border object-cover bg-white p-0.5"
              />
            )}
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{ROLE_LABELS[user.role]} Console</h1>
              <p className="text-sm text-muted-foreground">
                {university.name} ({university.code}) • {university.academicYearLabel}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href="/admissions">
                <UserPlus className="h-4 w-4 mr-1.5" /> Admissions
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/ai-assistant">
                <Sparkles className="h-4 w-4 mr-1.5" /> AI Insights
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/notifications">
                <BellRing className="h-4 w-4 mr-1.5" /> Delivery Logs ({notificationCount})
              </Link>
            </Button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card>
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Active Enrollment</p>
                <p className="text-2xl font-bold font-mono mt-1">{studentCount}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {facultyCount} Faculty • {courseCount} Courses
                </p>
              </div>
              <div className="rounded-xl bg-blue-500/10 p-3 text-blue-600 dark:text-blue-400">
                <GraduationCap className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Fee Collection ({collectionRate}%)</p>
                <p className="text-2xl font-bold font-mono mt-1">{formatCurrency(totalCollected)}</p>
                <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">Dues: {formatCurrency(pendingDues)}</p>
              </div>
              <div className="rounded-xl bg-emerald-500/10 p-3 text-emerald-600 dark:text-emerald-400">
                <TrendingUp className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Attendance Shortage (&lt;{university.minAttendancePct}%)
                </p>
                <p className="text-2xl font-bold font-mono mt-1">{shortageStudents.length}</p>
                <p className="text-xs text-muted-foreground mt-1">Students below threshold</p>
              </div>
              <div className="rounded-xl bg-rose-500/10 p-3 text-rose-600 dark:text-rose-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5 flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground">Placement Offers</p>
                <p className="text-2xl font-bold font-mono mt-1">
                  {placementApps.filter((a) => a.status === "OFFERED").length}
                </p>
                <p className="text-xs text-muted-foreground mt-1">{placementApps.length} total applications</p>
              </div>
              <div className="rounded-xl bg-indigo-500/10 p-3 text-indigo-600 dark:text-indigo-400">
                <Briefcase className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </div>

        <ExecutiveAnalyticsCharts
          feeData={feeData}
          deptAttendance={deptAttendance}
          sgpaDistribution={sgpaDistribution}
          placementFunnel={placementFunnel}
        />

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Attendance Shortage Watchlist (&lt;{university.minAttendancePct}%)
              </CardTitle>
              <CardDescription>Computed strictly from recorded lecture attendance</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {shortageStudents.length === 0 ? (
                <p className="text-sm text-muted-foreground">No attendance shortages recorded.</p>
              ) : (
                shortageStudents.map(({ s, stats }) => (
                  <div key={s.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
                    <div>
                      <Link href={`/students/${s.id}`} className="font-semibold hover:underline">
                        {s.user.name}
                      </Link>
                      <p className="text-xs font-mono text-muted-foreground">
                        {s.enrollmentNo} • {s.program.department.code} Sem {s.currentSemester}
                      </p>
                    </div>
                    <Badge variant="destructive" className="font-mono">
                      {stats.percentage}%
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">University Audit Trail (Latest)</CardTitle>
              <CardDescription>Immutable security &amp; academic mutation logs</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {recentAudits.length === 0 ? (
                <p className="text-sm text-muted-foreground">No audit events recorded yet.</p>
              ) : (
                recentAudits.map((a) => (
                  <div key={a.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-xs">
                    <div>
                      <span className="font-mono font-semibold text-primary">{a.action}</span>
                      <p className="text-muted-foreground mt-0.5">
                        {a.actorEmail} • {a.entityType}
                      </p>
                    </div>
                    <span className="font-mono text-muted-foreground">{formatDate(a.createdAt)}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (user.role === "FACULTY" || user.role === "DEPARTMENT_HEAD") {
    const offerings = await prisma.courseOffering.findMany({
      where: {
        universityId,
        ...(user.facultyId ? { facultyId: user.facultyId } : {}),
      },
      include: {
        course: true,
        section: { include: { _count: { select: { students: true } } } },
        semester: true,
        assignments: { include: { _count: { select: { submissions: true } } } },
      },
    });
    const pendingLeaves = await prisma.facultyLeaveRequest.findMany({
      where: user.facultyId ? { facultyId: user.facultyId } : { faculty: { universityId } },
      orderBy: { createdAt: "desc" },
    });

    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">HOD &amp; Faculty Workbench</h1>
            <p className="text-sm text-muted-foreground">
              {university.shortName} • Manage assigned classes, attendance, assignments &amp; marks
            </p>
          </div>
          <div className="flex gap-2">
            <Button asChild size="sm">
              <Link href="/attendance">
                <ClipboardCheck className="h-4 w-4 mr-1.5" /> Mark Attendance
              </Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/exams">
                <Award className="h-4 w-4 mr-1.5" /> Enter Marks
              </Link>
            </Button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {offerings.length === 0 ? (
            <Card className="sm:col-span-2 lg:col-span-3">
              <CardContent className="py-8 text-center text-sm text-muted-foreground">
                No course offerings assigned yet. Ask University Admin or HOD to assign courses in Academics.
              </CardContent>
            </Card>
          ) : (
            offerings.map((off) => (
              <Card key={off.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <Badge variant="info" className="font-mono">
                      {off.course.code}
                    </Badge>
                    <span className="text-xs font-mono text-muted-foreground">
                      L-T-P {off.course.lectureHours}-{off.course.tutorialHours}-{off.course.practicalHours} (
                      {off.course.credits} Cr)
                    </span>
                  </div>
                  <CardTitle className="text-base mt-2">{off.course.title}</CardTitle>
                  <CardDescription>
                    Section {off.section.name} • {off.section._count.students} Students
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex gap-2 pt-2">
                  <Button asChild size="sm" variant="outline" className="flex-1">
                    <Link href="/attendance">Attendance</Link>
                  </Button>
                  <Button asChild size="sm" variant="outline" className="flex-1">
                    <Link href="/lms">LMS ({off.assignments.length})</Link>
                  </Button>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">My Leave Requests</CardTitle>
          </CardHeader>
          <CardContent>
            {pendingLeaves.length === 0 ? (
              <p className="text-sm text-muted-foreground">No leave requests submitted.</p>
            ) : (
              <div className="space-y-2">
                {pendingLeaves.map((l) => (
                  <div key={l.id} className="flex justify-between items-center border rounded-lg p-3 text-sm">
                    <span>
                      {l.leaveType} • {l.reason}
                    </span>
                    <Badge>{l.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (user.role === "FINANCE_OFFICER") {
    const [invoices, payments, scholarships] = await Promise.all([
      prisma.feeInvoice.findMany({
        where: { universityId },
        include: { student: { include: { user: { select: { name: true } } } } },
        orderBy: { createdAt: "desc" },
      }),
      prisma.paymentOrder.findMany({
        where: { universityId, status: "CAPTURED" },
        orderBy: { paidAt: "desc" },
        take: 8,
      }),
      prisma.scholarship.count({ where: { universityId, isActive: true } }),
    ]);

    const totalCollected = invoices.reduce((s, i) => s + i.paidAmount, 0);
    const totalPending = invoices.reduce((s, i) => s + Math.max(0, i.totalAmount - i.paidAmount), 0);
    const overdueCount = invoices.filter((i) => i.status === "OVERDUE").length;

    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Accounts &amp; Finance Treasury</h1>
            <p className="text-sm text-muted-foreground">{university.shortName} • Fee demands, verification &amp; ledgers</p>
          </div>
          <Button asChild size="sm">
            <Link href="/fees">
              <CreditCard className="h-4 w-4 mr-1.5" /> Open Financial Ledger
            </Link>
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-4">
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Total Collected</p><p className="text-2xl font-bold font-mono text-emerald-600 mt-1">{formatCurrency(totalCollected)}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Pending Receivables</p><p className="text-2xl font-bold font-mono text-amber-600 mt-1">{formatCurrency(totalPending)}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Overdue Accounts</p><p className="text-2xl font-bold font-mono text-rose-600 mt-1">{overdueCount}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Active Scholarships</p><p className="text-2xl font-bold font-mono mt-1">{scholarships}</p></CardContent></Card>
        </div>

        <Card>
          <CardHeader><CardTitle className="text-base">Recent Verified Transactions</CardTitle></CardHeader>
          <CardContent className="space-y-2.5">
            {payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-sm">
                <div>
                  <span className="font-mono font-semibold">{p.receiptNumber}</span>
                  <p className="text-xs text-muted-foreground">{p.gatewayProvider} • {p.method}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono font-semibold">{formatCurrency(Math.round(p.amountInPaise / 100))}</span>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/api/pdf/receipt/${p.id}`} target="_blank">PDF</Link>
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (user.role === "ADMISSION_OFFICER" || user.role === "RECEPTIONIST" || user.role === "HR_MANAGER") {
    const [pendingApps, totalStudents, openTickets, staffCount] = await Promise.all([
      prisma.admissionApplication.count({ where: { universityId, status: "SUBMITTED" } }),
      prisma.student.count({ where: { universityId, status: "ACTIVE" } }),
      prisma.helpdeskTicket.count({ where: { universityId, status: "OPEN" } }),
      prisma.staffProfile.count({ where: { universityId } }),
    ]);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{ROLE_LABELS[user.role]} Console</h1>
            <p className="text-sm text-muted-foreground">{university.name} ({university.code})</p>
          </div>
          <div className="flex gap-2">
            {user.role === "HR_MANAGER" ? (
              <Button asChild size="sm"><Link href="/staff"><UserCheck className="h-4 w-4 mr-1.5" /> Manage Staff &amp; Payroll</Link></Button>
            ) : (
              <Button asChild size="sm"><Link href="/admissions"><UserPlus className="h-4 w-4 mr-1.5" /> Open Admissions</Link></Button>
            )}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Pending Applications</p><p className="text-2xl font-bold font-mono mt-1">{pendingApps}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Active Students</p><p className="text-2xl font-bold font-mono mt-1">{totalStudents}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Open Helpdesk</p><p className="text-2xl font-bold font-mono mt-1">{openTickets}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Staff Profiles</p><p className="text-2xl font-bold font-mono mt-1">{staffCount}</p></CardContent></Card>
        </div>
      </div>
    );
  }

  if (user.role === "PLACEMENT_OFFICER") {
    const [drives, apps, hostelRooms, overdueLoans] = await Promise.all([
      prisma.placementDrive.findMany({ where: { universityId }, include: { _count: { select: { applications: true } } } }),
      prisma.placementApplication.findMany({ where: { drive: { universityId } } }),
      prisma.hostelRoom.findMany({ where: { block: { universityId } } }),
      prisma.bookLoan.count({ where: { book: { universityId }, status: "OVERDUE" } }),
    ]);

    const totalBeds = hostelRooms.reduce((s, r) => s + r.capacity, 0);
    const occupiedBeds = hostelRooms.reduce((s, r) => s + r.occupiedCount, 0);

    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Placement &amp; Campus Operations</h1>
            <p className="text-sm text-muted-foreground">{university.shortName} • Recruitment drives &amp; alumni network</p>
          </div>
          <div className="flex gap-2">
            <Button asChild size="sm"><Link href="/placements"><Briefcase className="h-4 w-4 mr-1.5" /> Manage Drives</Link></Button>
            <Button asChild size="sm" variant="outline"><Link href="/alumni"><Award className="h-4 w-4 mr-1.5" /> Alumni</Link></Button>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Open Drives</p><p className="text-2xl font-bold font-mono mt-1">{drives.length}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Applications</p><p className="text-2xl font-bold font-mono mt-1">{apps.length}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Hostel Occupancy</p><p className="text-2xl font-bold font-mono mt-1">{occupiedBeds}/{totalBeds}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Overdue Books</p><p className="text-2xl font-bold font-mono text-rose-600 mt-1">{overdueLoans}</p></CardContent></Card>
        </div>
      </div>
    );
  }

  if (user.role === "EXAM_CONTROLLER") {
    const [schedules, revals, lockedTickets, transcripts] = await Promise.all([
      prisma.examSchedule.count({ where: { universityId } }),
      prisma.revaluationRequest.count({ where: { examMark: { universityId }, status: "PENDING" } }),
      prisma.hallTicket.count({ where: { universityId, isEligible: false } }),
      prisma.transcript.count({ where: { universityId } }),
    ]);
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Examination Controller Workbench</h1>
            <p className="text-sm text-muted-foreground">{university.shortName} • Marks verification, hall tickets &amp; transcripts</p>
          </div>
          <Button asChild size="sm"><Link href="/exams"><Award className="h-4 w-4 mr-1.5" /> Open Exam Cell</Link></Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Scheduled Exams</p><p className="text-2xl font-bold font-mono mt-1">{schedules}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Locked Hall Tickets</p><p className="text-2xl font-bold font-mono text-rose-600 mt-1">{lockedTickets}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Pending Revaluations</p><p className="text-2xl font-bold font-mono text-amber-600 mt-1">{revals}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Issued Transcripts</p><p className="text-2xl font-bold font-mono text-emerald-600 mt-1">{transcripts}</p></CardContent></Card>
        </div>
      </div>
    );
  }

  if (user.role === "LIBRARIAN") {
    const [bookCount, activeLoans, overdueLoans, renewReqs] = await Promise.all([
      prisma.libraryBook.count({ where: { universityId } }),
      prisma.bookLoan.count({ where: { book: { universityId }, status: "ISSUED" } }),
      prisma.bookLoan.count({ where: { book: { universityId }, status: "OVERDUE" } }),
      prisma.bookLoan.count({ where: { book: { universityId }, renewalRequested: true } }),
    ]);
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Librarian Dashboard</h1>
            <p className="text-sm text-muted-foreground">{university.shortName} • Catalog &amp; circulation</p>
          </div>
          <Button asChild size="sm"><Link href="/library"><Library className="h-4 w-4 mr-1.5" /> Open Library Catalog</Link></Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Catalog Titles</p><p className="text-2xl font-bold font-mono mt-1">{bookCount}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Active Loans</p><p className="text-2xl font-bold font-mono mt-1">{activeLoans}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Overdue Books</p><p className="text-2xl font-bold font-mono text-rose-600 mt-1">{overdueLoans}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Renewal Requests</p><p className="text-2xl font-bold font-mono text-amber-600 mt-1">{renewReqs}</p></CardContent></Card>
        </div>
      </div>
    );
  }

  if (user.role === "HOSTEL_WARDEN" || user.role === "TRANSPORT_MANAGER") {
    const [rooms, allotments, visitors, routes, subs, maintenances] = await Promise.all([
      prisma.hostelRoom.findMany({ where: { block: { universityId } } }),
      prisma.hostelAllotment.count({ where: { student: { universityId }, isActive: true } }),
      prisma.hostelVisitor.count({ where: { block: { universityId } } }),
      prisma.transportRoute.count({ where: { universityId } }),
      prisma.transportSubscription.count({ where: { student: { universityId }, isActive: true } }),
      prisma.vehicleMaintenance.count({ where: { route: { universityId } } }),
    ]);
    const totalBeds = rooms.reduce((s, r) => s + r.capacity, 0);
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{ROLE_LABELS[user.role]} Dashboard</h1>
            <p className="text-sm text-muted-foreground">{university.shortName} • Hostel &amp; fleet management</p>
          </div>
          <Button asChild size="sm"><Link href="/campus"><Building2 className="h-4 w-4 mr-1.5" /> Open Campus Ops</Link></Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Hostel Occupancy</p><p className="text-2xl font-bold font-mono mt-1"><BedDouble className="inline h-5 w-5 mr-1 text-primary" />{allotments}/{totalBeds}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Visitor Entries</p><p className="text-2xl font-bold font-mono mt-1">{visitors}</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Bus Routes</p><p className="text-2xl font-bold font-mono mt-1"><Bus className="inline h-5 w-5 mr-1 text-primary" />{routes} ({subs})</p></CardContent></Card>
          <Card><CardContent className="p-5"><p className="text-xs text-muted-foreground">Maintenance Logs</p><p className="text-2xl font-bold font-mono mt-1">{maintenances}</p></CardContent></Card>
        </div>
      </div>
    );
  }

  if (user.role === "PARENT") {
    const parent = user.parentId
      ? await prisma.parentProfile.findFirst({
          where: { id: user.parentId, universityId },
          include: {
            children: {
              where: { universityId },
              include: {
                user: { select: { name: true } },
                program: { select: { code: true } },
                attendances: { select: { status: true } },
                feeInvoices: { select: { totalAmount: true, paidAmount: true } },
              },
            },
          },
        })
      : null;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Parent &amp; Guardian Dashboard</h1>
            <p className="text-sm text-muted-foreground">{university.name} • Linked children academic overview</p>
          </div>
          <Button asChild size="sm"><Link href="/parent"><Users className="h-4 w-4 mr-1.5" /> Open Parent Portal</Link></Button>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {(parent?.children ?? []).map((c) => {
            const att = calculateAttendanceStats(c.attendances);
            const due = c.feeInvoices.reduce((s, i) => s + Math.max(0, i.totalAmount - i.paidAmount), 0);
            return (
              <Card key={c.id}>
                <CardHeader>
                  <div className="flex justify-between items-center">
                    <CardTitle className="text-base">{c.user.name}</CardTitle>
                    <Badge variant={att.isShortage ? "destructive" : "success"}>{att.percentage}% Attendance</Badge>
                  </div>
                  <CardDescription className="font-mono">{c.enrollmentNo} • {c.program.code} Sem {c.currentSemester}</CardDescription>
                </CardHeader>
                <CardContent className="flex justify-between text-sm">
                  <span>CGPA: <strong className="font-mono">{c.cgpa.toFixed(2)}</strong></span>
                  <span>Dues: <strong className="font-mono">{formatCurrency(due)}</strong></span>
                  <Link href="/parent" className="text-primary hover:underline font-medium">View Details &rarr;</Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    );
  }

  // STUDENT DASHBOARD
  const student = user.studentId
    ? await prisma.student.findFirst({
        where: { id: user.studentId, universityId },
        include: {
          program: { include: { department: true } },
          section: true,
          user: { select: { name: true, email: true } },
          attendances: { select: { status: true } },
          feeInvoices: true,
          hallTickets: { orderBy: { issuedAt: "desc" }, take: 1 },
          hostelAllotments: { where: { isActive: true }, include: { room: { include: { block: true } } } },
          bookLoans: { where: { status: { in: ["ISSUED", "OVERDUE"] } }, include: { book: true } },
        },
      })
    : null;

  const notices = await prisma.announcement.findMany({
    where: { OR: [{ universityId }, { universityId: null }] },
    orderBy: [{ isPinned: "desc" }, { createdAt: "desc" }],
    take: 3,
  });

  if (!student) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Student Profile Pending</CardTitle>
          <CardDescription>Contact your University Admissions Office to complete profile linking.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const attStats = calculateAttendanceStats(student.attendances);
  const totalDue = student.feeInvoices.reduce((s, i) => s + Math.max(0, i.totalAmount - i.paidAmount), 0);
  const hallTicket = student.hallTickets[0];

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs">
          <Eye className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          <span>
            <strong>{university.shortName}:</strong> Guardian{" "}
            <span className="font-semibold">{student.guardianName}</span> ({student.guardianRelation}) • Parent Access Code:{" "}
            <span className="font-mono font-semibold">{student.parentAccessCode}</span>
          </span>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href={`/students/${student.id}`}>Digital ID &amp; Photo</Link>
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3.5">
          {student.photoUrl ? (
            <img
              src={student.photoUrl}
              alt={student.user.name}
              className="h-14 w-14 rounded-2xl border border-border object-cover shadow-xs"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary font-bold">
              {student.user.name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Welcome, {student.user.name}</h1>
            <p className="text-sm font-mono text-muted-foreground">
              {student.enrollmentNo} • {student.program.name} ({student.program.department.code}) • Sem{" "}
              {student.currentSemester} Sec {student.section.name}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {totalDue > 0 && (
            <Button asChild size="sm">
              <Link href="/fees">
                <CreditCard className="h-4 w-4 mr-1.5" /> Pay Dues ({formatCurrency(totalDue)})
              </Link>
            </Button>
          )}
          <Button asChild size="sm" variant="outline">
            <Link href="/placements">
              <Briefcase className="h-4 w-4 mr-1.5" /> Placement Drives
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <p className="text-xs text-muted-foreground">Cumulative CGPA</p>
            <p className="text-2xl font-bold font-mono text-primary mt-1">{student.cgpa.toFixed(2)}</p>
            <p className="text-xs text-muted-foreground mt-1">Active Backlogs: {student.activeBacklogs}</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Attendance ({university.minAttendancePct}%)</p>
              <Badge variant={attStats.percentage < university.minAttendancePct && attStats.total > 0 ? "destructive" : "success"}>
                {attStats.percentage < university.minAttendancePct && attStats.total > 0 ? "SHORTAGE" : "ELIGIBLE"}
              </Badge>
            </div>
            <p className="text-2xl font-bold font-mono mt-1">{attStats.percentage}%</p>
            <p className="text-xs text-muted-foreground mt-1">{attStats.total} lectures recorded</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <p className="text-xs text-muted-foreground">Pending Fee Balance</p>
            <p className="text-2xl font-bold font-mono mt-1">{formatCurrency(totalDue)}</p>
            <p className="text-xs text-muted-foreground mt-1">
              {totalDue === 0 ? "All semester dues cleared" : "Fee payment pending"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Exam Hall Ticket</p>
              <Badge variant={hallTicket?.isEligible ? "success" : "secondary"}>
                {hallTicket ? (hallTicket.isEligible ? "UNLOCKED" : "LOCKED") : "NOT ISSUED"}
              </Badge>
            </div>
            <p className="text-sm font-mono font-semibold mt-2 truncate">{hallTicket?.ticketNumber ?? "Pending"}</p>
            <p className="text-xs text-muted-foreground mt-1 truncate">
              {hallTicket?.blockReason ?? "Issued by Exam Cell"}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Megaphone className="h-4 w-4 text-primary" /> University Circulars
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {notices.length === 0 ? (
              <p className="text-xs text-muted-foreground">No announcements posted yet.</p>
            ) : (
              notices.map((n) => (
                <div key={n.id} className="rounded-lg border border-border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-sm">{n.title}</p>
                    <Badge variant={n.priority === "URGENT" ? "destructive" : "secondary"}>{n.priority}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{n.content}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-600" /> Campus Status
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Hostel Allotment</p>
              <p className="font-semibold mt-0.5">
                {student.hostelAllotments[0]
                  ? `${student.hostelAllotments[0].room.block.name} • Room ${student.hostelAllotments[0].room.roomNumber}`
                  : "Day Scholar"}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Library Active Loans</p>
              <p className="font-semibold mt-0.5">{student.bookLoans.length} book(s) issued</p>
            </div>
            <div className="flex gap-2">
              <Button asChild size="sm" variant="outline" className="flex-1">
                <Link href="/certificates"><FileBadge2 className="h-3.5 w-3.5 mr-1" /> Certificates</Link>
              </Button>
              <Button asChild size="sm" variant="outline" className="flex-1">
                <Link href="/library"><Library className="h-3.5 w-3.5 mr-1" /> Library</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
