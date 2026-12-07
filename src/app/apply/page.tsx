"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, GraduationCap, Search } from "lucide-react";
import { CategoryQuota } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function ApplyInner() {
  const searchParams = useSearchParams();
  const initialUni = searchParams.get("uni") || "";

  const [universities, setUniversities] = React.useState<{ id: string; name: string; code: string }[]>([]);
  const [programs, setPrograms] = React.useState<{ id: string; name: string; code: string }[]>([]);
  const [submittedNo, setSubmittedNo] = React.useState<string | null>(null);
  const [trackNo, setTrackNo] = React.useState("");
  const [tracked, setTracked] = React.useState<{
    applicationNo: string;
    applicantName: string;
    status: string;
    universityName: string;
    remarks: string | null;
  } | null>(null);

  const [form, setForm] = React.useState({
    universityCode: initialUni.toUpperCase(),
    applicantName: "",
    email: "",
    phone: "",
    dateOfBirth: "2007-01-01",
    gender: "Female",
    categoryQuota: CategoryQuota.GENERAL as CategoryQuota,
    programId: "",
    previousSchool: "",
    previousScorePct: 85,
    guardianName: "",
    guardianPhone: "",
    guardianEmail: "",
    consentAccepted: true,
  });

  const loadProgramsForUni = (uniCode: string) => {
    const qs = uniCode ? `?uni=${encodeURIComponent(uniCode)}` : "";
    fetch(`/api/admissions/apply${qs}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.universities) setUniversities(d.universities);
        const list = d.programs || [];
        setPrograms(list);
        setForm((f) => ({
          ...f,
          universityCode: d.selectedUniversityCode || f.universityCode,
          programId: list[0]?.id ?? "",
        }));
      })
      .catch(() => {});
  };

  React.useEffect(() => {
    let active = true;
    const qs = initialUni ? `?uni=${encodeURIComponent(initialUni)}` : "";
    fetch(`/api/admissions/apply${qs}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (d.universities) setUniversities(d.universities);
        const list = d.programs || [];
        setPrograms(list);
        setForm((f) => ({
          ...f,
          universityCode: d.selectedUniversityCode || f.universityCode,
          programId: list[0]?.id ?? "",
        }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [initialUni]);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admissions/apply", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Failed to submit application");
    } else {
      setSubmittedNo(data.applicationNo);
      toast.success(`Application submitted! Tracking ID: ${data.applicationNo}`);
    }
  };

  const handleTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(`/api/admissions/apply?applicationNo=${encodeURIComponent(trackNo)}`);
    const data = await res.json();
    if (!res.ok) {
      toast.error(data.error || "Application not found");
      setTracked(null);
    } else {
      setTracked(data.application);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-slate-100 dark:from-[#070a11] dark:via-[#0b1120] dark:to-[#070a11] p-4 sm:p-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <GraduationCap className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold">Multi-University Online Admissions Portal</h1>
              <p className="text-xs text-muted-foreground">Select an active university, submit application &amp; track status</p>
            </div>
          </div>
          <Link href="/login" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
            <ArrowLeft className="h-3.5 w-3.5" /> Portal Sign In
          </Link>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-8">
            <CardHeader>
              <CardTitle>Online Admission Application Form</CardTitle>
              <CardDescription>Apply directly to an active university program</CardDescription>
            </CardHeader>
            <CardContent>
              {universities.length === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  No active universities with open admission programs yet.
                </p>
              ) : submittedNo ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-6 text-center space-y-3">
                  <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
                  <h3 className="font-bold text-lg">Application Submitted!</h3>
                  <p className="text-sm">
                    Your Application Tracking Number is <strong className="font-mono text-primary">{submittedNo}</strong>.
                  </p>
                  <Button variant="outline" size="sm" onClick={() => setSubmittedNo(null)}>
                    Submit Another
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleApply} className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Label>Target University</Label>
                    <select
                      className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                      value={form.universityCode}
                      onChange={(e) => {
                        setForm({ ...form, universityCode: e.target.value });
                        loadProgramsForUni(e.target.value);
                      }}
                    >
                      {universities.map((u) => (
                        <option key={u.id} value={u.code}>
                          {u.code} — {u.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div><Label>Applicant Full Name</Label><Input required value={form.applicantName} onChange={(e) => setForm({ ...form, applicantName: e.target.value })} /></div>
                  <div><Label>Email</Label><Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
                  <div><Label>Phone</Label><Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></div>
                  <div><Label>Date of Birth</Label><Input type="date" required value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} /></div>
                  <div>
                    <Label>Program Preference</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" required value={form.programId} onChange={(e) => setForm({ ...form, programId: e.target.value })}>
                      {programs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <Label>Quota</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={form.categoryQuota} onChange={(e) => setForm({ ...form, categoryQuota: e.target.value as CategoryQuota })}>
                      {Object.values(CategoryQuota).map((q) => <option key={q} value={q}>{q}</option>)}
                    </select>
                  </div>
                  <div><Label>Previous School / College</Label><Input required value={form.previousSchool} onChange={(e) => setForm({ ...form, previousSchool: e.target.value })} /></div>
                  <div><Label>Qualifying Exam Score (%)</Label><Input type="number" step="0.1" required value={form.previousScorePct} onChange={(e) => setForm({ ...form, previousScorePct: Number(e.target.value) })} /></div>
                  <div><Label>Guardian Name</Label><Input required value={form.guardianName} onChange={(e) => setForm({ ...form, guardianName: e.target.value })} /></div>
                  <div><Label>Guardian Phone</Label><Input required value={form.guardianPhone} onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })} /></div>
                  <div className="sm:col-span-2"><Label>Guardian Email</Label><Input type="email" required value={form.guardianEmail} onChange={(e) => setForm({ ...form, guardianEmail: e.target.value })} /></div>
                  <div className="sm:col-span-2 pt-2"><Button type="submit" className="w-full" disabled={!form.programId}>Submit Application</Button></div>
                </form>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-4 h-fit">
            <CardHeader>
              <CardTitle className="text-base">Track Application Status</CardTitle>
              <CardDescription>Enter your assigned Application Number</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={handleTrack} className="flex gap-2">
                <Input value={trackNo} onChange={(e) => setTrackNo(e.target.value)} placeholder="APP-..." className="font-mono" />
                <Button type="submit" size="icon"><Search className="h-4 w-4" /></Button>
              </form>
              {tracked && (
                <div className="rounded-lg border border-border p-3 text-xs space-y-1.5 bg-muted/30">
                  <div className="flex justify-between items-center">
                    <span className="font-mono font-bold">{tracked.applicationNo}</span>
                    <Badge variant="info">{tracked.status}</Badge>
                  </div>
                  <p className="font-semibold text-sm">{tracked.applicantName}</p>
                  <p className="text-muted-foreground">{tracked.universityName}</p>
                  {tracked.remarks && <p className="text-muted-foreground">{tracked.remarks}</p>}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function ApplyPage() {
  return (
    <React.Suspense fallback={null}>
      <ApplyInner />
    </React.Suspense>
  );
}
