"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Award, Calendar, Download, ExternalLink, Lock, Plus, ShieldCheck, Unlock } from "lucide-react";
import { ExamType, LeaveStatus } from "@prisma/client";
import {
  exemptHallTicketAction,
  issueTranscriptAction,
  requestRevaluationAction,
  resolveRevaluationAction,
  saveExamMarksAction,
  scheduleExamAction,
  verifyCourseMarksAction,
} from "@/actions/exams";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface ExamsData {
  role: string;
  semesters: { id: string; label: string }[];
  courses: { id: string; code: string; title: string }[];
  schedules: {
    id: string;
    courseCode: string;
    courseTitle: string;
    examType: ExamType;
    examDate: string;
    time: string;
    roomNumber: string;
    seatRange: string;
    invigilator: string;
  }[];
  hallTickets: {
    id: string;
    studentId: string;
    studentName: string;
    enrollmentNo: string;
    ticketNumber: string;
    isEligible: boolean;
    blockReason: string | null;
    registrarExempted: boolean;
  }[];
  offerings: {
    id: string;
    label: string;
    semesterId: string;
    marks: {
      id: string;
      studentId: string;
      studentName: string;
      enrollmentNo: string;
      internalMarks: number;
      midtermMarks: number;
      endSemMarks: number;
      totalMarks: number;
      letterGrade: string;
      isBacklog: boolean;
      approvalStatus: string;
    }[];
  }[];
  revaluations: {
    id: string;
    studentName: string;
    enrollmentNo: string;
    courseCode: string;
    currentTotal: number;
    reason: string;
    status: LeaveStatus;
    revisedMarks: number | null;
    remarks: string | null;
  }[];
  transcripts: {
    id: string;
    transcriptCode: string;
    studentId: string;
    studentName: string;
    enrollmentNo: string;
    semesterLabel: string;
    sgpa: number;
    cgpa: number;
    verificationHash: string;
  }[];
  studentsForTranscript: { id: string; name: string; enrollmentNo: string }[];
}

