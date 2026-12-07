"use client";

import * as React from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { toast } from "sonner";
import { CheckCircle2, Download, Edit3, ExternalLink, Eye, Printer, ShieldCheck, Upload } from "lucide-react";
import { StudentStatus } from "@prisma/client";
import { updateStudentDetailsAction, updateStudentDocsAction } from "@/actions/students";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface StudentProfilePayload {
  id: string;
  name: string;
  email: string;
  phone: string;
  enrollmentNo: string;
  apaarAbcId: string;
  rollNumber: string;
  programName: string;
  departmentCode: string;
  batchName: string;
  semesterNumber: number;
  sectionName: string;
  bloodGroup: string;
  categoryQuota: string;
  address: string;
  guardianName: string;
  guardianRelation: string;
  guardianPhone: string;
  guardianEmail: string;
  parentAccessCode: string;
  cgpa: number;
  activeBacklogs: number;
  status: string;
  qrSignature: string;
  docsVerified: Record<string, boolean>;
  attendancePct: number;
  isShortage: boolean;
  marks: { code: string; title: string; credits: number; total: number; grade: string }[];
  invoices: { id: string; invoiceNumber: string; totalAmount: number; paidAmount: number; status: string; dueDate: string }[];
  hostelSummary: string;
  libraryCount: number;
  uploadedFiles: { id: string; originalName: string; category: string; createdAt: string }[];
}

