"use client";

import * as React from "react";
import { toast } from "sonner";
import { Download, Save, Settings } from "lucide-react";
import { updateInstitutionSettingsAction } from "@/actions/settings";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SettingsClient({
  initial,
}: {
  initial: {
    institutionName: string;
    shortName: string;
    address: string;
    contactEmail: string;
    contactPhone: string;
    academicYearLabel: string;
    minAttendancePct: number;
    notificationsEnabled: boolean;
  };
}) {
  const [form, setForm] = React.useState(initial);
  const [saving, setSaving] = React.useState(false);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Settings className="h-6 w-6 text-primary" /> Institutional Administration Settings
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure university identity, academic year, attendance rules, notifications &amp; database backups
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <a href="/api/admin/backup">
            <Download className="h-4 w-4 mr-1.5" /> Download JSON Backup
          </a>
        </Button>
      </div>

      <Card className="max-w-3xl">
        <CardHeader>
          <CardTitle className="text-base">Institution Profile &amp; Governance Rules</CardTitle>
          <CardDescription>Persisted to PostgreSQL InstitutionSetting &amp; logged to AuditLog</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSaving(true);
              try {
                await updateInstitutionSettingsAction(form);
                toast.success("Institution settings saved!");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Failed to save settings");
              } finally {
                setSaving(false);
              }
            }}
            className="grid gap-4 sm:grid-cols-2"
          >
            <div className="sm:col-span-2"><Label>Institution Full Name</Label><Input required value={form.institutionName} onChange={(e) => setForm({ ...form, institutionName: e.target.value })} /></div>
            <div><Label>Short Name</Label><Input required value={form.shortName} onChange={(e) => setForm({ ...form, shortName: e.target.value })} /></div>
            <div><Label>Academic Year</Label><Input required value={form.academicYearLabel} onChange={(e) => setForm({ ...form, academicYearLabel: e.target.value })} /></div>
            <div className="sm:col-span-2"><Label>Campus Address</Label><Input required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
            <div><Label>Contact Email</Label><Input type="email" required value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} /></div>
            <div><Label>Contact Phone</Label><Input required value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} /></div>
            <div><Label>Min Attendance Eligibility (%)</Label><Input type="number" min={50} max={95} value={form.minAttendancePct} onChange={(e) => setForm({ ...form, minAttendancePct: Number(e.target.value) })} /></div>
            <label className="flex items-center gap-2 text-sm pt-6">
              <input type="checkbox" checked={form.notificationsEnabled} onChange={(e) => setForm({ ...form, notificationsEnabled: e.target.checked })} />
              Enable Automated WhatsApp &amp; Email Alerts
            </label>
            <div className="sm:col-span-2 pt-2">
              <Button type="submit" disabled={saving}><Save className="h-4 w-4 mr-1.5" /> {saving ? "Saving..." : "Save Configuration"}</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
