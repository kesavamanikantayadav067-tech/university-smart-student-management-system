"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Shield, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function InitialPlatformSetupPage() {
  const router = useRouter();
  const [initialized, setInitialized] = React.useState<boolean | null>(null);
  const [form, setForm] = React.useState({
    platformName: "UNIVERSITY SMART STUDENT MANAGEMENT SYSTEM",
    shortName: "UniSmart SMS",
    name: "",
    email: "",
    phone: "",
    password: "",
  });
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    fetch("/api/setup")
      .then((r) => r.json())
      .then((d) => setInitialized(Boolean(d.initialized)))
      .catch(() => setInitialized(false));
  }, []);

  if (initialized === null) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">Checking platform state...</div>;
  }

  if (initialized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" /> Platform Already Initialized
            </CardTitle>
            <CardDescription>
              A Platform Super Admin account already exists. Initial setup is locked for security.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild className="w-full">
              <Link href="/login">Go to Sign In</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-[#070a11] dark:to-[#0d1424] p-4">
      <Card className="w-full max-w-lg shadow-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <Shield className="h-5 w-5 text-primary" /> Platform Super Admin Setup
          </CardTitle>
          <CardDescription>
            Initialize platform branding and create the first root Platform Super Admin account
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSubmitting(true);
              try {
                const res = await fetch("/api/setup", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(form),
                });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || "Setup failed");
                toast.success("Platform Super Admin created! Sign in via the Super Admin tab.");
                router.push("/login");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Failed");
              } finally {
                setSubmitting(false);
              }
            }}
            className="space-y-4"
          >
            <div>
              <Label>Platform Full Name</Label>
              <Input
                required
                value={form.platformName}
                onChange={(e) => setForm({ ...form, platformName: e.target.value })}
              />
            </div>
            <div>
              <Label>Platform Short Name</Label>
              <Input
                required
                value={form.shortName}
                onChange={(e) => setForm({ ...form, shortName: e.target.value })}
              />
            </div>
            <div>
              <Label>Super Admin Name</Label>
              <Input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Platform Administrator"
              />
            </div>
            <div>
              <Label>Super Admin Email</Label>
              <Input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="superadmin@platform.edu"
              />
            </div>
            <div>
              <Label>Phone Number (Optional)</Label>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+919000000000"
              />
            </div>
            <div>
              <Label>Strong Password (8+ chars, upper, lower, digit, symbol)</Label>
              <Input
                type="password"
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? "Initializing Platform..." : "Initialize Platform & Super Admin"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
