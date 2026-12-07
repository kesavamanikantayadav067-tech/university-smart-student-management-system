"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { History, KeyRound, ShieldCheck, User } from "lucide-react";
import {
  changePasswordAction,
  toggleTwoFactorAction,
  updateProfileAction,
} from "@/actions/profile";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ProfileClient({
  user,
  loginHistory,
}: {
  user: {
    name: string;
    email: string;
    phone: string;
    roleLabel: string;
    universityCode: string | null;
    twoFactorEnabled: boolean;
  };
  loginHistory: { id: string; email: string; status: string; createdAt: string }[];
}) {
  const [name, setName] = React.useState(user.name);
  const [phone, setPhone] = React.useState(user.phone);
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [twoFactor, setTwoFactor] = React.useState(user.twoFactorEnabled);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Profile &amp; Account Security</h1>
          <p className="text-sm text-muted-foreground">
            Manage personal details, strong password rotation, 2FA Email-OTP &amp; session login history
          </p>
        </div>
        {user.universityCode && (
          <Button asChild size="sm" variant="outline">
            <Link href="/grievances">DPDP Data Privacy Requests &rarr;</Link>
          </Button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <User className="h-4 w-4 text-primary" /> Profile Information
            </CardTitle>
            <CardDescription>
              Role: {user.roleLabel} {user.universityCode ? `• University: ${user.universityCode}` : "• Platform Root"}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await updateProfileAction({ name, phone });
                toast.success("Profile updated.");
              }}
              className="space-y-3"
            >
              <div>
                <Label>Email</Label>
                <Input disabled value={user.email} className="font-mono" />
              </div>
              <div>
                <Label>Full Name</Label>
                <Input required value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div>
                <Label>Phone</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
              <Button type="submit" size="sm">
                Save Profile
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-primary" /> Password &amp; 2FA Security
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-border p-3 bg-muted/30">
              <div>
                <p className="text-sm font-semibold flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" /> Two-Factor Authentication (Email OTP)
                </p>
                <p className="text-xs text-muted-foreground">Require 6-digit OTP verification on login</p>
              </div>
              <Button
                size="sm"
                variant={twoFactor ? "default" : "outline"}
                onClick={async () => {
                  const next = !twoFactor;
                  await toggleTwoFactorAction(next);
                  setTwoFactor(next);
                  toast.success(`2FA ${next ? "enabled" : "disabled"}.`);
                }}
              >
                {twoFactor ? "Enabled" : "Enable 2FA"}
              </Button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await changePasswordAction({ currentPassword, newPassword });
                  toast.success("Password changed & logged to AuditLog.");
                  setCurrentPassword("");
                  setNewPassword("");
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : "Failed");
                }
              }}
              className="space-y-2.5"
            >
              <div>
                <Label>Current Password</Label>
                <Input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
              </div>
              <div>
                <Label>New Strong Password (8+ chars, upper, lower, number, symbol)</Label>
                <Input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              </div>
              <Button type="submit" size="sm" variant="outline">
                Update Password
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <History className="h-4 w-4 text-primary" /> Recent Login History
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/50 uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 text-left">Timestamp</th>
                <th className="px-4 py-2.5 text-left">Email</th>
                <th className="px-4 py-2.5 text-left">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {loginHistory.map((h) => (
                <tr key={h.id}>
                  <td className="px-4 py-2.5 font-mono">{formatDateTime(h.createdAt)}</td>
                  <td className="px-4 py-2.5 font-mono">{h.email}</td>
                  <td className="px-4 py-2.5">
                    <Badge variant={h.status === "SUCCESS" ? "success" : "warning"}>{h.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
