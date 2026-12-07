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
  const [email, setEmail] = React.useState("");
  const [sandboxLink, setSandboxLink] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      if (data.sandboxResetUrl) setSandboxLink(data.sandboxResetUrl);
      toast.success("Password reset email logged!");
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
          <CardDescription>Request a secure cryptographic password reset token</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <Label>Institutional Email</Label>
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="student1@vanguard.edu.in" />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Generating Token..." : "Send Reset Link"}
            </Button>
          </form>

          {sandboxLink && (
            <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-3 text-xs space-y-1.5">
              <p className="font-semibold text-blue-600 dark:text-blue-400">Sandbox Reset Link Ready:</p>
              <Link href={sandboxLink} className="font-mono underline break-all block">
                {sandboxLink}
              </Link>
            </div>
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
