"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function RegisterFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("activate");

  const [form, setForm] = React.useState({
    name: "",
    email: "",
    phone: "+919845000099",
    password: "",
    accountType: "PARENT" as "PARENT" | "STUDENT",
    linkedEnrollmentNo: "UNI-2025-CSE-0101",
  });
  const [activationToken, setActivationToken] = React.useState<string | null>(initialToken);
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
      setActivationToken(data.sandboxActivationToken);
      toast.success("Account registered! Activate using the verification button below.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  const handleActivate = async () => {
    if (!activationToken) return;
    setLoading(true);
    try {
      const res = await fetch("/api/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: activationToken }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Activation failed");
      toast.success(`Account ${data.email} activated! You can now sign in.`);
      router.push("/login");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Activation failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 via-blue-50/30 to-slate-100 dark:from-[#070a11] dark:via-[#0b1120] dark:to-[#070a11] p-4">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <UserPlus className="h-5 w-5 text-primary" /> Create Account &amp; Verify Email
          </CardTitle>
          <CardDescription>
            Register as a Parent/Guardian or Student and verify your institutional account
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {activationToken ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 text-xs space-y-1.5">
                <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Verification Email Logged (Sandbox Token Ready)
                </p>
                <p className="font-mono break-all text-muted-foreground">Token: {activationToken}</p>
              </div>
              <Button className="w-full" onClick={handleActivate} disabled={loading}>
                <CheckCircle2 className="h-4 w-4 mr-1.5" />
                {loading ? "Activating..." : "Activate & Verify Account"}
              </Button>
            </div>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3">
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
                <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Meera Sharma" />
              </div>
              <div>
                <Label>Email Address</Label>
                <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="meera.parent@example.com" />
              </div>
              <div>
                <Label>Mobile Phone</Label>
                <Input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              {form.accountType === "PARENT" && (
                <div>
                  <Label>Child Enrollment No (Optional Link)</Label>
                  <Input className="font-mono" value={form.linkedEnrollmentNo} onChange={(e) => setForm({ ...form, linkedEnrollmentNo: e.target.value })} />
                </div>
              )}
              <div>
                <Label>Password (min 6 chars)</Label>
                <Input type="password" required minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Registering..." : "Register & Send Verification"}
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
