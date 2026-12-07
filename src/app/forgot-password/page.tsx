"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { ArrowLeft, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function ForgotPasswordPage() {
  const [universityCode, setUniversityCode] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [submitted, setSubmitted] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, universityCode: universityCode || undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setSubmitted(true);
      toast.success(data.message || "Reset instructions sent.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-[#070a11] dark:to-[#0d1424] p-4">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <KeyRound className="h-5 w-5 text-primary" /> Forgot Password
          </CardTitle>
          <CardDescription>Request a time-limited cryptographic password reset link</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {submitted ? (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs text-muted-foreground space-y-2">
              <p>If a matching active account exists, reset instructions have been dispatched to your email.</p>
              <Link href="/reset-password" className="text-primary underline block">
                Have a reset token? Reset password here &rarr;
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <Label>University Code (Optional for Super Admin)</Label>
                <Input
                  className="font-mono uppercase"
                  value={universityCode}
                  onChange={(e) => setUniversityCode(e.target.value.toUpperCase())}
                  placeholder="e.g., NIES-2026"
                />
              </div>
              <div>
                <Label>Registered Email</Label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@university.edu"
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Dispatching..." : "Send Reset Instructions"}
              </Button>
            </form>
          )}

          <div className="text-center">
            <Link href="/login" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
              <ArrowLeft className="h-3.5 w-3.5" /> Return to Sign In
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