export function StudentProfileTabs({
  student,
  canEditDocs,
}: {
  student: StudentProfilePayload;
  canEditDocs: boolean;
}) {
  const [qrDataUrl, setQrDataUrl] = React.useState<string>("");
  const [parentReadOnly, setParentReadOnly] = React.useState(false);
  const [docs, setDocs] = React.useState<Record<string, boolean>>(student.docsVerified);
  const [savingDocs, setSavingDocs] = React.useState(false);
  const [editOpen, setEditOpen] = React.useState(false);
  const [files, setFiles] = React.useState(student.uploadedFiles);
  const [editForm, setEditForm] = React.useState({
    name: student.name,
    phone: student.phone,
    address: student.address,
    guardianName: student.guardianName,
    guardianPhone: student.guardianPhone,
    status: student.status as StudentStatus,
  });

  const verifyPath = `/verify/student/${encodeURIComponent(student.enrollmentNo)}?sig=${student.qrSignature}`;

  React.useEffect(() => {
    const fullUrl = `${window.location.origin}${verifyPath}`;
    QRCode.toDataURL(fullUrl, { width: 160, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => { });
  }, [verifyPath]);

  const handleSaveDocs = async () => {
    setSavingDocs(true);
    try {
      await updateStudentDocsAction(student.id, docs);
      toast.success("Document verification checklist updated & logged.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update documents");
    } finally {
      setSavingDocs(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{student.name}</h1>
          <p className="text-sm font-mono text-muted-foreground">
            {student.enrollmentNo} • ABC ID: {student.apaarAbcId} • {student.programName}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant={parentReadOnly ? "default" : "outline"}
            onClick={() => setParentReadOnly((v) => !v)}
          >
            <Eye className="h-4 w-4 mr-1.5" />
            {parentReadOnly ? "Exit Parent View" : "Parent Read-Only View"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => window.print()}>
            <Printer className="h-4 w-4 mr-1.5" /> Print ID
          </Button>
          <Button asChild size="sm" variant="outline">
            <a href={`/api/pdf/id-card/${student.id}`} target="_blank" rel="noreferrer">
              <Download className="h-4 w-4 mr-1.5" /> ID Card PDF
            </a>
          </Button>
          {canEditDocs && (
            <Dialog open={editOpen} onOpenChange={setEditOpen}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline"><Edit3 className="h-4 w-4 mr-1.5" /> Edit / Status</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Edit Student &amp; Enrollment Status</DialogTitle></DialogHeader>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await updateStudentDetailsAction({ studentId: student.id, ...editForm });
                    toast.success("Student profile & status updated.");
                    setEditOpen(false);
                  }}
                  className="space-y-3"
                >
                  <div><Label>Name</Label><Input required value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} /></div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label>Phone</Label><Input required value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} /></div>
                    <div>
                      <Label>Status</Label>
                      <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={editForm.status} onChange={(e) => setEditForm({ ...editForm, status: e.target.value as StudentStatus })}>
                        {Object.values(StudentStatus).map((st) => <option key={st} value={st}>{st}</option>)}
                      </select>
                    </div>
                  </div>
                  <div><Label>Address</Label><Input required value={editForm.address} onChange={(e) => setEditForm({ ...editForm, address: e.target.value })} /></div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label>Guardian</Label><Input required value={editForm.guardianName} onChange={(e) => setEditForm({ ...editForm, guardianName: e.target.value })} /></div>
                    <div><Label>Guardian Phone</Label><Input required value={editForm.guardianPhone} onChange={(e) => setEditForm({ ...editForm, guardianPhone: e.target.value })} /></div>
                  </div>
                  <Button type="submit" className="w-full">Save Changes</Button>
                </form>
              </DialogContent>
            </Dialog>
          )}
          <Button asChild size="sm">
            <Link href={verifyPath} target="_blank">
              <ExternalLink className="h-4 w-4 mr-1.5" /> Public QR Verify
            </Link>
          </Button>
        </div>
      </div>

      {parentReadOnly && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs flex items-center justify-between">
          <span>
            <strong>Parent Read-Only Mode Active:</strong> Viewing academic, attendance & fee summary as guardian{" "}
            <strong>{student.guardianName}</strong> ({student.guardianRelation}).
          </span>
          <span className="font-mono">Code: {student.parentAccessCode}</span>
        </div>
      )}

      {/* Printable Digital Student QR ID Card */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5 overflow-hidden border-primary/30 shadow-md">
          <div className="bg-slate-900 text-white px-5 py-3.5 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold tracking-wider uppercase">Vanguard University</p>
              <p className="text-[10px] text-slate-300 font-mono">DIGITAL IDENTITY • SMART QR CARD</p>
            </div>
            <Badge variant="info" className="font-mono text-[10px]">{student.departmentCode}</Badge>
          </div>
          <CardContent className="p-5 flex items-center justify-between gap-4">
            <div className="space-y-1.5 text-xs min-w-0">
              <p className="text-base font-bold truncate">{student.name}</p>
              <p className="font-mono text-primary font-semibold">{student.enrollmentNo}</p>
              <p className="text-muted-foreground">
                {student.programName} • Sem {student.semesterNumber} ({student.sectionName})
              </p>
              <p className="font-mono text-[11px] text-muted-foreground">
                Batch: {student.batchName} • Blood: {student.bloodGroup}
              </p>
              <p className="font-mono text-[11px] text-muted-foreground">
                ABC ID: {student.apaarAbcId}
              </p>
              <div className="pt-1 flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                <ShieldCheck className="h-3.5 w-3.5" /> HMAC-SHA256 Signed
              </div>
            </div>
            <div className="shrink-0 flex flex-col items-center">
              {qrDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qrDataUrl} alt="Student Verification QR" className="h-28 w-28 rounded-lg border border-border bg-white p-1" />
              ) : (
                <div className="h-28 w-28 rounded-lg bg-muted animate-pulse" />
              )}
              <span className="text-[9px] font-mono text-muted-foreground mt-1">SCAN TO VERIFY</span>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Institutional Standing Summary</CardTitle>
            <CardDescription>Live PostgreSQL metrics across academics, attendance & finance</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Cumulative CGPA</p>
              <p className="text-xl font-bold font-mono text-primary mt-0.5">{student.cgpa.toFixed(2)}</p>
              <p className="text-[11px] text-muted-foreground">Backlogs: {student.activeBacklogs}</p>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Attendance Health</p>
              <p className="text-xl font-bold font-mono mt-0.5">{student.attendancePct}%</p>
              <Badge variant={student.isShortage ? "destructive" : "success"} className="mt-1 text-[10px]">
                {student.isShortage ? "DETENTION RISK" : "ELIGIBLE (>=75%)"}
              </Badge>
            </div>
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">Campus Residency</p>
              <p className="text-sm font-semibold mt-1">{student.hostelSummary}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">{student.libraryCount} active book loan(s)</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="overview" className="no-print">
        <TabsList>
          <TabsTrigger value="overview">Guardian & Documents</TabsTrigger>
          <TabsTrigger value="academics">Gradebook ({student.marks.length})</TabsTrigger>
          <TabsTrigger value="fees">Fee Invoices ({student.invoices.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="grid gap-4 md:grid-cols-2 mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Guardian & Quota Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Guardian:</span><span className="font-medium">{student.guardianName} ({student.guardianRelation})</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Guardian Phone:</span><span className="font-mono">{student.guardianPhone}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Guardian Email:</span><span className="font-mono">{student.guardianEmail}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Category / Quota:</span><Badge variant="secondary">{student.categoryQuota}</Badge></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Address:</span><span className="text-right max-w-xs">{student.address}</span></div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Document Verification Checklist</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {[
                { key: "marksheet10th", label: "10th Board Marksheet" },
                { key: "marksheet12th", label: "12th Qualifying Marksheet" },
                { key: "idProof", label: "Government Photo ID" },
                { key: "transferCert", label: "Transfer / Migration Certificate" },
                { key: "photo", label: "Biometric Photo" },
              ].map((item) => (
                <label key={item.key} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2">
                    <CheckCircle2 className={`h-4 w-4 ${docs[item.key] ? "text-emerald-600" : "text-muted-foreground"}`} />
                    {item.label}
                  </span>
                  <input
                    type="checkbox"
                    disabled={!canEditDocs || parentReadOnly}
                    checked={Boolean(docs[item.key])}
                    onChange={(e) => setDocs({ ...docs, [item.key]: e.target.checked })}
                  />
                </label>
              ))}
              {canEditDocs && !parentReadOnly && (
                <Button size="sm" onClick={handleSaveDocs} disabled={savingDocs}>
                  {savingDocs ? "Saving..." : "Update Verification"}
                </Button>
              )}

              <div className="pt-3 border-t border-border space-y-2">
                <p className="text-xs font-semibold uppercase text-muted-foreground">Secure Document Vault (PDF/PNG/JPEG, max 5MB)</p>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-primary cursor-pointer hover:underline">
                  <Upload className="h-3.5 w-3.5" /> Upload Certificate / ID Document
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const fd = new FormData();
                      fd.append("file", file);
                      fd.append("category", "DOCUMENT");
                      fd.append("studentId", student.id);
                      const res = await fetch("/api/uploads", { method: "POST", body: fd });
                      const data = await res.json();
                      if (!res.ok) toast.error(data.error || "Upload failed");
                      else {
                        setFiles([{ id: data.id, originalName: data.originalName, category: "DOCUMENT", createdAt: new Date().toISOString() }, ...files]);
                        toast.success("Document uploaded securely.");
                      }
                    }}
                  />
                </label>
                {files.map((f) => (
                  <div key={f.id} className="flex items-center justify-between text-xs rounded border border-border px-2.5 py-1.5">
                    <span className="truncate">{f.originalName}</span>
                    <a href={`/api/files/${f.id}`} target="_blank" rel="noreferrer" className="text-primary hover:underline font-mono">Download</a>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="academics" className="mt-4">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left">Course</th>
                    <th className="px-4 py-3 text-right">Credits</th>
                    <th className="px-4 py-3 text-right">Total (/100)</th>
                    <th className="px-4 py-3 text-right">Grade</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {student.marks.map((m) => (
                    <tr key={m.code}>
                      <td className="px-4 py-3"><span className="font-mono font-semibold mr-2">{m.code}</span>{m.title}</td>
                      <td className="px-4 py-3 text-right font-mono">{m.credits}</td>
                      <td className="px-4 py-3 text-right font-mono">{m.total}</td>
                      <td className="px-4 py-3 text-right font-mono font-bold">{m.grade}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="fees" className="mt-4">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left">Invoice #</th>
                    <th className="px-4 py-3 text-right">Total</th>
                    <th className="px-4 py-3 text-right">Paid</th>
                    <th className="px-4 py-3 text-right">Due Date</th>
                    <th className="px-4 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {student.invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td className="px-4 py-3 font-mono font-semibold">{inv.invoiceNumber}</td>
                      <td className="px-4 py-3 text-right font-mono">{formatCurrency(inv.totalAmount)}</td>
                      <td className="px-4 py-3 text-right font-mono">{formatCurrency(inv.paidAmount)}</td>
                      <td className="px-4 py-3 text-right">{formatDate(inv.dueDate)}</td>
                      <td className="px-4 py-3 text-right">
                        <Badge variant={inv.status === "PAID" ? "success" : inv.status === "OVERDUE" ? "destructive" : "warning"}>
                          {inv.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
