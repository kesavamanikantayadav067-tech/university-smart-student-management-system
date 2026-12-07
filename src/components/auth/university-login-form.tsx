"use client";

import * as React from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowRight,
  Building2,
  GraduationCap,
  Lock,
  Mail,
  Shield,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface PublicUniversityOption {
  id: string;
  name: string;
  shortName: string;
  code: string;
  slug: string;
  city: string;
  state: string;
  logoUrl: string | null;
  headerImageUrl?: string | null;
  primaryColor: string;
  accreditation: string;
}

export function UniversityLoginForm({
  platformName,
  platformLogoUrl,
  universities = [],
  lockedUniversity,
  hasSuperAdmin = true,
}: {
  platformName: string;
  platformLogoUrl?: string | null;
  universities?: PublicUniversityOption[];
  lockedUniversity?: PublicUniversityOption | null;
  hasSuperAdmin?: boolean;
}) {
  const router = useRouter();
  const [loginMode, setLoginMode] = React.useState<"UNIVERSITY" | "PLATFORM">("UNIVERSITY");
  const [universityCode, setUniversityCode] = React.useState(lockedUniversity?.code ?? "");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [otp, setOtp] = React.useState("");
  const [needsOtp, setNeedsOtp] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  const selectedUni = React.useMemo(() => {
    if (lockedUniversity) return lockedUniversity;
    const code = universityCode.trim().toUpperCase();
    if (!code) return null;
    return universities.find((u) => u.code.toUpperCase() === code || u.slug.toUpperCase() === code) ?? null;
  }, [lockedUniversity, universityCode, universities]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginMode === "UNIVERSITY" && !universityCode.trim()) {
      toast.error("Please enter or select your University Code.");
      return;
    }

    setLoading(true);
    try {
      const res = await signIn("credentials", {
        email,
        password,
        universityCode: loginMode === "UNIVERSITY" ? universityCode.trim().toUpperCase() : "",
        loginMode,
        otp: otp || "",
        redirect: false,
      });

      if (res?.error) {
        const code = res.code || res.error;
        if (code.includes("2FA_REQUIRED")) {
          setNeedsOtp(true);
          const otpRes = await fetch("/api/auth/send-otp", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email, password }),
          });
          const otpJson = await otpRes.json();
          toast.info(otpJson.message || "2FA verification code sent to your email.");
        } else if (code.includes("UNIVERSITY_NOT_FOUND")) {
          toast.error("University code not found. Verify your institutional code.");
        } else if (code.includes("UNIVERSITY_PENDING")) {
          toast.error("This university registration is still pending Super Admin approval.");
        } else if (code.includes("UNIVERSITY_SUSPENDED")) {
          toast.error("This university environment is currently suspended.");
        } else if (code.includes("CROSS_TENANT_DENIED")) {
          toast.error("Access denied: Account does not belong to the selected university.");
        } else if (code.includes("ACCOUNT_LOCKED")) {
          toast.error("Account temporarily locked due to multiple failed attempts. Try again in 15 minutes.");
        } else if (code.includes("ACCOUNT_INACTIVE")) {
          toast.error("Account is inactive or awaiting email verification.");
        } else if (code.includes("RATE_LIMITED")) {
          toast.error("Too many login attempts. Please wait a minute.");
        } else {
          toast.error("Invalid credentials or university code.");
        }
      } else {
        toast.success(
          loginMode === "PLATFORM"
            ? "Signed into Platform Super Admin Console"
            : `Authenticated into ${selectedUni?.shortName || universityCode.toUpperCase()}`
        );
        router.push(loginMode === "PLATFORM" ? "/super-admin" : "/dashboard");
        router.refresh();
      }
    } catch {
      toast.error("Authentication failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const brandColor = selectedUni?.primaryColor || "#1d4ed8";

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 via-blue-50/30 to-slate-100 dark:from-[#070a11] dark:via-[#0b1120] dark:to-[#070a11] p-4 sm:p-8">
      <div className="w-full max-w-5xl grid gap-8 lg:grid-cols-12 items-center">
        <div className="lg:col-span-6 space-y-5">
          {selectedUni?.headerImageUrl && (
            <div className="overflow-hidden rounded-2xl border border-border shadow-sm h-32">
              <img
                src={selectedUni.headerImageUrl}
                alt={selectedUni.name}
                className="h-full w-full object-cover"
              />
            </div>
          )}

          <div className="flex items-center gap-3.5">
            {selectedUni?.logoUrl || platformLogoUrl ? (
              <img
                src={selectedUni?.logoUrl || platformLogoUrl || ""}
                alt={selectedUni?.name || platformName}
                className="h-14 w-14 rounded-2xl border border-border object-cover bg-white p-1 shadow-sm"
              />
            ) : (
              <div
                className="flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-md"
                style={{ backgroundColor: brandColor }}
              >
                {selectedUni ? <GraduationCap className="h-7 w-7" /> : <Building2 className="h-7 w-7" />}
              </div>
            )}
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                {platformName}
              </p>
              <h1 className="text-2xl font-bold tracking-tight">
                {selectedUni ? selectedUni.name : "Multi-University Institutional Portal"}
              </h1>
              {selectedUni && (
                <p className="text-xs text-muted-foreground">
                  Code: <span className="font-mono font-semibold">{selectedUni.code}</span> • {selectedUni.city},{" "}
                  {selectedUni.state} • {selectedUni.accreditation}
                </p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card/80 p-4 space-y-2.5 text-xs text-muted-foreground">
            <div className="flex items-center gap-2 text-foreground font-semibold">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Strict Multi-Tenant University Isolation
            </div>
            <p>
              Every university runs in a strictly isolated tenant environment. Accounts, student records, attendance,
              examinations, and financial ledgers are verified against your university boundary on every request.
            </p>
          </div>

          {!lockedUniversity && (
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline">
                <Link href="/universities">Browse Registered Universities &rarr;</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/universities/register">Register New University</Link>
              </Button>
              {!hasSuperAdmin && (
                <Button asChild size="sm" variant="default">
                  <Link href="/setup">Initial Platform Super Admin Setup</Link>
                </Button>
              )}
            </div>
          )}

          {lockedUniversity && (
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline">
                <Link href={`/apply?uni=${encodeURIComponent(lockedUniversity.code)}`}>
                  Online Student Admission &rarr;
                </Link>
              </Button>
              <Button asChild size="sm" variant="ghost">
                <Link href="/login">Switch University</Link>
              </Button>
            </div>
          )}
        </div>

        <Card className="lg:col-span-6 shadow-xl border-border/80">
          <CardHeader className="space-y-3">
            {!lockedUniversity && (
              <div className="grid grid-cols-2 rounded-lg bg-muted p-1 text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setLoginMode("UNIVERSITY")}
                  className={`rounded-md py-1.5 transition-colors cursor-pointer ${
                    loginMode === "UNIVERSITY" ? "bg-background shadow-xs text-foreground" : "text-muted-foreground"
                  }`}
                >
                  University Login
                </button>
                <button
                  type="button"
                  onClick={() => setLoginMode("PLATFORM")}
                  className={`rounded-md py-1.5 transition-colors flex items-center justify-center gap-1 cursor-pointer ${
                    loginMode === "PLATFORM" ? "bg-background shadow-xs text-foreground" : "text-muted-foreground"
                  }`}
                >
                  <Shield className="h-3.5 w-3.5" /> Super Admin
                </button>
              </div>
            )}
            <div>
              <CardTitle className="text-xl">
                {loginMode === "PLATFORM"
                  ? "Platform Super Admin Sign In"
                  : selectedUni
                  ? `${selectedUni.shortName} Sign In`
                  : "University Member Sign In"}
              </CardTitle>
              <CardDescription>
                {loginMode === "PLATFORM"
                  ? "Central platform governance, university approvals, and security monitoring"
                  : "Enter your university code and verified institutional credentials"}
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {loginMode === "UNIVERSITY" && !lockedUniversity && (
                <div className="space-y-1.5">
                  <Label>University Code</Label>
                  {universities.length > 0 && (
                    <select
                      className="mb-1.5 h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                      value={selectedUni?.code || ""}
                      onChange={(e) => setUniversityCode(e.target.value)}
                    >
                      <option value="">-- Select Registered University or Type Code Below --</option>
                      {universities.map((u) => (
                        <option key={u.id} value={u.code}>
                          {u.code} — {u.name} ({u.city})
                        </option>
                      ))}
                    </select>
                  )}
                  <Input
                    required
                    value={universityCode}
                    onChange={(e) => setUniversityCode(e.target.value.toUpperCase())}
                    placeholder="e.g., MIT-BLR"
                    className="font-mono uppercase"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label>Institutional Email</Label>
                <div className="relative">
                  <Mail className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
                  <Input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-9"
                    placeholder="name@university.edu"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Password</Label>
                <div className="relative">
                  <Lock className="h-4 w-4 absolute left-3 top-3 text-muted-foreground" />
                  <Input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9"
                    placeholder="••••••••"
                  />
                </div>
              </div>

              {needsOtp && (
                <div className="space-y-1.5 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3">
                  <Label className="text-amber-600 dark:text-amber-400">6-Digit 2FA Verification Code</Label>
                  <Input
                    required
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="Enter 6-digit OTP sent to your email"
                    className="font-mono"
                  />
                </div>
              )}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Authenticating..." : "Sign In Securely"}
                <ArrowRight className="h-4 w-4 ml-1.5" />
              </Button>
            </form>

            <div className="mt-4 pt-4 border-t border-border flex flex-wrap items-center justify-between gap-2 text-xs">
              <Link href="/forgot-password" className="text-primary hover:underline">
                Forgot Password?
              </Link>
              <Link
                href={selectedUni ? `/register?uni=${encodeURIComponent(selectedUni.code)}` : "/register"}
                className="text-primary hover:underline"
              >
                Student / Parent Registration &rarr;
              </Link>
            </div>

            <p className="mt-3 text-[11px] text-muted-foreground">
              Protected under institutional RBAC and the Digital Personal Data Protection Act, 2023.{" "}
              <Link href="/privacy" className="underline">
                Privacy Notice
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
