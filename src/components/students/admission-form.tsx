"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, ChevronLeft, ChevronRight, UserPlus } from "lucide-react";
import { CategoryQuota } from "@prisma/client";
import { registerStudentAction } from "@/actions/students";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface ProgramOption {
  id: string;
  name: string;
  code: string;
  batches: {
    id: string;
    name: string;
    semesters: {
      id: string;
      semesterNumber: number;
      label: string;
      sections: { id: string; name: string }[];
    }[];
  }[];
}

export function AdmissionForm({ programs }: { programs: ProgramOption[] }) {
  const router = useRouter();
  const [step, setStep] = React.useState(1);
  const [submitting, setSubmitting] = React.useState(false);

  const defaultProg = programs[0];
  const defaultBatch = defaultProg?.batches[0];
  const defaultSection = defaultBatch?.semesters[0]?.sections[0];

  const [form, setForm] = React.useState(() => ({
    name: "",
    email: "",
    phone: "",
    dateOfBirth: "2006-01-01",
    gender: "Female",
    bloodGroup: "O+",
    categoryQuota: CategoryQuota.GENERAL as CategoryQuota,
    address: "",
    apaarAbcId: "",
    programId: defaultProg?.id ?? "",
    batchId: defaultBatch?.id ?? "",
    sectionId: defaultSection?.id ?? "",
    guardianName: "",
    guardianRelation: "Father",
    guardianPhone: "",
    guardianEmail: "",
    marksheet10th: true,
    marksheet12th: true,
    idProof: true,
    transferCert: false,
    photo: false,
  }));

  if (programs.length === 0) {
    return (
      <Card className="max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>Academic Structure Required First</CardTitle>
          <CardDescription>
            Create at least one Faculty/School, Department, Program, Batch, Semester, and Section before enrolling students.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild>
            <Link href="/academics">Configure University Academics &rarr;</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const selectedProgram = programs.find((p) => p.id === form.programId) ?? programs[0];
  const selectedBatch =
    selectedProgram?.batches.find((b) => b.id === form.batchId) ?? selectedProgram?.batches[0];
  const sections =
    selectedBatch?.semesters.flatMap((s) =>
      s.sections.map((sec) => ({ id: sec.id, label: `Sem ${s.semesterNumber} - Section ${sec.name}` }))
    ) ?? [];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await registerStudentAction(form);
      toast.success(`Student admitted! Enrollment No: ${res.enrollmentNo}`);
      router.push(`/students/${res.id}`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Admission failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Card className="max-w-3xl mx-auto">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-primary" /> University Student Onboarding
            </CardTitle>
            <CardDescription>
              Step {step} of 3 • Generates Enrollment ID, APAAR/ABC ID, QR Signature &amp; Semester Invoice
            </CardDescription>
          </div>
          <div className="flex gap-1.5">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={`h-2.5 w-8 rounded-full ${step >= n ? "bg-primary" : "bg-muted"}`}
              />
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-5">
          {step === 1 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Full Name</Label>
                <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Student full name" />
              </div>
              <div className="space-y-1.5">
                <Label>Institutional Email</Label>
                <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="student@university.edu" />
              </div>
              <div className="space-y-1.5">
                <Label>Mobile Number</Label>
                <Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91..." />
              </div>
              <div className="space-y-1.5">
                <Label>APAAR / ABC ID (12-digit)</Label>
                <Input required className="font-mono" minLength={10} maxLength={16} value={form.apaarAbcId} onChange={(e) => setForm({ ...form, apaarAbcId: e.target.value })} placeholder="12-digit APAAR/ABC ID" />
              </div>
              <div className="space-y-1.5">
                <Label>Date of Birth</Label>
                <Input type="date" required value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Gender &amp; Blood Group</Label>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    className="h-9 rounded-md border border-input bg-background px-3 text-sm"
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  >
                    <option value="Female">Female</option>
                    <option value="Male">Male</option>
                    <option value="Other">Other</option>
                  </select>
                  <Input value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })} placeholder="O+" />
                </div>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Residential Address</Label>
                <Input required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Permanent / Residential address" />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Degree Program</Label>
                <select
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                  value={form.programId}
                  onChange={(e) => {
                    const p = programs.find((pr) => pr.id === e.target.value);
                    const b = p?.batches[0];
                    const sec = b?.semesters[0]?.sections[0];
                    setForm({
                      ...form,
                      programId: e.target.value,
                      batchId: b?.id ?? "",
                      sectionId: sec?.id ?? "",
                    });
                  }}
                >
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Batch</Label>
                <select
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                  value={form.batchId}
                  onChange={(e) => setForm({ ...form, batchId: e.target.value })}
                >
                  {selectedProgram?.batches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Semester &amp; Section</Label>
                <select
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                  value={form.sectionId}
                  onChange={(e) => setForm({ ...form, sectionId: e.target.value })}
                >
                  {sections.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Admission Quota / Category</Label>
                <select
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                  value={form.categoryQuota}
                  onChange={(e) => setForm({ ...form, categoryQuota: e.target.value as CategoryQuota })}
                >
                  {Object.values(CategoryQuota).map((q) => (
                    <option key={q} value={q}>{q}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Guardian Full Name</Label>
                  <Input required value={form.guardianName} onChange={(e) => setForm({ ...form, guardianName: e.target.value })} placeholder="Parent / Guardian name" />
                </div>
                <div className="space-y-1.5">
                  <Label>Relation</Label>
                  <Input required value={form.guardianRelation} onChange={(e) => setForm({ ...form, guardianRelation: e.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>Guardian Phone</Label>
                  <Input required value={form.guardianPhone} onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })} placeholder="+91..." />
                </div>
                <div className="space-y-1.5">
                  <Label>Guardian Email</Label>
                  <Input type="email" required value={form.guardianEmail} onChange={(e) => setForm({ ...form, guardianEmail: e.target.value })} placeholder="guardian@example.com" />
                </div>
              </div>

              <div className="rounded-xl border border-border p-4 space-y-2.5 bg-muted/30">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Document Verification Checklist
                </p>
                {[
                  { key: "marksheet10th", label: "10th Board Marksheet Verified" },
                  { key: "marksheet12th", label: "12th / Qualifying Marksheet Verified" },
                  { key: "idProof", label: "Government Photo ID Verified" },
                  { key: "transferCert", label: "Original Transfer / Migration Certificate" },
                  { key: "photo", label: "Student Photograph Ready" },
                ].map((doc) => (
                  <label key={doc.key} className="flex items-center gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(form[doc.key as keyof typeof form])}
                      onChange={(e) => setForm({ ...form, [doc.key]: e.target.checked })}
                      className="rounded border-input"
                    />
                    <span>{doc.label}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-between pt-4 border-t border-border">
            <Button type="button" variant="outline" disabled={step === 1} onClick={() => setStep((s) => s - 1)}>
              <ChevronLeft className="h-4 w-4 mr-1" /> Previous
            </Button>
            {step < 3 ? (
              <Button type="button" onClick={() => setStep((s) => s + 1)}>
                Next Step <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            ) : (
              <Button type="submit" disabled={submitting}>
                <CheckCircle2 className="h-4 w-4 mr-1.5" />
                {submitting ? "Enrolling..." : "Confirm Admission & Issue QR ID"}
              </Button>
            )}
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
