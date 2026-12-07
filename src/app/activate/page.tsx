"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function ActivateInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [token, setToken] = React.useState(() => searchParams.get("token") || "");
  const [loading, setLoading] = React.useState(false);

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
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
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <KeyRound className="h-5 w-5 text-primary" /> Account Activation
          </CardTitle>
          <CardDescription>Verify your activation token to enable your account</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleActivate} className="space-y-3">
            <div>
              <Label>Activation Token</Label>
              <Input required className="font-mono" value={token} onChange={(e) => setToken(e.target.value)} />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              <CheckCircle2 className="h-4 w-4 mr-1.5" />
              {loading ? "Activating..." : "Activate Account"}
            </Button>
          </form>
          <div className="text-center">
            <Link href="/login" className="text-xs text-primary hover:underline">Return to Sign In</Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function ActivatePage() {
  return (
    <React.Suspense fallback={null}>
      <ActivateInner />
    </React.Suspense>
  );
}
