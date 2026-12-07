"use client";

import * as React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function RegisterFormInner() {
  const searchParams = useSearchParams();
  const initialUni = searchParams.get("uni") || "";

  const [form, setForm] = React.useState({
    universityCode: initialUni.toUpperCase(),
    name: "",
    email: "",
    phone: "",
    password: "",
    accountType: "PARENT" as "PARENT" | "STUDENT",
    linkedEnrollmentNo: "",
    parentAccessCode: "",
    consentAccepted: false,
  });
  const [registeredMsg, setRegisteredMsg] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Registration failed");
      setRegisteredMsg(data.message);
      toast.success("Account registered! Check your email to activate.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 via-blue-50/30 to-slate-100 dark:from-[#070a11] dark:via-[#0b1120] dark:to-[#070a11] p-4">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <UserPlus className="h-5 w-5 text-primary" /> Institutional Account Registration
          </CardTitle>
          <CardDescription>
            Register within your university using your verified University Code
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {registeredMsg ? (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 text-sm space-y-3">
              <div className="flex items-center gap-2 font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4" /> Activation Link Dispatched
              </div>
              <p className="text-xs text-muted-foreground">{registeredMsg}</p>
              <Button asChild className="w-full" size="sm">
                <Link href="/activate">Enter Activation Token &rarr;</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3">
              <div>
                <Label>University Code</Label>
                <Input
                  required
                  className="font-mono uppercase"
                  value={form.universityCode}
                  onChange={(e) => setForm({ ...form, universityCode: e.target.value.toUpperCase() })}
                  placeholder="Enter University Code"
                />
              </div>
              <div>
                <Label>Account Role</Label>
                <select
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                  value={form.accountType}
                  onChange={(e) => setForm({ ...form, accountType: e.target.value as "PARENT" | "STUDENT" })}
                >
                  <option value="PARENT">Parent / Guardian</option>
                  <option value="STUDENT">Student</option>
                </select>
              </div>
              <div>
                <Label>Full Name</Label>
                <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Full Name" />
              </div>
              <div>
                <Label>Email Address</Label>
                <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="email@example.com" />
              </div>
              <div>
                <Label>Mobile Phone</Label>
                <Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91..." />
              </div>
              {form.accountType === "PARENT" && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <Label>Student Enrollment No</Label>
                    <Input
                      value={form.linkedEnrollmentNo}
                      onChange={(e) => setForm({ ...form, linkedEnrollmentNo: e.target.value })}
                      placeholder="Enrollment ID"
                    />
                  </div>
                  <div>
                    <Label>Parent Access Code</Label>
                    <Input
                      value={form.parentAccessCode}
                      onChange={(e) => setForm({ ...form, parentAccessCode: e.target.value })}
                      placeholder="Access Code"
                    />
                  </div>
                </div>
              )}
              <div>
                <Label>Password (8+ chars, upper, lower, number, symbol)</Label>
                <Input
                  type="password"
                  required
                  minLength={8}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
              </div>
              <label className="flex items-start gap-2 text-xs text-muted-foreground">
                <input
                  type="checkbox"
                  checked={form.consentAccepted}
                  onChange={(e) => setForm({ ...form, consentAccepted: e.target.checked })}
                  className="mt-0.5"
                />
                <span>
                  I consent to institutional account processing under the{" "}
                  <Link href="/privacy" className="underline text-primary">DPDP Act, 2023 Privacy Notice</Link>.
                </span>
              </label>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Registering..." : "Create Account"}
              </Button>
            </form>
          )}

          <div className="pt-2 text-center">
            <Link href="/login" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Sign In
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <React.Suspense fallback={null}>
      <RegisterFormInner />
    </React.Suspense>
  );
}
