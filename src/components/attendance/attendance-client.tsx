"use client";

import * as React from "react";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, ClipboardCheck, Download, ShieldAlert, UserCheck } from "lucide-react";
import { AttendanceStatus, LeaveStatus } from "@prisma/client";
import {
  markFacultyAttendanceAction,
  markLectureAttendanceAction,
  requestAttendanceCorrectionAction,
  requestMedicalCondonationAction,
  reviewAttendanceCorrectionAction,
  reviewMedicalCondonationAction,
} from "@/actions/attendance";
import { exportRowsToCsv, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface OfferingRoster {
  id: string;
  label: string;
  students: {
    id: string;
    name: string;
    enrollmentNo: string;
    photoUrl?: string | null;
    attendancePct: number;
    isShortage: boolean;
  }[];
}

export interface StudentSubjectAttendance {
  courseOfferingId: string;
  code: string;
  title: string;
  total: number;
  attended: number;
  absent: number;
  percentage: number;
  isShortage: boolean;
}

export interface CondonationItem {
  id: string;
  studentName: string;
  enrollmentNo: string;
  courseCode: string;
  fromDate: string;
  toDate: string;
  lecturesMissed: number;
  reason: string;
  status: LeaveStatus;
}

export function AttendanceClient({
  role,
  offerings,
  studentSummary,
  condonations,
  corrections,
  facultyList,
  facultyAttendances,
}: {
  role: string;
  offerings: OfferingRoster[];
  studentSummary: StudentSubjectAttendance[];
  condonations: CondonationItem[];
  corrections: {
    id: string;
    studentName: string;
    enrollmentNo: string;
    courseCode: string;
    date: string;
    requestedStatus: AttendanceStatus;
    reason: string;
    status: LeaveStatus;
  }[];
  facultyList: { id: string; name: string; departmentCode: string }[];
  facultyAttendances: { id: string; facultyName: string; date: string; status: AttendanceStatus; remarks: string | null }[];
}) {
  const isStaff = ["SUPER_ADMIN", "COLLEGE_ADMIN", "PRINCIPAL", "DEPARTMENT_HEAD", "FACULTY"].includes(role);
  const [facId, setFacId] = React.useState(facultyList[0]?.id ?? "");
  const [facDate, setFacDate] = React.useState(() => new Date().toISOString().slice(0, 10));
  const [facStatus, setFacStatus] = React.useState<AttendanceStatus>(AttendanceStatus.PRESENT);
  const [corrForm, setCorrForm] = React.useState({
    courseOfferingId: studentSummary[0]?.courseOfferingId ?? "",
    date: new Date().toISOString().slice(0, 10),
    requestedStatus: AttendanceStatus.PRESENT as AttendanceStatus,
    reason: "",
  });
  const [selectedOfferingId, setSelectedOfferingId] = React.useState(offerings[0]?.id ?? "");
  const [date, setDate] = React.useState("2026-12-01");
  const [slotTime, setSlotTime] = React.useState("09:00-10:00");
  const [topicCovered, setTopicCovered] = React.useState("Unit 4: Graph Algorithms");
  const [saving, setSaving] = React.useState(false);

  const selectedOffering = offerings.find((o) => o.id === selectedOfferingId) ?? offerings[0];
  const [statuses, setStatuses] = React.useState<Record<string, AttendanceStatus>>(() => {
    const init: Record<string, AttendanceStatus> = {};
    for (const s of selectedOffering?.students ?? []) {
      init[s.id] = AttendanceStatus.PRESENT;
    }
    return init;
  });

  const handleSelectOffering = (nextId: string) => {
    setSelectedOfferingId(nextId);
    const nextOff = offerings.find((o) => o.id === nextId);
    const init: Record<string, AttendanceStatus> = {};
    for (const s of nextOff?.students ?? []) {
      init[s.id] = AttendanceStatus.PRESENT;
    }
    setStatuses(init);
  };

  const [condForm, setCondForm] = React.useState({
    courseOfferingId: studentSummary[0]?.courseOfferingId ?? "",
    fromDate: "2026-11-16",
    toDate: "2026-11-18",
    lecturesMissed: 2,
    reason: "",
  });

  const handleSaveRoster = async () => {
    if (!selectedOffering) return;
    setSaving(true);
    try {
      const records = selectedOffering.students.map((s) => ({
        studentId: s.id,
        status: statuses[s.id] ?? AttendanceStatus.PRESENT,
      }));
      await markLectureAttendanceAction({
        courseOfferingId: selectedOffering.id,
        date,
        slotTime,
        topicCovered,
        records,
      });
      const absentCount = records.filter((r) => r.status === "ABSENT").length;
      toast.success(
        `Saved attendance for ${records.length} students.${absentCount > 0 ? ` Triggered ${absentCount} WhatsApp/Email absence alert(s).` : ""}`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save attendance");
    } finally {
      setSaving(false);
    }
  };

  const handleRequestCondonation = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await requestMedicalCondonationAction(condForm);
      toast.success("Medical leave condonation request submitted.");
      setCondForm({ ...condForm, reason: "" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to submit condonation");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Attendance, Faculty Presence &amp; 75% Engine</h1>
          <p className="text-sm text-muted-foreground">
            Slot-wise attendance capture, correction requests, automated WhatsApp/Email alerts &amp; PDF/CSV reports
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild size="sm" variant="outline">
            <a href="/api/pdf/attendance" target="_blank" rel="noreferrer">
              <Download className="h-4 w-4 mr-1.5" /> Export PDF
            </a>
          </Button>
          {isStaff && selectedOffering && (
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                exportRowsToCsv(
                  "university-attendance.csv",
                  ["EnrollmentNo", "Student", "AttendancePct", "Risk"],
                  selectedOffering.students.map((s) => [s.enrollmentNo, s.name, s.attendancePct, s.isShortage ? "RISK" : "OK"])
                )
              }
            >
              Export CSV
            </Button>
          )}
        </div>
      </div>

      <Tabs defaultValue={isStaff ? "roster" : "tracker"}>
        <TabsList>
          {isStaff && <TabsTrigger value="roster">Mark Lecture Roster</TabsTrigger>}
          {!isStaff && <TabsTrigger value="tracker">My 75% Eligibility Tracker</TabsTrigger>}
          <TabsTrigger value="condonation">Medical Condonation ({condonations.length})</TabsTrigger>
          <TabsTrigger value="corrections">Corrections ({corrections.length})</TabsTrigger>
          {isStaff && <TabsTrigger value="faculty">Faculty Attendance ({facultyAttendances.length})</TabsTrigger>}
        </TabsList>

        {isStaff && selectedOffering && (
          <TabsContent value="roster" className="mt-4 space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Lecture Session Details</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-4">
                <div className="sm:col-span-2">
                  <Label>Course &amp; Section</Label>
                  <select
                    className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                    value={selectedOfferingId}
                    onChange={(e) => handleSelectOffering(e.target.value)}
                  >
                    {offerings.map((o) => (
                      <option key={o.id} value={o.id}>{o.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Lecture Date</Label>
                  <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </div>
                <div>
                  <Label>Slot Time</Label>
                  <Input value={slotTime} onChange={(e) => setSlotTime(e.target.value)} />
                </div>
                <div className="sm:col-span-3">
                  <Label>Topic Covered</Label>
                  <Input value={topicCovered} onChange={(e) => setTopicCovered(e.target.value)} />
                </div>
                <div className="flex items-end">
                  <Button onClick={handleSaveRoster} disabled={saving} className="w-full">
                    <ClipboardCheck className="h-4 w-4 mr-1.5" />
                    {saving ? "Saving..." : "Submit Roster"}
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 text-left">Enrollment No</th>
                      <th className="px-4 py-3 text-left">Student</th>
                      <th className="px-4 py-3 text-left">Cumulative %</th>
                      <th className="px-4 py-3 text-right">Mark Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {selectedOffering.students.map((st) => (
                      <tr key={st.id}>
                        <td className="px-4 py-3 font-mono text-xs font-semibold">{st.enrollmentNo}</td>
                        <td className="px-4 py-3 font-medium">
                          <div className="flex items-center gap-2.5">
                            {st.photoUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={st.photoUrl}
                                alt={st.name}
                                className="h-7 w-7 rounded-full object-cover border border-border shrink-0"
                              />
                            ) : (
                              <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary shrink-0">
                                {st.name.slice(0, 2).toUpperCase()}
                              </span>
                            )}
                            <span>{st.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={st.isShortage ? "destructive" : "success"} className="font-mono text-xs">
                            {st.attendancePct}% {st.isShortage ? "• RISK" : ""}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex gap-1">
                            {(["PRESENT", "ABSENT", "LATE", "ON_DUTY"] as AttendanceStatus[]).map((mode) => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => setStatuses({ ...statuses, [st.id]: mode })}
                                className={`px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer transition-colors ${statuses[st.id] === mode
                                  ? mode === "ABSENT"
                                    ? "bg-destructive text-white border-destructive"
                                    : mode === "PRESENT"
                                      ? "bg-emerald-600 text-white border-emerald-600"
                                      : "bg-amber-500 text-white border-amber-500"
                                  : "bg-background border-border text-muted-foreground hover:bg-muted"
                                  }`}
                              >
                                {mode === "ON_DUTY" ? "OD" : mode.slice(0, 1)}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {!isStaff && (
          <TabsContent value="tracker" className="mt-4 grid gap-4 md:grid-cols-2">
            {studentSummary.map((sub) => (
              <Card key={sub.courseOfferingId} className={sub.isShortage ? "border-destructive/50" : ""}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <Badge variant="info" className="font-mono">{sub.code}</Badge>
                    <Badge variant={sub.isShortage ? "destructive" : "success"} className="gap-1">
                      {sub.isShortage ? <AlertTriangle className="h-3 w-3" /> : <CheckCircle2 className="h-3 w-3" />}
                      {sub.isShortage ? "DETENTION RISK (<75%)" : "ELIGIBLE"}
                    </Badge>
                  </div>
                  <CardTitle className="text-base mt-2">{sub.title}</CardTitle>
                  <CardDescription>
                    Attended {sub.attended} / {sub.total} lectures • {sub.absent} absent
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="text-muted-foreground">Subject Attendance</span>
                    <span className="font-mono font-bold text-sm">{sub.percentage}%</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className={`h-full rounded-full ${sub.isShortage ? "bg-rose-500" : "bg-emerald-500"}`}
                      style={{ width: `${Math.min(100, sub.percentage)}%` }}
                    />
                  </div>
                </CardContent>
              </Card>
            ))}
          </TabsContent>
        )}

        <TabsContent value="condonation" className="mt-4 grid gap-4 lg:grid-cols-3">
          {!isStaff && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Request Medical Condonation</CardTitle>
                <CardDescription>Submit medical proof to excuse absences</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleRequestCondonation} className="space-y-3">
                  <div>
                    <Label>Course</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={condForm.courseOfferingId} onChange={(e) => setCondForm({ ...condForm, courseOfferingId: e.target.value })}>
                      {studentSummary.map((s) => <option key={s.courseOfferingId} value={s.courseOfferingId}>{s.code} — {s.title}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label>From</Label><Input type="date" value={condForm.fromDate} onChange={(e) => setCondForm({ ...condForm, fromDate: e.target.value })} /></div>
                    <div><Label>To</Label><Input type="date" value={condForm.toDate} onChange={(e) => setCondForm({ ...condForm, toDate: e.target.value })} /></div>
                  </div>
                  <div><Label>Reason</Label><Input required value={condForm.reason} onChange={(e) => setCondForm({ ...condForm, reason: e.target.value })} placeholder="Hospitalization / Dengue recovery" /></div>
                  <Button type="submit" className="w-full">Submit Request</Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card className={isStaff ? "lg:col-span-3" : "lg:col-span-2"}>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-primary" /> Condonation Applications
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {condonations.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs">
                  <div>
                    <span className="font-semibold">{c.studentName}</span> (<span className="font-mono">{c.enrollmentNo}</span>) • <span className="font-mono">{c.courseCode}</span>
                    <p className="text-muted-foreground mt-0.5">{formatDate(c.fromDate)} - {formatDate(c.toDate)} • {c.reason}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={c.status === "APPROVED" ? "success" : c.status === "REJECTED" ? "destructive" : "warning"}>{c.status}</Badge>
                    {isStaff && c.status === "PENDING" && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => reviewMedicalCondonationAction(c.id, LeaveStatus.APPROVED).then(() => toast.success("Condonation approved & attendance updated"))}>
                          Approve
                        </Button>
                        <Button size="sm" variant="destructive" onClick={() => reviewMedicalCondonationAction(c.id, LeaveStatus.REJECTED).then(() => toast.info("Rejected"))}>
                          Reject
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="corrections" className="mt-4 grid gap-4 lg:grid-cols-3">
          {!isStaff && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Request Attendance Correction</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await requestAttendanceCorrectionAction(corrForm);
                    toast.success("Correction request submitted.");
                    setCorrForm({ ...corrForm, reason: "" });
                  }}
                  className="space-y-3"
                >
                  <div>
                    <Label>Course</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={corrForm.courseOfferingId} onChange={(e) => setCorrForm({ ...corrForm, courseOfferingId: e.target.value })}>
                      {studentSummary.map((s) => <option key={s.courseOfferingId} value={s.courseOfferingId}>{s.code}</option>)}
                    </select>
                  </div>
                  <div><Label>Date</Label><Input type="date" value={corrForm.date} onChange={(e) => setCorrForm({ ...corrForm, date: e.target.value })} /></div>
                  <div><Label>Reason</Label><Input required value={corrForm.reason} onChange={(e) => setCorrForm({ ...corrForm, reason: e.target.value })} placeholder="Biometric/roster mismatch" /></div>
                  <Button type="submit" className="w-full">Submit Correction</Button>
                </form>
              </CardContent>
            </Card>
          )}
          <Card className={isStaff ? "lg:col-span-3" : "lg:col-span-2"}>
            <CardHeader><CardTitle className="text-base">Attendance Correction Queue</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {corrections.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs">
                  <div>
                    <span className="font-semibold">{c.studentName}</span> (<span className="font-mono">{c.enrollmentNo}</span>) • {c.courseCode} • {formatDate(c.date)}
                    <p className="text-muted-foreground">{c.reason}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={c.status === "APPROVED" ? "success" : c.status === "REJECTED" ? "destructive" : "warning"}>{c.status}</Badge>
                    {isStaff && c.status === "PENDING" && (
                      <Button size="sm" variant="outline" onClick={() => reviewAttendanceCorrectionAction(c.id, LeaveStatus.APPROVED).then(() => toast.success("Correction approved"))}>Approve</Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        {isStaff && (
          <TabsContent value="faculty" className="mt-4 grid gap-4 lg:grid-cols-3">
            <Card>
              <CardHeader><CardTitle className="text-base flex items-center gap-2"><UserCheck className="h-4 w-4 text-primary" /> Mark Faculty Attendance</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <Label>Faculty Member</Label>
                  <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={facId} onChange={(e) => setFacId(e.target.value)}>
                    {facultyList.map((f) => <option key={f.id} value={f.id}>{f.name} ({f.departmentCode})</option>)}
                  </select>
                </div>
                <div><Label>Date</Label><Input type="date" value={facDate} onChange={(e) => setFacDate(e.target.value)} /></div>
                <div>
                  <Label>Status</Label>
                  <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={facStatus} onChange={(e) => setFacStatus(e.target.value as AttendanceStatus)}>
                    <option value="PRESENT">PRESENT</option>
                    <option value="ON_DUTY">ON_DUTY</option>
                    <option value="ABSENT">ABSENT</option>
                  </select>
                </div>
                <Button className="w-full" onClick={() => markFacultyAttendanceAction({ facultyId: facId, date: facDate, status: facStatus }).then(() => toast.success("Faculty attendance recorded"))}>
                  Save Faculty Attendance
                </Button>
              </CardContent>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader><CardTitle className="text-base">Recent Faculty Attendance Logs</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                {facultyAttendances.map((fa) => (
                  <div key={fa.id} className="flex justify-between items-center rounded-lg border border-border p-3 text-xs">
                    <span><strong>{fa.facultyName}</strong> • {formatDate(fa.date)}</span>
                    <Badge variant={fa.status === "PRESENT" ? "success" : "warning"}>{fa.status}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}
