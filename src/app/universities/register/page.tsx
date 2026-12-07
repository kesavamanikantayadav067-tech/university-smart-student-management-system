"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, Building2, CheckCircle2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function RegisterUniversityPage() {
  const [form, setForm] = React.useState({
    name: "",
    shortName: "",
    code: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    website: "",
    registrarName: "",
    accreditation: "UGC Recognized",
    primaryColor: "#1d4ed8",
    adminName: "",
    adminEmail: "",
    adminPassword: "",
    consentAccepted: false,
  });
  const [submitting, setSubmitting] = React.useState(false);
  const [submittedResult, setSubmittedResult] = React.useState<{
    universityCode: string;
    message: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch("/api/universities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Registration failed");
      setSubmittedResult({ universityCode: data.universityCode, message: data.message });
      toast.success("University onboarding request submitted!");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to register university");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-slate-100 dark:from-[#070a11] dark:to-[#0d1424] p-4 sm:p-8 flex items-center justify-center">
      <Card className="w-full max-w-3xl shadow-xl">
        <CardHeader>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl">
                <Building2 className="h-5 w-5 text-primary" /> University Registration &amp; Onboarding
              </CardTitle>
              <CardDescription>
                Register an institution to obtain a dedicated, isolated multi-tenant environment
              </CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/login">
                <ArrowLeft className="h-3.5 w-3.5 mr-1.5" /> Back to Sign In
              </Link>
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {submittedResult ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-6 text-center space-y-3">
              <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
              <h2 className="text-lg font-bold">Registration Submitted for Review</h2>
              <p className="text-sm text-muted-foreground">{submittedResult.message}</p>
              <p className="text-xs font-mono">
                Assigned University Code: <strong>{submittedResult.universityCode}</strong> • Login URL after approval:{" "}
                <Link href={`/u/${submittedResult.universityCode.toLowerCase()}/login`} className="underline text-primary">
                  /u/{submittedResult.universityCode.toLowerCase()}/login
                </Link>
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label>Official University Name</Label>
                  <Input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="National Institute of Engineering & Sciences"
                  />
                </div>
                <div>
                  <Label>Short Name / Display Title</Label>
                  <Input
                    required
                    value={form.shortName}
                    onChange={(e) => setForm({ ...form, shortName: e.target.value })}
                    placeholder="NIES University"
                  />
                </div>
                <div>
                  <Label>Unique University Code (e.g., NIES-2026)</Label>
                  <Input
                    required
                    className="font-mono uppercase"
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                    placeholder="NIES-2026"
                  />
                </div>
                <div>
                  <Label>Official University Email</Label>
                  <Input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="registrar@university.edu"
                  />
                </div>
                <div>
                  <Label>Official Contact Number</Label>
                  <Input
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+91-80-22001100"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label>Complete Campus Address</Label>
                  <Input
                    required
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="Campus Road, Sector 4"
                  />
                </div>
                <div>
                  <Label>City</Label>
                  <Input
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="Bengaluru"
                  />
                </div>
                <div>
                  <Label>State</Label>
                  <Input
                    required
                    value={form.state}
                    onChange={(e) => setForm({ ...form, state: e.target.value })}
                    placeholder="Karnataka"
                  />
                </div>
                <div>
                  <Label>Official Website URL</Label>
                  <Input
                    type="url"
                    value={form.website}
                    onChange={(e) => setForm({ ...form, website: e.target.value })}
                    placeholder="https://university.edu"
                  />
                </div>
                <div>
                  <Label>Registrar / Authorized Officer Name</Label>
                  <Input
                    required
                    value={form.registrarName}
                    onChange={(e) => setForm({ ...form, registrarName: e.target.value })}
                    placeholder="Dr. K. Subramanian"
                  />
                </div>
                <div>
                  <Label>Accreditation / Regulatory Info</Label>
                  <Input
                    value={form.accreditation}
                    onChange={(e) => setForm({ ...form, accreditation: e.target.value })}
                    placeholder="NAAC A+ | UGC Approved"
                  />
                </div>
                <div>
                  <Label>Primary Brand Color</Label>
                  <div className="flex gap-2">
                    <Input
                      type="color"
                      className="w-14 p-1"
                      value={form.primaryColor}
                      onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                    />
                    <Input
                      className="font-mono"
                      value={form.primaryColor}
                      onChange={(e) => setForm({ ...form, primaryColor: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-border pt-4 space-y-4">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck className="h-4 w-4 text-primary" /> Primary University Administrator Account
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label>University Admin Full Name</Label>
                    <Input
                      required
                      value={form.adminName}
                      onChange={(e) => setForm({ ...form, adminName: e.target.value })}
                      placeholder="Prof. Meenakshi Rao"
                    />
                  </div>
                  <div>
                    <Label>University Admin Login Email</Label>
                    <Input
                      type="email"
                      required
                      value={form.adminEmail}
                      onChange={(e) => setForm({ ...form, adminEmail: e.target.value })}
                      placeholder="admin@university.edu"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Label>Admin Password (8+ chars, upper, lower, number, symbol)</Label>
                    <Input
                      type="password"
                      required
                      value={form.adminPassword}
                      onChange={(e) => setForm({ ...form, adminPassword: e.target.value })}
                      placeholder="Strong password"
                    />
                  </div>
                </div>
              </div>

              <label className="flex items-start gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={form.consentAccepted}
                  onChange={(e) => setForm({ ...form, consentAccepted: e.target.checked })}
                  className="mt-0.5"
                />
                <span>
                  I confirm that I am authorized to register this institution and consent to institutional data
                  processing in accordance with the <Link href="/privacy" className="underline text-primary">Privacy Notice (DPDP Act, 2023)</Link>.
                </span>
              </label>

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? "Submitting Application..." : "Submit University Onboarding Application"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
