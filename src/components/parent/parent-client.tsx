"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AlertTriangle, Award, CalendarDays, CreditCard, Download, MessageSquare, Send, Users } from "lucide-react";
import { sendParentMessageAction, submitParentComplaintAction } from "@/actions/parent";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface LinkedChild {
  id: string;
  name: string;
  enrollmentNo: string;
  programName: string;
  semester: number;
  sectionName: string;
  cgpa: number;
  activeBacklogs: number;
  attendancePct: number;
  isShortage: boolean;
  marks: { code: string; title: string; total: number; grade: string }[];
  invoices: { id: string; invoiceNumber: string; totalAmount: number; paidAmount: number; status: string; receiptId: string | null }[];
  assignments: { title: string; courseCode: string; dueDate: string; status: string; marksAwarded: number | null }[];
  timetable: { day: string; time: string; course: string; room: string }[];
}

export function ParentClient({
  childrenList,
  facultyList,
  messages,
}: {
  childrenList: LinkedChild[];
  facultyList: { id: string; name: string; department: string }[];
  messages: { id: string; studentName: string; facultyName: string; subject: string; message: string; replyText: string | null; createdAt: string }[];
}) {
  const [selectedChildId, setSelectedChildId] = React.useState(childrenList[0]?.id ?? "");
  const child = childrenList.find((c) => c.id === selectedChildId) ?? childrenList[0];

  const [msgForm, setMsgForm] = React.useState({
    facultyId: facultyList[0]?.id ?? "",
    subject: "",
    message: "",
  });

  const [compForm, setCompForm] = React.useState({
    category: "ACADEMICS",
    priority: "MEDIUM",
    subject: "",
    description: "",
  });

  if (!child) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No Linked Children Found</CardTitle>
          <CardDescription>Contact Registrar to link your ward&apos;s enrollment number to your Parent account.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Parent &amp; Guardian Portal</h1>
          <p className="text-sm text-muted-foreground">
            Authorized view scoped exclusively to your linked children
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" />
          <select
            className="h-9 rounded-md border border-input bg-background px-3 text-sm font-medium"
            value={selectedChildId}
            onChange={(e) => setSelectedChildId(e.target.value)}
          >
            {childrenList.map((c) => (
              <option key={c.id} value={c.id}>{c.name} ({c.enrollmentNo})</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Program &amp; Sem</p><p className="font-semibold text-sm mt-1">{child.programName}</p><p className="text-xs font-mono text-muted-foreground">Sem {child.semester} • Sec {child.sectionName}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Attendance</p><p className="text-2xl font-bold font-mono mt-1">{child.attendancePct}%</p><Badge variant={child.isShortage ? "destructive" : "success"} className="mt-1">{child.isShortage ? "LOW (<75%)" : "ON TRACK"}</Badge></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Cumulative CGPA</p><p className="text-2xl font-bold font-mono text-primary mt-1">{child.cgpa.toFixed(2)}</p><p className="text-xs text-muted-foreground">Backlogs: {child.activeBacklogs}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Fee Dues</p><p className="text-2xl font-bold font-mono mt-1">{formatCurrency(child.invoices.reduce((s, i) => s + Math.max(0, i.totalAmount - i.paidAmount), 0))}</p><Link href="/fees" className="text-xs text-primary hover:underline">Open Fee Checkout &rarr;</Link></CardContent></Card>
      </div>

      <Tabs defaultValue="academics">
        <TabsList>
          <TabsTrigger value="academics">Results &amp; Assignments</TabsTrigger>
          <TabsTrigger value="fees">Fees &amp; Receipts</TabsTrigger>
          <TabsTrigger value="timetable">Timetable</TabsTrigger>
          <TabsTrigger value="contact">Contact Faculty &amp; Complaints</TabsTrigger>
        </TabsList>

        <TabsContent value="academics" className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><Award className="h-4 w-4 text-primary" /> Examination Marks</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {child.marks.map((m) => (
                <div key={m.code} className="flex justify-between items-center border rounded-lg p-2.5">
                  <span><strong className="font-mono mr-1.5">{m.code}</strong>{m.title}</span>
                  <span className="font-mono font-bold">{m.total}/100 ({m.grade})</span>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Assignments</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {child.assignments.map((a, idx) => (
                <div key={idx} className="flex justify-between items-center border rounded-lg p-2.5">
                  <div>
                    <p className="font-semibold">{a.courseCode}: {a.title}</p>
                    <p className="text-muted-foreground">Due {formatDate(a.dueDate)}</p>
                  </div>
                  <Badge variant={a.status === "GRADED" ? "success" : "secondary"}>
                    {a.status}{a.marksAwarded !== null ? ` (${a.marksAwarded})` : ""}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="fees" className="mt-4">
          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><CreditCard className="h-4 w-4 text-primary" /> Fee Ledger &amp; Receipts</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              {child.invoices.map((inv) => (
                <div key={inv.id} className="flex flex-wrap justify-between items-center gap-2 border rounded-lg p-3">
                  <div>
                    <span className="font-mono font-semibold">{inv.invoiceNumber}</span>
                    <p className="text-xs text-muted-foreground">Paid {formatCurrency(inv.paidAmount)} / {formatCurrency(inv.totalAmount)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={inv.status === "PAID" ? "success" : "destructive"}>{inv.status}</Badge>
                    {inv.receiptId && (
                      <Button asChild size="sm" variant="outline">
                        <a href={`/api/pdf/receipt/${inv.receiptId}`} target="_blank" rel="noreferrer">
                          <Download className="h-3.5 w-3.5 mr-1" /> Receipt PDF
                        </a>
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="timetable" className="mt-4">
          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><CalendarDays className="h-4 w-4 text-primary" /> Weekly Class Schedule</CardTitle></CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-2">
              {child.timetable.map((t, i) => (
                <div key={i} className="border rounded-lg p-3 text-xs flex justify-between">
                  <div><strong className="font-mono">{t.day} {t.time}</strong><p>{t.course}</p></div>
                  <Badge variant="outline" className="font-mono h-fit">{t.room}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="contact" className="mt-4 grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><MessageSquare className="h-4 w-4 text-primary" /> Message Faculty Advisor</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await sendParentMessageAction({ studentId: child.id, ...msgForm });
                  toast.success("Message sent to faculty member.");
                  setMsgForm({ ...msgForm, subject: "", message: "" });
                }}
                className="space-y-2.5"
              >
                <div>
                  <Label>Faculty</Label>
                  <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={msgForm.facultyId} onChange={(e) => setMsgForm({ ...msgForm, facultyId: e.target.value })}>
                    {facultyList.map((f) => <option key={f.id} value={f.id}>{f.name} ({f.department})</option>)}
                  </select>
                </div>
                <Input required placeholder="Subject" value={msgForm.subject} onChange={(e) => setMsgForm({ ...msgForm, subject: e.target.value })} />
                <Input required placeholder="Message..." value={msgForm.message} onChange={(e) => setMsgForm({ ...msgForm, message: e.target.value })} />
                <Button type="submit" size="sm"><Send className="h-3.5 w-3.5 mr-1" /> Send Message</Button>
              </form>
              <div className="space-y-2 border-t pt-3">
                {messages.map((m) => (
                  <div key={m.id} className="rounded border p-2.5 text-xs space-y-1">
                    <p className="font-semibold">{m.subject} <span className="text-muted-foreground">→ {m.facultyName}</span></p>
                    <p>{m.message}</p>
                    {m.replyText && <p className="text-emerald-600 font-medium">Reply: {m.replyText}</p>}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-amber-500" /> Submit Complaint / Grievance</CardTitle></CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await submitParentComplaintAction({ studentId: child.id, ...compForm });
                  toast.success("Complaint ticket logged in Campus Helpdesk.");
                  setCompForm({ ...compForm, subject: "", description: "" });
                }}
                className="space-y-2.5"
              >
                <div className="grid grid-cols-2 gap-2">
                  <select className="h-9 rounded-md border border-input bg-background px-2 text-xs" value={compForm.category} onChange={(e) => setCompForm({ ...compForm, category: e.target.value })}>
                    <option value="ACADEMICS">Academics</option>
                    <option value="ACCOUNTS">Accounts &amp; Fees</option>
                    <option value="HOSTEL">Hostel</option>
                    <option value="TRANSPORT">Transport</option>
                  </select>
                  <select className="h-9 rounded-md border border-input bg-background px-2 text-xs" value={compForm.priority} onChange={(e) => setCompForm({ ...compForm, priority: e.target.value })}>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH</option>
                    <option value="URGENT">URGENT</option>
                  </select>
                </div>
                <Input required placeholder="Complaint Subject" value={compForm.subject} onChange={(e) => setCompForm({ ...compForm, subject: e.target.value })} />
                <Input required placeholder="Detailed description..." value={compForm.description} onChange={(e) => setCompForm({ ...compForm, description: e.target.value })} />
                <Button type="submit" size="sm" variant="outline">Submit Grievance Ticket</Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
