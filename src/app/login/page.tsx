"use client";

import * as React from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowRight,
  Award,
  BedDouble,
  BookOpen,
  Briefcase,
  Building2,
  Bus,
  CreditCard,
  GraduationCap,
  Library,
  Lock,
  Mail,
  Shield,
  ShieldCheck,
  UserCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const DEMO_ACCOUNTS = [
  { role: "Super Admin", email: "registrar@vanguard.edu.in", icon: Shield, color: "text-blue-600" },
  { role: "College Admin", email: "college.admin@vanguard.edu.in", icon: Building2, color: "text-sky-600" },
  { role: "Principal / Director", email: "principal@vanguard.edu.in", icon: Award, color: "text-purple-600" },
  { role: "Department Head", email: "hod.cse@vanguard.edu.in", icon: BookOpen, color: "text-emerald-600" },
  { role: "Faculty / Teacher", email: "faculty.dbms@vanguard.edu.in", icon: UserCheck, color: "text-teal-600" },
  { role: "Accountant", email: "finance@vanguard.edu.in", icon: CreditCard, color: "text-amber-600" },
  { role: "Exam Controller", email: "exam.controller@vanguard.edu.in", icon: ShieldCheck, color: "text-cyan-600" },
  { role: "Librarian", email: "librarian@vanguard.edu.in", icon: Library, color: "text-orange-600" },
  { role: "Hostel Warden", email: "hostel.warden@vanguard.edu.in", icon: BedDouble, color: "text-pink-600" },
  { role: "Transport Mgr", email: "transport@vanguard.edu.in", icon: Bus, color: "text-lime-600" },
  { role: "Placement Officer", email: "placement@vanguard.edu.in", icon: Briefcase, color: "text-indigo-600" },
  { role: "Parent / Guardian", email: "parent1@vanguard.edu.in", icon: Users, color: "text-fuchsia-600" },
  { role: "Student (Good)", email: "student1@vanguard.edu.in", icon: GraduationCap, color: "text-violet-600" },
  { role: "Student (At-Risk)", email: "student2@vanguard.edu.in", icon: GraduationCap, color: "text-rose-600" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [otp, setOtp] = React.useState("");
  const [needsOtp, setNeedsOtp] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  const performSignIn = async (userEmail: string, userPassword: string, userOtp?: string) => {
    setLoading(true);
    try {
      const res = await signIn("credentials", {
        email: userEmail,
        password: userPassword,
        otp: userOtp || "",
        redirect: false,
      });

      if (res?.error) {
        if (res.code === "2FA_REQUIRED" || res.error.includes("2FA_REQUIRED")) {
          setNeedsOtp(true);
          const otpRes = await fetch("/api/auth/send-otp", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: userEmail, password: userPassword }),
          });
          const otpJson = await otpRes.json();
          toast.info(`2FA OTP Required. Sandbox OTP: ${otpJson.sandboxOtpPreview || "Check logs"}`);
        } else {
          toast.error("Invalid credentials or account inactive.");
        }
      } else {
        toast.success("Authenticated into Vanguard University ERP");
        router.push("/dashboard");
        router.refresh();
      }
    } catch {
      toast.error("Authentication failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performSignIn(email, password, otp);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 via-blue-50/30 to-slate-100 dark:from-[#070a11] dark:via-[#0b1120] dark:to-[#070a11] p-4 sm:p-8">
      <div className="w-full max-w-6xl grid gap-8 lg:grid-cols-12 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-md">
                <Building2 className="h-6 w-6" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Vanguard University SMS</h1>
                <p className="text-xs font-mono text-muted-foreground">
                  13 INSTITUTIONAL ROLES • POSTGRESQL • CRYPTOGRAPHIC RBAC
                </p>
              </div>
            </div>
            <Button asChild size="sm" variant="outline">
              <Link href="/apply">Online Admission Application &rarr;</Link>
            </Button>
          </div>

          <div>
            <h2 className="text-sm font-semibold">Quick Role Switcher / Demo Login (Password: Password123!)</h2>
            <p className="text-xs text-muted-foreground">
              Click any institutional role below to test its dedicated portal and permissions.
            </p>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
            {DEMO_ACCOUNTS.map((acc) => {
              const Icon = acc.icon;
              return (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword("Password123!");
                    performSignIn(acc.email, "Password123!");
                  }}
                  className="w-full text-left rounded-xl border border-border bg-card p-2.5 shadow-xs transition-all hover:border-primary/60 hover:shadow-sm flex items-center justify-between gap-2 cursor-pointer disabled:opacity-60"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="rounded-lg bg-muted p-1.5 shrink-0">
                      <Icon className={`h-4 w-4 ${acc.color}`} />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-xs truncate">{acc.role}</div>
                      <div className="text-[10px] font-mono text-muted-foreground truncate">
                        {acc.email}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                </button>
              );
            })}
          </div>
        </div>

        <Card className="lg:col-span-5 shadow-xl border-border">
          <CardHeader>
            <CardTitle className="text-xl">Institutional Sign In</CardTitle>
            <CardDescription>
              Sign in with email &amp; password, or click any role card on the left.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">University Email</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="registrar@vanguard.edu.in"
                    className="pl-9"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between items-center">
                  <Label htmlFor="password">Password</Label>
                  <Link href="/forgot-password" className="text-xs text-primary hover:underline">
                    Forgot password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="pl-9"
                  />
                </div>
              </div>

              {needsOtp && (
                <div className="space-y-1.5">
                  <Label htmlFor="otp">2FA Verification OTP</Label>
                  <Input
                    id="otp"
                    required
                    className="font-mono"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="6-digit OTP"
                  />
                </div>
              )}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Authenticating..." : "Sign In to ERP Portal"}
              </Button>
            </form>

            <div className="flex items-center justify-between text-xs pt-2 border-t border-border">
              <Link href="/register" className="text-primary hover:underline font-medium">
                New Parent / Student? Register
              </Link>
              <Link href="/apply" className="text-muted-foreground hover:text-foreground">
                Apply for Admission
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
