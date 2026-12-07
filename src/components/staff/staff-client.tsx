"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Banknote, CalendarCheck2, UserCheck, UserPlus } from "lucide-react";
import { AttendanceStatus, Role } from "@prisma/client";
import {
  createStaffProfileAction,
  generateStaffSalaryAction,
  markStaffAttendanceAction,
} from "@/actions/staff";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const STAFF_ROLES: Role[] = [
  "HR_MANAGER",
  "RECEPTIONIST",
  "ADMISSION_OFFICER",
  "FINANCE_OFFICER",
  "EXAM_CONTROLLER",
  "LIBRARIAN",
  "HOSTEL_WARDEN",
  "TRANSPORT_MANAGER",
  "PLACEMENT_OFFICER",
];

export function StaffClient({
  staff,
  attendances,
  salaries,
}: {
  staff: {
    id: string;
    name: string;
    email: string;
    role: Role;
    employeeId: string;
    departmentName: string;
    designation: string;
    staffCategory: string;
    phone: string;
    basicSalary: number;
    status: string;
  }[];
  attendances: {
    id: string;
    staffName: string;
    date: string;
    status: AttendanceStatus;
    remarks: string | null;
  }[];
  salaries: {
    id: string;
    staffName: string;
    monthLabel: string;
    basicPay: number;
    allowances: number;
    deductions: number;
    netSalary: number;
    status: string;
  }[];
}) {
  const router = useRouter();
  const [newStaff, setNewStaff] = React.useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    role: Role.RECEPTIONIST as Role,
    employeeId: "",
    departmentName: "Administration",
    designation: "Executive",
    staffCategory: "ADMIN",
    basicSalary: 45000,
  });

  const [attForm, setAttForm] = React.useState({
    staffId: staff[0]?.id ?? "",
    date: new Date().toISOString().slice(0, 10),
    status: AttendanceStatus.PRESENT as AttendanceStatus,
    remarks: "",
  });

  const [salForm, setSalForm] = React.useState({
    staffId: staff[0]?.id ?? "",
    monthLabel: new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" }),
    allowances: 5000,
    deductions: 1500,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <UserCheck className="h-6 w-6 text-primary" /> HR, Non-Teaching Staff &amp; Payroll
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage administrative staff profiles, attendance tracking, and monthly payroll records
        </p>
      </div>

      <Tabs defaultValue="directory">
        <TabsList>
          <TabsTrigger value="directory">Staff Directory ({staff.length})</TabsTrigger>
          <TabsTrigger value="add">Onboard Staff</TabsTrigger>
          <TabsTrigger value="attendance">Attendance ({attendances.length})</TabsTrigger>
          <TabsTrigger value="payroll">Payroll ({salaries.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="directory" className="mt-4">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left">Employee ID</th>
                    <th className="px-4 py-3 text-left">Name &amp; Email</th>
                    <th className="px-4 py-3 text-left">Role / Dept</th>
                    <th className="px-4 py-3 text-right">Basic Salary</th>
                    <th className="px-4 py-3 text-left">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {staff.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                        No non-teaching staff onboarded yet.
                      </td>
                    </tr>
                  ) : (
                    staff.map((s) => (
                      <tr key={s.id}>
                        <td className="px-4 py-3 font-mono font-semibold">{s.employeeId}</td>
                        <td className="px-4 py-3">
                          <span className="font-medium">{s.name}</span>
                          <span className="block text-xs text-muted-foreground">{s.email}</span>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <Badge variant="outline" className="mr-1.5">{s.role}</Badge>
                          {s.departmentName} • {s.designation}
                        </td>
                        <td className="px-4 py-3 text-right font-mono">{formatCurrency(s.basicSalary)}</td>
                        <td className="px-4 py-3">
                          <Badge variant={s.status === "ACTIVE" ? "success" : "secondary"}>{s.status}</Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="add" className="mt-4">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-primary" /> Onboard University Staff Member
              </CardTitle>
              <CardDescription>Creates a scoped User + StaffProfile in a single database transaction</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await createStaffProfileAction(newStaff);
                    toast.success("Staff member onboarded!");
                    router.refresh();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Failed");
                  }
                }}
                className="grid gap-3 sm:grid-cols-2"
              >
                <div><Label>Full Name</Label><Input required value={newStaff.name} onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })} /></div>
                <div><Label>Email</Label><Input type="email" required value={newStaff.email} onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })} /></div>
                <div><Label>Phone</Label><Input required value={newStaff.phone} onChange={(e) => setNewStaff({ ...newStaff, phone: e.target.value })} /></div>
                <div><Label>Employee ID</Label><Input required className="font-mono uppercase" value={newStaff.employeeId} onChange={(e) => setNewStaff({ ...newStaff, employeeId: e.target.value.toUpperCase() })} placeholder="STF-001" /></div>
                <div>
                  <Label>System Role</Label>
                  <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={newStaff.role} onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value as Role })}>
                    {STAFF_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div><Label>Department / Office</Label><Input required value={newStaff.departmentName} onChange={(e) => setNewStaff({ ...newStaff, departmentName: e.target.value })} /></div>
                <div><Label>Designation</Label><Input required value={newStaff.designation} onChange={(e) => setNewStaff({ ...newStaff, designation: e.target.value })} /></div>
                <div><Label>Monthly Basic Pay (INR)</Label><Input type="number" required value={newStaff.basicSalary} onChange={(e) => setNewStaff({ ...newStaff, basicSalary: Number(e.target.value) })} /></div>
                <div className="sm:col-span-2"><Label>Strong Password</Label><Input type="password" required value={newStaff.password} onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })} /></div>
                <div className="sm:col-span-2"><Button type="submit">Create Staff Account</Button></div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="attendance" className="mt-4 grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><CalendarCheck2 className="h-4 w-4 text-primary" /> Mark Staff Attendance</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await markStaffAttendanceAction(attForm);
                  toast.success("Staff attendance saved.");
                  router.refresh();
                }}
                className="space-y-3"
              >
                <div>
                  <Label>Staff Member</Label>
                  <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" required value={attForm.staffId} onChange={(e) => setAttForm({ ...attForm, staffId: e.target.value })}>
                    <option value="">-- Select Staff --</option>
                    {staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.employeeId})</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Date</Label><Input type="date" required value={attForm.date} onChange={(e) => setAttForm({ ...attForm, date: e.target.value })} /></div>
                  <div>
                    <Label>Status</Label>
                    <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={attForm.status} onChange={(e) => setAttForm({ ...attForm, status: e.target.value as AttendanceStatus })}>
                      {Object.values(AttendanceStatus).map((st) => <option key={st} value={st}>{st}</option>)}
                    </select>
                  </div>
                </div>
                <div><Label>Remarks</Label><Input value={attForm.remarks} onChange={(e) => setAttForm({ ...attForm, remarks: e.target.value })} /></div>
                <Button type="submit" disabled={!attForm.staffId}>Save Attendance</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Recent Attendance Logs</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {attendances.map((a) => (
                <div key={a.id} className="flex justify-between items-center rounded-lg border border-border p-2.5">
                  <span><strong>{a.staffName}</strong> • {formatDate(a.date)}</span>
                  <Badge variant={a.status === "PRESENT" ? "success" : "warning"}>{a.status}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payroll" className="mt-4 grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><Banknote className="h-4 w-4 text-primary" /> Generate Monthly Payroll</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await generateStaffSalaryAction(salForm);
                  toast.success("Payroll record saved.");
                  router.refresh();
                }}
                className="space-y-3"
              >
                <div>
                  <Label>Staff Member</Label>
                  <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" required value={salForm.staffId} onChange={(e) => setSalForm({ ...salForm, staffId: e.target.value })}>
                    <option value="">-- Select Staff --</option>
                    {staff.map((s) => <option key={s.id} value={s.id}>{s.name} ({formatCurrency(s.basicSalary)})</option>)}
                  </select>
                </div>
                <div><Label>Month Label</Label><Input required value={salForm.monthLabel} onChange={(e) => setSalForm({ ...salForm, monthLabel: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div><Label>Allowances (INR)</Label><Input type="number" value={salForm.allowances} onChange={(e) => setSalForm({ ...salForm, allowances: Number(e.target.value) })} /></div>
                  <div><Label>Deductions (INR)</Label><Input type="number" value={salForm.deductions} onChange={(e) => setSalForm({ ...salForm, deductions: Number(e.target.value) })} /></div>
                </div>
                <Button type="submit" disabled={!salForm.staffId}>Disburse Salary</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Recent Salary Disbursements</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {salaries.map((sal) => (
                <div key={sal.id} className="flex justify-between items-center rounded-lg border border-border p-2.5">
                  <div>
                    <p className="font-semibold text-sm">{sal.staffName}</p>
                    <p className="text-muted-foreground">{sal.monthLabel}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono font-bold text-emerald-600">{formatCurrency(sal.netSalary)}</p>
                    <Badge variant="outline">{sal.status}</Badge>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
