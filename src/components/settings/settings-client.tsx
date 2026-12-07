"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, ExternalLink, LifeBuoy, Save, Settings } from "lucide-react";
import { updateInstitutionSettingsAction } from "@/actions/settings";
import { submitUniversitySupportRequestAction } from "@/actions/grievances";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PhotoUploader } from "@/components/ui/photo-uploader";

export function SettingsClient({
  universityCode,
  universitySlug,
  initial,
  supportTickets,
}: {
  universityCode: string;
  universitySlug: string;
  initial: {
    institutionName: string;
    shortName: string;
    address: string;
    city: string;
    state: string;
    website: string;
    registrarName: string;
    accreditation: string;
    contactEmail: string;
    contactPhone: string;
    academicYearLabel: string;
    minAttendancePct: number;
    notificationsEnabled: boolean;
    primaryColor: string;
    secondaryColor: string;
    logoUrl: string | null;
    headerImageUrl: string | null;
    razorpayKeyId: string;
    stripePublishableKey: string;
    hasRazorpaySecret: boolean;
    hasStripeSecret: boolean;
  };
  supportTickets: {
    id: string;
    ticketNumber: string;
    category: string;
    priority: string;
    subject: string;
    status: string;
    resolution: string | null;
    createdAt: string;
  }[];
}) {
  const router = useRouter();
  const [form, setForm] = React.useState({
    ...initial,
    razorpayKeySecret: "",
    stripeSecretKey: "",
  });
  const [saving, setSaving] = React.useState(false);
  const [supportForm, setSupportForm] = React.useState({
    category: "TECHNICAL",
    priority: "MEDIUM",
    subject: "",
    description: "",
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Settings className="h-6 w-6 text-primary" /> University Profile, Branding &amp; Settings
          </h1>
          <p className="text-sm text-muted-foreground">
            Code: <span className="font-mono font-semibold">{universityCode}</span> • Branded Portal:{" "}
            <Link href={`/u/${universitySlug}/login`} className="underline text-primary font-mono">
              /u/{universitySlug}/login <ExternalLink className="inline h-3 w-3" />
            </Link>
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <a href="/api/admin/backup">
            <Download className="h-4 w-4 mr-1.5" /> Download University Backup JSON
          </a>
        </Button>
      </div>

      <Tabs defaultValue="profile">
        <TabsList>
          <TabsTrigger value="profile">Profile &amp; Branding</TabsTrigger>
          <TabsTrigger value="payments">Payment Gateway Keys</TabsTrigger>
          <TabsTrigger value="support">Platform Support ({supportTickets.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="profile" className="mt-4 space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Official University Logo</CardTitle>
                <CardDescription>Displayed on login page, dashboard, ID cards, receipts &amp; transcripts</CardDescription>
              </CardHeader>
              <CardContent>
                <PhotoUploader
                  currentUrl={form.logoUrl}
                  category="UNIVERSITY_LOGO"
                  label="Upload University Logo"
                  onUploaded={(url) => {
                    setForm((prev) => ({ ...prev, logoUrl: url }));
                    router.refresh();
                  }}
                  onDeleted={() => {
                    setForm((prev) => ({ ...prev, logoUrl: null }));
                    router.refresh();
                  }}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Campus Header Banner</CardTitle>
                <CardDescription>Displayed on your dedicated university login portal</CardDescription>
              </CardHeader>
              <CardContent>
                <PhotoUploader
                  currentUrl={form.headerImageUrl}
                  category="UNIVERSITY_HEADER"
                  aspectRatio={3}
                  label="Upload Header Banner"
                  onUploaded={(url) => {
                    setForm((prev) => ({ ...prev, headerImageUrl: url }));
                    router.refresh();
                  }}
                  onDeleted={() => {
                    setForm((prev) => ({ ...prev, headerImageUrl: null }));
                    router.refresh();
                  }}
                />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">University Identity &amp; Academic Rules</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSaving(true);
                  try {
                    await updateInstitutionSettingsAction({
                      ...form,
                      razorpayKeySecret: form.razorpayKeySecret || undefined,
                      stripeSecretKey: form.stripeSecretKey || undefined,
                    });
                    toast.success("University profile & settings saved!");
                    router.refresh();
                  } catch (err) {
                    toast.error(err instanceof Error ? err.message : "Failed to save settings");
                  } finally {
                    setSaving(false);
                  }
                }}
                className="grid gap-4 sm:grid-cols-2"
              >
                <div className="sm:col-span-2"><Label>University Full Name</Label><Input required value={form.institutionName} onChange={(e) => setForm({ ...form, institutionName: e.target.value })} /></div>
                <div><Label>Short Name</Label><Input required value={form.shortName} onChange={(e) => setForm({ ...form, shortName: e.target.value })} /></div>
                <div><Label>Academic Year</Label><Input required value={form.academicYearLabel} onChange={(e) => setForm({ ...form, academicYearLabel: e.target.value })} /></div>
                <div className="sm:col-span-2"><Label>Complete Campus Address</Label><Input required value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></div>
                <div><Label>City</Label><Input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
                <div><Label>State</Label><Input required value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} /></div>
                <div><Label>Official Email</Label><Input type="email" required value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} /></div>
                <div><Label>Contact Number</Label><Input required value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} /></div>
                <div><Label>Website</Label><Input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} /></div>
                <div><Label>Registrar Name</Label><Input required value={form.registrarName} onChange={(e) => setForm({ ...form, registrarName: e.target.value })} /></div>
                <div><Label>Accreditation</Label><Input value={form.accreditation} onChange={(e) => setForm({ ...form, accreditation: e.target.value })} /></div>
                <div><Label>Min Attendance Eligibility (%)</Label><Input type="number" min={50} max={95} value={form.minAttendancePct} onChange={(e) => setForm({ ...form, minAttendancePct: Number(e.target.value) })} /></div>
                <div><Label>Primary Brand Color</Label><Input value={form.primaryColor} onChange={(e) => setForm({ ...form, primaryColor: e.target.value })} /></div>
                <label className="flex items-center gap-2 text-sm pt-6">
                  <input type="checkbox" checked={form.notificationsEnabled} onChange={(e) => setForm({ ...form, notificationsEnabled: e.target.checked })} />
                  Enable Automated WhatsApp &amp; Email Alerts
                </label>
                <div className="sm:col-span-2 pt-2">
                  <Button type="submit" disabled={saving}>
                    <Save className="h-4 w-4 mr-1.5" /> {saving ? "Saving..." : "Save Configuration"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payments" className="mt-4">
          <Card className="max-w-2xl">
            <CardHeader>
              <CardTitle className="text-base">University Payment Gateway Credentials</CardTitle>
              <CardDescription>
                Online student checkout activates only after your university saves verified merchant credentials. Secrets are stored server-side only.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await updateInstitutionSettingsAction({
                    ...form,
                    razorpayKeySecret: form.razorpayKeySecret || undefined,
                    stripeSecretKey: form.stripeSecretKey || undefined,
                  });
                  toast.success("Merchant gateway settings updated.");
                  router.refresh();
                }}
                className="space-y-4"
              >
                <div><Label>Razorpay Key ID</Label><Input value={form.razorpayKeyId} onChange={(e) => setForm({ ...form, razorpayKeyId: e.target.value })} placeholder="rzp_live_... or rzp_test_..." className="font-mono" /></div>
                <div>
                  <Label>Razorpay Key Secret {initial.hasRazorpaySecret ? "(Configured — enter to rotate)" : ""}</Label>
                  <Input type="password" value={form.razorpayKeySecret} onChange={(e) => setForm({ ...form, razorpayKeySecret: e.target.value })} placeholder="Leave blank to keep unchanged" className="font-mono" />
                </div>
                <div><Label>Stripe Publishable Key</Label><Input value={form.stripePublishableKey} onChange={(e) => setForm({ ...form, stripePublishableKey: e.target.value })} placeholder="pk_..." className="font-mono" /></div>
                <div>
                  <Label>Stripe Secret Key {initial.hasStripeSecret ? "(Configured — enter to rotate)" : ""}</Label>
                  <Input type="password" value={form.stripeSecretKey} onChange={(e) => setForm({ ...form, stripeSecretKey: e.target.value })} placeholder="Leave blank to keep unchanged" className="font-mono" />
                </div>
                <Button type="submit">Save Gateway Configuration</Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="support" className="mt-4 grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <LifeBuoy className="h-4 w-4 text-primary" /> Contact Platform Super Admin Support
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await submitUniversitySupportRequestAction(supportForm);
                  toast.success("Support request sent to Platform Super Admin.");
                  setSupportForm({ category: "TECHNICAL", priority: "MEDIUM", subject: "", description: "" });
                  router.refresh();
                }}
                className="space-y-3"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Category</Label>
                    <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={supportForm.category} onChange={(e) => setSupportForm({ ...supportForm, category: e.target.value })}>
                      <option value="TECHNICAL">TECHNICAL</option>
                      <option value="BILLING">BILLING</option>
                      <option value="DATA_ACCESS">DATA_ACCESS</option>
                      <option value="SECURITY">SECURITY</option>
                    </select>
                  </div>
                  <div>
                    <Label>Priority</Label>
                    <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={supportForm.priority} onChange={(e) => setSupportForm({ ...supportForm, priority: e.target.value })}>
                      <option value="LOW">LOW</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="HIGH">HIGH</option>
                      <option value="URGENT">URGENT</option>
                    </select>
                  </div>
                </div>
                <div><Label>Subject</Label><Input required value={supportForm.subject} onChange={(e) => setSupportForm({ ...supportForm, subject: e.target.value })} /></div>
                <div><Label>Description</Label><textarea required className="w-full rounded-md border border-input bg-background p-2 text-sm min-h-24" value={supportForm.description} onChange={(e) => setSupportForm({ ...supportForm, description: e.target.value })} /></div>
                <Button type="submit">Submit Platform Support Ticket</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Recent Support Tickets</CardTitle></CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {supportTickets.map((t) => (
                <div key={t.id} className="rounded-lg border border-border p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold">{t.ticketNumber}</span>
                    <Badge variant={t.status === "RESOLVED" ? "success" : "warning"}>{t.status}</Badge>
                  </div>
                  <p className="font-medium text-sm">{t.subject}</p>
                  {t.resolution && <p className="text-emerald-600">Resolution: {t.resolution}</p>}
                  <p className="text-muted-foreground">{formatDateTime(t.createdAt)}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
