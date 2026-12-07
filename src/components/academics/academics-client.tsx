"use client";

import * as React from "react";
import { toast } from "sonner";
import { BookOpen, Building2, CalendarCheck2, Plus, Users } from "lucide-react";
import { CourseType, LeaveStatus } from "@prisma/client";
import {
  createAcademicEventAction,
  createCourseAction,
  createDepartmentAction,
  createLessonPlanAction,
  reviewFacultyLeaveAction,
  submitFacultyLeaveAction,
  toggleLessonPlanStatusAction,
} from "@/actions/academics";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface AcademicsData {
  schools: { id: string; name: string; code: string; deanName: string }[];
  departments: { id: string; name: string; code: string; hodName: string | null; schoolName: string }[];
  programs: { id: string; name: string; code: string; degreeLevel: string; totalCreditsRequired: number }[];
  courses: {
    id: string;
    code: string;
    title: string;
    courseType: CourseType;
    ltp: string;
    credits: number;
    semesterNumber: number;
    departmentCode: string;
  }[];
  faculty: {
    id: string;
    name: string;
    employeeId: string;
    designation: string;
    departmentCode: string;
    assignedOfferings: number;
    weeklySlots: number;
    maxWeeklyHours: number;
  }[];
  leaves: {
    id: string;
    facultyName: string;
    leaveType: string;
    startDate: string;
    endDate: string;
    reason: string;
    status: LeaveStatus;
  }[];
  events: { id: string; title: string; eventType: string; startDate: string; endDate: string; description: string | null }[];
  lessonPlans: { id: string; courseCode: string; unitNumber: number; topicTitle: string; plannedDate: string; status: string }[];
  offerings: { id: string; label: string }[];
  salaries: { id: string; facultyName: string; monthLabel: string; basicPay: number; allowances: number; deductions: number; netSalary: number; status: string }[];
}