export function ExamsClient({ data }: { data: ExamsData }) {
  const router = useRouter();
  const isStaff = ["SUPER_ADMIN", "COLLEGE_ADMIN", "PRINCIPAL", "DEPARTMENT_HEAD", "FACULTY", "EXAM_CONTROLLER"].includes(data.role);
  const isRegistrar = ["SUPER_ADMIN", "COLLEGE_ADMIN", "PRINCIPAL", "EXAM_CONTROLLER"].includes(data.role);
  const [revMarkId, setRevMarkId] = React.useState(data.offerings[0]?.marks[0]?.id ?? "");
  const [revReason, setRevReason] = React.useState("");

  const [schedOpen, setSchedOpen] = React.useState(false);
  const [selectedOffId, setSelectedOffId] = React.useState(data.offerings[0]?.id ?? "");
  const [draftMarks, setDraftMarks] = React.useState<
    Record<string, { internal: number; midterm: number; endSem: number }>
  >(() => {
    const init: Record<string, { internal: number; midterm: number; endSem: number }> = {};
    for (const m of data.offerings[0]?.marks ?? []) {
      init[m.studentId] = {
        internal: m.internalMarks,
        midterm: m.midtermMarks,
        endSem: m.endSemMarks,
      };
    }
    return init;
  });

  const [schedForm, setSchedForm] = React.useState(() => ({
    semesterId: data.semesters[0]?.id ?? "",
    courseId: data.courses[0]?.id ?? "",
    examType: ExamType.END_SEM as ExamType,
    examDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    startTime: "09:30",
    endTime: "12:30",
    roomNumber: "EXAM-HALL-C",
    seatRange: "Seat 01 - 45",
    invigilator: "",
  }));

  const [tStudentId, setTStudentId] = React.useState(data.studentsForTranscript[0]?.id ?? "");
  const [tSemId, setTSemId] = React.useState(data.semesters[0]?.id ?? "");

  const selectedOff = data.offerings.find((o) => o.id === selectedOffId) ?? data.offerings[0];

  const handleSelectOffering = (nextId: string) => {
    setSelectedOffId(nextId);
    const nextOff = data.offerings.find((o) => o.id === nextId);
    const init: Record<string, { internal: number; midterm: number; endSem: number }> = {};
    for (const m of nextOff?.marks ?? []) {
      init[m.studentId] = {
        internal: m.internalMarks,
        midterm: m.midtermMarks,
        endSem: m.endSemMarks,
      };
    }
    setDraftMarks(init);
  };

  const handleSaveMarks = async () => {
    if (!selectedOff) return;
    try {
      const entries = selectedOff.marks.map((m) => ({
        studentId: m.studentId,
        internalMarks: draftMarks[m.studentId]?.internal ?? m.internalMarks,
        midtermMarks: draftMarks[m.studentId]?.midterm ?? m.midtermMarks,
        endSemMarks: draftMarks[m.studentId]?.endSem ?? m.endSemMarks,
      }));
      await saveExamMarksAction({ courseOfferingId: selectedOff.id, publishResults: true, entries });
      toast.success("Gradebook saved, CGPA recalculated & notifications sent!");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save marks");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Examinations, Hall Tickets &amp; Transcripts</h1>
          <p className="text-sm text-muted-foreground">
            Datesheets, 30/20/50 weighted Gradebook (O–F), automated Admit Card locks &amp; QR-verified Transcripts
          </p>
        </div>
        {isStaff && (
          <Dialog open={schedOpen} onOpenChange={setSchedOpen}>
            <DialogTrigger asChild>
              <Button size="sm"><Plus className="h-4 w-4 mr-1.5" /> Schedule Exam</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Schedule Exam &amp; Seating Plan</DialogTitle></DialogHeader>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await scheduleExamAction(schedForm);
                  toast.success("Exam datesheet updated.");
                  setSchedOpen(false);
                  router.refresh();
                }}
                className="space-y-3"
              >
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label>Semester</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={schedForm.semesterId} onChange={(e) => setSchedForm({ ...schedForm, semesterId: e.target.value })}>
                      {data.semesters.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <Label>Course</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={schedForm.courseId} onChange={(e) => setSchedForm({ ...schedForm, courseId: e.target.value })}>
                      {data.courses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div><Label>Date</Label><Input type="date" value={schedForm.examDate} onChange={(e) => setSchedForm({ ...schedForm, examDate: e.target.value })} /></div>
                  <div><Label>Start</Label><Input type="time" value={schedForm.startTime} onChange={(e) => setSchedForm({ ...schedForm, startTime: e.target.value })} /></div>
                  <div><Label>End</Label><Input type="time" value={schedForm.endTime} onChange={(e) => setSchedForm({ ...schedForm, endTime: e.target.value })} /></div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div><Label>Hall</Label><Input required value={schedForm.roomNumber} onChange={(e) => setSchedForm({ ...schedForm, roomNumber: e.target.value })} /></div>
                  <div><Label>Seat Range</Label><Input required value={schedForm.seatRange} onChange={(e) => setSchedForm({ ...schedForm, seatRange: e.target.value })} /></div>
                </div>
                <div><Label>Invigilator</Label><Input required value={schedForm.invigilator} onChange={(e) => setSchedForm({ ...schedForm, invigilator: e.target.value })} /></div>
                <Button type="submit" className="w-full">Save Schedule</Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <Tabs defaultValue="hall-tickets">
        <TabsList>
          <TabsTrigger value="hall-tickets">Hall Tickets ({data.hallTickets.length})</TabsTrigger>
          <TabsTrigger value="gradebook">Gradebook &amp; Marks</TabsTrigger>
          <TabsTrigger value="revaluation">Revaluation ({data.revaluations.length})</TabsTrigger>
          <TabsTrigger value="transcripts">QR Transcripts ({data.transcripts.length})</TabsTrigger>
          <TabsTrigger value="datesheet">Exam Datesheet ({data.schedules.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="hall-tickets" className="mt-4">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left">Ticket #</th>
                    <th className="px-4 py-3 text-left">Student</th>
                    <th className="px-4 py-3 text-left">Eligibility Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.hallTickets.map((ht) => (
                    <tr key={ht.id}>
                      <td className="px-4 py-3 font-mono font-semibold">{ht.ticketNumber}</td>
                      <td className="px-4 py-3">
                        <span className="font-medium">{ht.studentName}</span>
                        <span className="block text-xs font-mono text-muted-foreground">{ht.enrollmentNo}</span>
                      </td>
                      <td className="px-4 py-3">
                        {ht.isEligible ? (
                          <Badge variant="success" className="gap-1">
                            <Unlock className="h-3 w-3" /> {ht.registrarExempted ? "EXEMPTED & UNLOCKED" : "ELIGIBLE"}
                          </Badge>
                        ) : (
                          <div className="space-y-1">
                            <Badge variant="destructive" className="gap-1"><Lock className="h-3 w-3" /> LOCKED</Badge>
                            <p className="text-xs text-rose-600">{ht.blockReason}</p>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        {ht.isEligible && (
                          <Button asChild size="sm" variant="outline">
                            <a href={`/api/pdf/hall-ticket/${ht.studentId}`} target="_blank" rel="noreferrer">
                              <Download className="h-3.5 w-3.5 mr-1" /> Admit Card PDF
                            </a>
                          </Button>
                        )}
                        {!ht.isEligible && isRegistrar && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              exemptHallTicketAction(ht.id, "Registrar Condonation Granted")
                                .then(() => toast.success("Hall ticket exempted & student notified"))
                            }
                          >
                            Registrar Exempt
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="gradebook" className="mt-4 space-y-4">
          {selectedOff && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <select
                  className="h-9 rounded-md border border-input bg-background px-3 text-sm max-w-md w-full"
                  value={selectedOffId}
                  onChange={(e) => handleSelectOffering(e.target.value)}
                >
                  {data.offerings.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
                {isStaff && (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={handleSaveMarks}>
                      <Award className="h-4 w-4 mr-1.5" /> Save &amp; Publish Grades
                    </Button>
                    {isRegistrar && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          verifyCourseMarksAction(selectedOff.id).then(() =>
                            toast.success("Controller marks verification stamped!")
                          )
                        }
                      >
                        <ShieldCheck className="h-4 w-4 mr-1.5" /> Controller Verify
                      </Button>
                    )}
                  </div>
                )}
              </div>

              <Card>
                <CardContent className="p-0 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3 text-left">Student</th>
                        <th className="px-4 py-3 text-right">Internal (/30)</th>
                        <th className="px-4 py-3 text-right">Mid-Sem (/20)</th>
                        <th className="px-4 py-3 text-right">End-Sem (/50)</th>
                        <th className="px-4 py-3 text-right">Total (/100)</th>
                        <th className="px-4 py-3 text-right">Grade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {selectedOff.marks.map((m) => (
                        <tr key={m.studentId}>
                          <td className="px-4 py-3">
                            <span className="font-medium">{m.studentName}</span>
                            <span className="block text-xs font-mono text-muted-foreground">{m.enrollmentNo}</span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {isStaff ? (
                              <Input
                                type="number"
                                max={30}
                                min={0}
                                className="w-20 ml-auto h-8 text-right font-mono"
                                value={draftMarks[m.studentId]?.internal ?? m.internalMarks}
                                onChange={(e) =>
                                  setDraftMarks({
                                    ...draftMarks,
                                    [m.studentId]: {
                                      internal: Number(e.target.value),
                                      midterm: draftMarks[m.studentId]?.midterm ?? m.midtermMarks,
                                      endSem: draftMarks[m.studentId]?.endSem ?? m.endSemMarks,
                                    },
                                  })
                                }
                              />
                            ) : (
                              <span className="font-mono">{m.internalMarks}</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {isStaff ? (
                              <Input
                                type="number"
                                max={20}
                                min={0}
                                className="w-20 ml-auto h-8 text-right font-mono"
                                value={draftMarks[m.studentId]?.midterm ?? m.midtermMarks}
                                onChange={(e) =>
                                  setDraftMarks({
                                    ...draftMarks,
                                    [m.studentId]: {
                                      internal: draftMarks[m.studentId]?.internal ?? m.internalMarks,
                                      midterm: Number(e.target.value),
                                      endSem: draftMarks[m.studentId]?.endSem ?? m.endSemMarks,
                                    },
                                  })
                                }
                              />
                            ) : (
                              <span className="font-mono">{m.midtermMarks}</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {isStaff ? (
                              <Input
                                type="number"
                                max={50}
                                min={0}
                                className="w-20 ml-auto h-8 text-right font-mono"
                                value={draftMarks[m.studentId]?.endSem ?? m.endSemMarks}
                                onChange={(e) =>
                                  setDraftMarks({
                                    ...draftMarks,
                                    [m.studentId]: {
                                      internal: draftMarks[m.studentId]?.internal ?? m.internalMarks,
                                      midterm: draftMarks[m.studentId]?.midterm ?? m.midtermMarks,
                                      endSem: Number(e.target.value),
                                    },
                                  })
                                }
                              />
                            ) : (
                              <span className="font-mono">{m.endSemMarks}</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right font-mono font-semibold">{m.totalMarks}</td>
                          <td className="px-4 py-3 text-right">
                            <Badge variant={m.isBacklog ? "destructive" : "success"} className="font-mono">
                              {m.letterGrade}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        <TabsContent value="transcripts" className="mt-4 space-y-4">
          {isStaff && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Issue Official QR-Signed Transcript</CardTitle>
                <CardDescription>Computes SGPA/CGPA and generates an HMAC-SHA256 verification digest</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2 items-center">
                <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={tStudentId} onChange={(e) => setTStudentId(e.target.value)}>
                  {data.studentsForTranscript.map((s) => <option key={s.id} value={s.id}>{s.enrollmentNo} — {s.name}</option>)}
                </select>
                <select className="h-9 rounded-md border border-input bg-background px-3 text-sm" value={tSemId} onChange={(e) => setTSemId(e.target.value)}>
                  {data.semesters.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
                <Button
                  size="sm"
                  onClick={() =>
                    issueTranscriptAction(tStudentId, tSemId)
                      .then((tr) => toast.success(`Issued transcript ${tr.transcriptCode}`))
                      .catch((err) => toast.error(err.message))
                  }
                >
                  <ShieldCheck className="h-4 w-4 mr-1.5" /> Issue Transcript
                </Button>
              </CardContent>
            </Card>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {data.transcripts.map((tr) => (
              <Card key={tr.id}>
                <CardHeader className="pb-2">
                  <div className="flex justify-between items-center">
                    <span className="font-mono text-xs font-semibold text-primary">{tr.transcriptCode}</span>
                    <Badge variant="success" className="font-mono">SGPA {tr.sgpa.toFixed(2)} • CGPA {tr.cgpa.toFixed(2)}</Badge>
                  </div>
                  <CardTitle className="text-base mt-1">{tr.studentName}</CardTitle>
                  <CardDescription>{tr.enrollmentNo} • {tr.semesterLabel}</CardDescription>
                </CardHeader>
                <CardContent className="flex gap-2">
                  <Button asChild size="sm" variant="outline" className="flex-1">
                    <a href={`/api/pdf/transcript/${tr.transcriptCode}`} target="_blank" rel="noreferrer">
                      <Download className="h-3.5 w-3.5 mr-1" /> Marksheet PDF
                    </a>
                  </Button>
                  <Button asChild size="sm" className="flex-1">
                    <Link href={`/verify/transcript/${tr.transcriptCode}?sig=${tr.verificationHash}`} target="_blank">
                      <ExternalLink className="h-3.5 w-3.5 mr-1" /> Verify QR
                    </Link>
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="datesheet" className="mt-4">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left">Date &amp; Time</th>
                    <th className="px-4 py-3 text-left">Course</th>
                    <th className="px-4 py-3 text-left">Exam Hall &amp; Seating</th>
                    <th className="px-4 py-3 text-left">Invigilator</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.schedules.map((s) => (
                    <tr key={s.id}>
                      <td className="px-4 py-3">
                        <span className="font-medium flex items-center gap-1.5"><Calendar className="h-3.5 w-3.5 text-primary" /> {formatDate(s.examDate)}</span>
                        <span className="font-mono text-xs text-muted-foreground">{s.time}</span>
                      </td>
                      <td className="px-4 py-3"><span className="font-mono font-semibold mr-2">{s.courseCode}</span>{s.courseTitle}</td>
                      <td className="px-4 py-3 font-mono text-xs">{s.roomNumber} ({s.seatRange})</td>
                      <td className="px-4 py-3 text-xs">{s.invigilator}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="revaluation" className="mt-4 grid gap-4 lg:grid-cols-3">
          {!isStaff && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Apply for Revaluation</CardTitle>
                <CardDescription>Request Exam Controller paper re-totalling</CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!revMarkId) return;
                    await requestRevaluationAction(revMarkId, revReason);
                    toast.success("Revaluation request submitted.");
                    setRevReason("");
                  }}
                  className="space-y-3"
                >
                  <div>
                    <Label>Subject Result</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={revMarkId} onChange={(e) => setRevMarkId(e.target.value)}>
                      {data.offerings.flatMap((o) =>
                        o.marks.map((m) => (
                          <option key={m.id} value={m.id}>{o.label} — {m.totalMarks}/100 ({m.letterGrade})</option>
                        ))
                      )}
                    </select>
                  </div>
                  <div><Label>Reason</Label><Input required value={revReason} onChange={(e) => setRevReason(e.target.value)} placeholder="Requesting answer script re-totalling" /></div>
                  <Button type="submit" className="w-full">Submit Revaluation</Button>
                </form>
              </CardContent>
            </Card>
          )}
          <Card className={isStaff ? "lg:col-span-3" : "lg:col-span-2"}>
            <CardHeader><CardTitle className="text-base">Revaluation Queue</CardTitle></CardHeader>
            <CardContent className="space-y-2.5">
              {data.revaluations.length === 0 ? (
                <p className="text-sm text-muted-foreground">No revaluation requests pending.</p>
              ) : (
                data.revaluations.map((rv) => (
                  <div key={rv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs">
                    <div>
                      <span className="font-semibold">{rv.studentName}</span> (<span className="font-mono">{rv.enrollmentNo}</span>) • <span className="font-mono">{rv.courseCode}</span> ({rv.currentTotal}/100)
                      <p className="text-muted-foreground">{rv.reason}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={rv.status === "APPROVED" ? "success" : rv.status === "REJECTED" ? "destructive" : "warning"}>{rv.status}</Badge>
                      {isRegistrar && rv.status === "PENDING" && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => resolveRevaluationAction({ requestId: rv.id, status: LeaveStatus.APPROVED, revisedMarks: 42, remarks: "Marks updated after re-totalling" }).then(() => toast.success("Revaluation approved & marks updated"))}>
                            Approve (+Marks)
                          </Button>
                          <Button size="sm" variant="destructive" onClick={() => resolveRevaluationAction({ requestId: rv.id, status: LeaveStatus.REJECTED, remarks: "No change after scrutiny" }).then(() => toast.info("No change recorded"))}>
                            Reject
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