export function AcademicsClient({
  data,
  isAdmin,
  isFaculty,
}: {
  data: AcademicsData;
  isAdmin: boolean;
  isFaculty: boolean;
}) {
  const [courseOpen, setCourseOpen] = React.useState(false);
  const [deptOpen, setDeptOpen] = React.useState(false);
  const [leaveOpen, setLeaveOpen] = React.useState(false);

  const [courseForm, setCourseForm] = React.useState({
    departmentId: data.departments[0]?.id ?? "",
    programId: data.programs[0]?.id ?? "",
    semesterNumber: 3,
    code: "",
    title: "",
    courseType: CourseType.CORE as CourseType,
    lectureHours: 3,
    tutorialHours: 1,
    practicalHours: 0,
    credits: 4,
    syllabusSummary: "",
  });

  const [deptForm, setDeptForm] = React.useState({
    facultySchoolId: data.schools[0]?.id ?? "",
    name: "",
    code: "",
    hodName: "",
    description: "",
  });

  const [leaveForm, setLeaveForm] = React.useState({
    leaveType: "ACADEMIC_DUTY",
    startDate: "2026-12-05",
    endDate: "2026-12-06",
    reason: "",
  });

  const [evForm, setEvForm] = React.useState({
    title: "",
    eventType: "WORKSHOP",
    startDate: "2027-01-10",
    endDate: "2027-01-11",
    description: "",
  });

  const [lpForm, setLpForm] = React.useState({
    courseOfferingId: data.offerings[0]?.id ?? "",
    unitNumber: 4,
    topicTitle: "",
    plannedDate: "2026-12-10",
  });

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createCourseAction(courseForm);
      toast.success("Credit course added to university curriculum.");
      setCourseOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create course");
    }
  };

  const handleCreateDept = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createDepartmentAction(deptForm);
      toast.success("Department created.");
      setDeptOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create department");
    }
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await submitFacultyLeaveAction(leaveForm);
      toast.success("Leave request submitted for Registrar review.");
      setLeaveOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit leave");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">University Hierarchy & L-T-P Curriculum</h1>
          <p className="text-sm text-muted-foreground">
            Schools &rarr; Departments &rarr; Programs &rarr; Credit Courses (L-T-P) &amp; Faculty Workload
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <Dialog open={deptOpen} onOpenChange={setDeptOpen}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline"><Building2 className="h-4 w-4 mr-1.5" /> Add Department</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Create Academic Department</DialogTitle></DialogHeader>
                <form onSubmit={handleCreateDept} className="space-y-3">
                  <div>
                    <Label>Faculty / School</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={deptForm.facultySchoolId} onChange={(e) => setDeptForm({ ...deptForm, facultySchoolId: e.target.value })}>
                      {data.schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label>Dept Name</Label><Input required value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} placeholder="Mechanical Engineering" /></div>
                    <div><Label>Code</Label><Input required value={deptForm.code} onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })} placeholder="MECH" /></div>
                  </div>
                  <div><Label>HOD Name</Label><Input value={deptForm.hodName} onChange={(e) => setDeptForm({ ...deptForm, hodName: e.target.value })} placeholder="Prof. Dr. R. Rao" /></div>
                  <Button type="submit" className="w-full">Save Department</Button>
                </form>
              </DialogContent>
            </Dialog>
          )}

          <Dialog open={courseOpen} onOpenChange={setCourseOpen}>
            <DialogTrigger asChild>
              <Button size="sm"><Plus className="h-4 w-4 mr-1.5" /> Add Credit Course</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Create L-T-P Credit Course</DialogTitle></DialogHeader>
              <form onSubmit={handleCreateCourse} className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label>Department</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={courseForm.departmentId} onChange={(e) => setCourseForm({ ...courseForm, departmentId: e.target.value })}>
                      {data.departments.map((d) => <option key={d.id} value={d.id}>{d.code}</option>)}
                    </select>
                  </div>
                  <div>
                    <Label>Program</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={courseForm.programId} onChange={(e) => setCourseForm({ ...courseForm, programId: e.target.value })}>
                      {data.programs.map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div><Label>Course Code</Label><Input required value={courseForm.code} onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })} placeholder="CS405" /></div>
                  <div>
                    <Label>Course Type</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={courseForm.courseType} onChange={(e) => setCourseForm({ ...courseForm, courseType: e.target.value as CourseType })}>
                      <option value="CORE">CORE</option>
                      <option value="ELECTIVE">ELECTIVE</option>
                      <option value="LAB">LAB</option>
                    </select>
                  </div>
                </div>
                <div><Label>Course Title</Label><Input required value={courseForm.title} onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })} placeholder="Compiler Design" /></div>
                <div className="grid grid-cols-4 gap-2">
                  <div><Label>L</Label><Input type="number" value={courseForm.lectureHours} onChange={(e) => setCourseForm({ ...courseForm, lectureHours: Number(e.target.value) })} /></div>
                  <div><Label>T</Label><Input type="number" value={courseForm.tutorialHours} onChange={(e) => setCourseForm({ ...courseForm, tutorialHours: Number(e.target.value) })} /></div>
                  <div><Label>P</Label><Input type="number" value={courseForm.practicalHours} onChange={(e) => setCourseForm({ ...courseForm, practicalHours: Number(e.target.value) })} /></div>
                  <div><Label>Credits</Label><Input type="number" value={courseForm.credits} onChange={(e) => setCourseForm({ ...courseForm, credits: Number(e.target.value) })} /></div>
                </div>
                <Button type="submit" className="w-full">Publish Course</Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Tabs defaultValue="courses">
        <TabsList>
          <TabsTrigger value="courses">Credit Courses ({data.courses.length})</TabsTrigger>
          <TabsTrigger value="calendar">Calendar &amp; Lesson Plans</TabsTrigger>
          <TabsTrigger value="hierarchy">Schools &amp; Departments</TabsTrigger>
          <TabsTrigger value="workload">Faculty, Leaves &amp; Payroll</TabsTrigger>
        </TabsList>

        <TabsContent value="courses" className="mt-4">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left">Code</th>
                    <th className="px-4 py-3 text-left">Title</th>
                    <th className="px-4 py-3 text-left">Dept / Sem</th>
                    <th className="px-4 py-3 text-left">Type</th>
                    <th className="px-4 py-3 text-right">L-T-P</th>
                    <th className="px-4 py-3 text-right">Credits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.courses.map((c) => (
                    <tr key={c.id}>
                      <td className="px-4 py-3 font-mono font-semibold text-primary">{c.code}</td>
                      <td className="px-4 py-3 font-medium">{c.title}</td>
                      <td className="px-4 py-3 font-mono text-xs">{c.departmentCode} • Sem {c.semesterNumber}</td>
                      <td className="px-4 py-3"><Badge variant={c.courseType === "CORE" ? "info" : c.courseType === "LAB" ? "warning" : "secondary"}>{c.courseType}</Badge></td>
                      <td className="px-4 py-3 text-right font-mono">{c.ltp}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold">{c.credits}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="hierarchy" className="mt-4 grid gap-4 md:grid-cols-3">
          {data.departments.map((d) => (
            <Card key={d.id}>
              <CardHeader>
                <div className="flex justify-between items-center">
                  <Badge variant="info" className="font-mono">{d.code}</Badge>
                  <BookOpen className="h-4 w-4 text-muted-foreground" />
                </div>
                <CardTitle className="text-base mt-2">{d.name}</CardTitle>
                <CardDescription>{d.schoolName}</CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                HOD: <span className="font-semibold text-foreground">{d.hodName || "TBA"}</span>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="workload" className="mt-4 space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {data.faculty.map((f) => (
              <Card key={f.id}>
                <CardContent className="p-4 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-sm">{f.name}</p>
                    <p className="text-xs text-muted-foreground">{f.designation} • {f.departmentCode}</p>
                    <p className="text-xs font-mono text-muted-foreground mt-1">{f.employeeId}</p>
                  </div>
                  <div className="text-right">
                    <Badge variant="secondary" className="font-mono">
                      <Users className="h-3 w-3 mr-1" /> {f.assignedOfferings} Courses
                    </Badge>
                    <p className="text-xs font-mono text-muted-foreground mt-1">
                      Load: {f.weeklySlots}/{f.maxWeeklyHours} hrs/wk
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <CalendarCheck2 className="h-4 w-4 text-primary" /> Faculty Leave Requests
                </CardTitle>
              </div>
              {isFaculty && (
                <Dialog open={leaveOpen} onOpenChange={setLeaveOpen}>
                  <DialogTrigger asChild>
                    <Button size="sm" variant="outline">Apply Leave</Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader><DialogTitle>Submit Faculty Leave</DialogTitle></DialogHeader>
                    <form onSubmit={handleSubmitLeave} className="space-y-3">
                      <div>
                        <Label>Leave Type</Label>
                        <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={leaveForm.leaveType} onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value })}>
                          <option value="ACADEMIC_DUTY">Academic / Conference Duty</option>
                          <option value="CASUAL">Casual Leave</option>
                          <option value="MEDICAL">Medical Leave</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div><Label>Start</Label><Input type="date" value={leaveForm.startDate} onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })} /></div>
                        <div><Label>End</Label><Input type="date" value={leaveForm.endDate} onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })} /></div>
                      </div>
                      <div><Label>Reason</Label><Input required value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} /></div>
                      <Button type="submit" className="w-full">Submit Leave</Button>
                    </form>
                  </DialogContent>
                </Dialog>
              )}
            </CardHeader>
            <CardContent className="space-y-2">
              {data.leaves.length === 0 ? (
                <p className="text-sm text-muted-foreground">No pending faculty leaves.</p>
              ) : (
                data.leaves.map((l) => (
                  <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs">
                    <div>
                      <span className="font-semibold">{l.facultyName}</span> • <span className="font-mono">{l.leaveType}</span>
                      <p className="text-muted-foreground">{formatDate(l.startDate)} to {formatDate(l.endDate)} — {l.reason}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={l.status === "APPROVED" ? "success" : l.status === "REJECTED" ? "destructive" : "warning"}>{l.status}</Badge>
                      {isAdmin && l.status === "PENDING" && (
                        <Button size="sm" variant="outline" onClick={() => reviewFacultyLeaveAction(l.id, LeaveStatus.APPROVED).then(() => toast.success("Approved"))}>
                          Approve
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Faculty Payroll Ledger</CardTitle></CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Faculty</th>
                    <th className="px-4 py-2.5 text-left">Month</th>
                    <th className="px-4 py-2.5 text-right">Basic</th>
                    <th className="px-4 py-2.5 text-right">Allowances</th>
                    <th className="px-4 py-2.5 text-right">Deductions</th>
                    <th className="px-4 py-2.5 text-right">Net Pay</th>
                    <th className="px-4 py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.salaries.map((s) => (
                    <tr key={s.id}>
                      <td className="px-4 py-2.5 font-medium">{s.facultyName}</td>
                      <td className="px-4 py-2.5 font-mono">{s.monthLabel}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatCurrency(s.basicPay)}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatCurrency(s.allowances)}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatCurrency(s.deductions)}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold text-emerald-600">{formatCurrency(s.netSalary)}</td>
                      <td className="px-4 py-2.5 text-right"><Badge variant="success">{s.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="calendar" className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-base">Academic Calendar</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await createAcademicEventAction(evForm);
                  toast.success("Calendar event added.");
                  setEvForm({ ...evForm, title: "" });
                }}
                className="grid gap-2 sm:grid-cols-3 border-b border-border pb-3"
              >
                <Input required placeholder="Event title" value={evForm.title} onChange={(e) => setEvForm({ ...evForm, title: e.target.value })} />
                <Input type="date" value={evForm.startDate} onChange={(e) => setEvForm({ ...evForm, startDate: e.target.value, endDate: e.target.value })} />
                <Button type="submit" size="sm">Add Event</Button>
              </form>
              {data.events.map((ev) => (
                <div key={ev.id} className="rounded-lg border border-border p-3 text-xs flex justify-between items-center">
                  <div>
                    <p className="font-semibold text-sm">{ev.title}</p>
                    <p className="text-muted-foreground">{formatDate(ev.startDate)} – {formatDate(ev.endDate)}</p>
                  </div>
                  <Badge variant="info" className="font-mono">{ev.eventType}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Syllabus Lesson Plans</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await createLessonPlanAction(lpForm);
                  toast.success("Lesson plan unit added.");
                  setLpForm({ ...lpForm, topicTitle: "" });
                }}
                className="grid gap-2 sm:grid-cols-3 border-b border-border pb-3"
              >
                <select className="h-9 rounded-md border border-input bg-background px-2 text-xs" value={lpForm.courseOfferingId} onChange={(e) => setLpForm({ ...lpForm, courseOfferingId: e.target.value })}>
                  {data.offerings.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
                <Input required placeholder="Topic title" value={lpForm.topicTitle} onChange={(e) => setLpForm({ ...lpForm, topicTitle: e.target.value })} />
                <Button type="submit" size="sm">Add Unit</Button>
              </form>
              {data.lessonPlans.map((lp) => (
                <div key={lp.id} className="rounded-lg border border-border p-3 text-xs flex justify-between items-center gap-2">
                  <div>
                    <span className="font-mono font-semibold text-primary mr-1.5">{lp.courseCode} Unit {lp.unitNumber}</span>
                    <span className="font-medium">{lp.topicTitle}</span>
                    <p className="text-muted-foreground">Planned: {formatDate(lp.plannedDate)}</p>
                  </div>
                  <Button
                    size="sm"
                    variant={lp.status === "COMPLETED" ? "default" : "outline"}
                    onClick={() =>
                      toggleLessonPlanStatusAction(lp.id, lp.status === "COMPLETED" ? "IN_PROGRESS" : "COMPLETED")
                        .then(() => toast.success("Lesson progress updated"))
                    }
                  >
                    {lp.status}
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
