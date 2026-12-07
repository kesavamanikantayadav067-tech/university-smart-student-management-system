"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Download,
  KeyRound,
  LifeBuoy,
  Megaphone,
  PlusCircle,
  Shield,
  Trash2,
  UserPlus,
  XCircle,
} from "lucide-react";
import type { AlertSeverity, AnnouncementPriority, Role, TicketStatus, UniversityStatus } from "@prisma/client";
import {
  addUniversityAction,
  createPlatformAnnouncementAction,
  createUniversityAdminAction,
  deleteUniversityAction,
  resolveSecurityAlertAction,
  reviewUniversityRegistrationAction,
  revokeSupportAccessAction,
  startSupportAccessAction,
  toggleUniversityStatusAction,
  updatePlatformSettingsAction,
  updateSupportRequestAction,
  updateUniversitySubscriptionAction,
} from "@/actions/super-admin";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PhotoUploader } from "@/components/ui/photo-uploader";

export interface SuperAdminProps {
  stats: {
    totalUniversities: number;
    activeUniversities: number;
    pendingUniversities: number;
    suspendedUniversities: number;
    totalStudentsAggregate: number;
    totalFacultyAggregate: number;
    openAlerts: number;
    openSupportRequests: number;
    dbLatencyMs: number;
  };
  universities: {
    id: string;
    name: string;
    shortName: string;
    code: string;
    slug: string;
    email: string;
    phone: string;
    city: string;
    state: string;
    logoUrl: string | null;
    status: UniversityStatus;
    subscriptionPlan: string;
    subscriptionStatus: string;
    createdAt: string;
    studentCount: number;
    facultyCount: number;
    departmentCount: number;
    admins: { id: string; name: string; email: string; isActive: boolean }[];
  }[];
  alerts: {
    id: string;
    universityCode: string | null;
    email: string | null;
    severity: AlertSeverity;
    alertType: string;
    description: string;
    ipAddress: string | null;
    resolved: boolean;
    createdAt: string;
  }[];
  supportRequests: {
    id: string;
    ticketNumber: string;
    universityCode: string;
    submittedByEmail: string;
    category: string;
    priority: string;
    subject: string;
    description: string;
    status: TicketStatus;
    resolution: string | null;
    createdAt: string;
  }[];
  announcements: {
    id: string;
    title: string;
    content: string;
    audience: string;
    priority: AnnouncementPriority;
    isPinned: boolean;
    createdAt: string;
  }[];
  audits: {
    id: string;
    actorEmail: string;
    actorRole: Role;
    action: string;
    entityType: string;
    entityId: string;
    detailsJson: unknown;
    createdAt: string;
  }[];
  activeSupportGrant: {
    id: string;
    universityName: string;
    universityCode: string;
    reason: string;
    expiresAt: string;
  } | null;
  platformSetting: {
    platformName: string;
    shortName: string;
    tagline: string;
    logoUrl: string | null;
    primaryColor: string;
    secondaryColor: string;
    supportEmail: string;
    supportPhone: string;
    allowUniversitySignup: boolean;
    maintenanceMode: boolean;
    dpdpNoticeText: string;
  };
}

const EMPTY_NEW_UNIVERSITY = {
  name: "",
  shortName: "",
  code: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  website: "",
  registrarName: "",
  accreditation: "UGC Recognized",
  subscriptionPlan: "INSTITUTIONAL",
  adminName: "",
  adminEmail: "",
  adminPassword: "",
};

export function SuperAdminClient(props: SuperAdminProps) {
  const router = useRouter();
  const [platformForm, setPlatformForm] = React.useState(props.platformSetting);
  const [newUni, setNewUni] = React.useState(EMPTY_NEW_UNIVERSITY);
  const [creatingUni, setCreatingUni] = React.useState(false);
  const [createUniError, setCreateUniError] = React.useState<string | null>(null);
  const [creatingAdmin, setCreatingAdmin] = React.useState(false);
  const [startingSupport, setStartingSupport] = React.useState(false);
  const [busyActionId, setBusyActionId] = React.useState<string | null>(null);
  const [noticeForm, setNoticeForm] = React.useState({
    title: "",
    content: "",
    audience: "ALL_UNIVERSITIES",
    priority: "NORMAL" as AnnouncementPriority,
    isPinned: false,
  });
  const [supportForm, setSupportForm] = React.useState({
    universityId: props.universities.find((u) => u.status === "ACTIVE")?.id ?? "",
    supportTicketNo: "",
    reason: "",
  });
  const [adminInvite, setAdminInvite] = React.useState({
    universityId: props.universities.find((u) => u.status === "ACTIVE")?.id ?? "",
    name: "",
    email: "",
    phone: "",
    password: "",
  });

  const pendingUnis = props.universities.filter((u) => u.status === "PENDING");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Shield className="h-6 w-6 text-primary" /> Platform Super Admin Console
          </h1>
          <p className="text-sm text-muted-foreground">
            Multi-University Governance, Onboarding Approvals, Security Monitoring &amp; System Health
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <a href="/api/super-admin/export">
              <Download className="h-4 w-4 mr-1.5" /> Export Platform CSV
            </a>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/universities">Public Directory</Link>
          </Button>
        </div>
      </div>

      {props.activeSupportGrant && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm">
            <p className="font-semibold text-amber-700 dark:text-amber-400">
              Active Audited Support Session: {props.activeSupportGrant.universityName} ({props.activeSupportGrant.universityCode})
            </p>
            <p className="text-xs text-muted-foreground">
              Reason: {props.activeSupportGrant.reason} • Expires: {formatDateTime(props.activeSupportGrant.expiresAt)}
            </p>
          </div>
          <div className="flex gap-2">
            <Button asChild size="sm">
              <Link href="/dashboard">Open Tenant Console</Link>
            </Button>
            <Button
              size="sm"
              variant="destructive"
              onClick={async () => {
                const res = await revokeSupportAccessAction();
                if (!res.ok) {
                  toast.error(res.error);
                  return;
                }
                toast.success("Support access session revoked.");
                router.refresh();
              }}
            >
              Revoke Access
            </Button>
          </div>
        </div>
      )}

      {/* Platform KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Registered Universities</p>
            <p className="text-2xl font-bold font-mono mt-1">{props.stats.totalUniversities}</p>
            <p className="text-xs text-emerald-600 mt-1">{props.stats.activeUniversities} Active • {props.stats.suspendedUniversities} Suspended</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Pending Approvals</p>
            <p className="text-2xl font-bold font-mono mt-1 text-amber-600">{props.stats.pendingUniversities}</p>
            <p className="text-xs text-muted-foreground mt-1">Awaiting Super Admin review</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Platform Aggregates</p>
            <p className="text-2xl font-bold font-mono mt-1">{props.stats.totalStudentsAggregate}</p>
            <p className="text-xs text-muted-foreground mt-1">{props.stats.totalFacultyAggregate} Faculty (Counts only)</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Security Alerts</p>
            <p className="text-2xl font-bold font-mono mt-1 text-rose-600">{props.stats.openAlerts}</p>
            <p className="text-xs text-muted-foreground mt-1">Open alerts • {props.stats.openSupportRequests} Support tickets</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <Activity className="h-3.5 w-3.5 text-emerald-600" /> System Health
            </p>
            <p className="text-2xl font-bold font-mono mt-1 text-emerald-600">ONLINE</p>
            <p className="text-xs text-muted-foreground mt-1">PostgreSQL latency: {props.stats.dbLatencyMs}ms</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue={pendingUnis.length > 0 ? "requests" : "universities"}>
        <TabsList className="flex flex-wrap h-auto">
          <TabsTrigger value="universities">Universities ({props.universities.length})</TabsTrigger>
          <TabsTrigger value="requests">Registration Requests ({pendingUnis.length})</TabsTrigger>
          <TabsTrigger value="add">Add University / Admin</TabsTrigger>
          <TabsTrigger value="support">Support &amp; Audited Access ({props.supportRequests.length})</TabsTrigger>
          <TabsTrigger value="security">Security Alerts ({props.alerts.length})</TabsTrigger>
          <TabsTrigger value="announcements">Announcements ({props.announcements.length})</TabsTrigger>
          <TabsTrigger value="branding">Platform Branding &amp; Settings</TabsTrigger>
          <TabsTrigger value="audits">Audit Logs ({props.audits.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="universities" className="mt-4 space-y-4">
          {props.universities.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No universities registered yet. Use &quot;Add University&quot; or have an institution submit `/universities/register`.
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4">
              {props.universities.map((u) => (
                <Card key={u.id}>
                  <CardContent className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div className="flex items-start gap-3">
                      {u.logoUrl ? (
                        <img src={u.logoUrl} alt={u.name} className="h-12 w-12 rounded-xl border object-cover bg-white p-0.5" />
                      ) : (
                        <div className="h-12 w-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold">
                          <Building2 className="h-6 w-6" />
                        </div>
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold">{u.name}</h3>
                          <Badge variant="outline" className="font-mono">{u.code}</Badge>
                          <Badge variant={u.status === "ACTIVE" ? "success" : u.status === "PENDING" ? "warning" : "destructive"}>
                            {u.status}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          {u.city}, {u.state} • {u.email} • Plan: {u.subscriptionPlan} ({u.subscriptionStatus})
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Counts: {u.studentCount} Students • {u.facultyCount} Faculty • {u.departmentCount} Depts • Login:{" "}
                          <Link href={`/u/${u.slug}/login`} className="underline text-primary font-mono">
                            /u/{u.slug}/login
                          </Link>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                        defaultValue={u.subscriptionPlan}
                        onChange={async (e) => {
                          const res = await updateUniversitySubscriptionAction({
                            universityId: u.id,
                            subscriptionPlan: e.target.value,
                            subscriptionStatus: u.subscriptionStatus,
                          });
                          if (!res.ok) {
                            toast.error(res.error);
                            return;
                          }
                          toast.success("Subscription updated.");
                          router.refresh();
                        }}
                      >
                        <option value="STANDARD">STANDARD</option>
                        <option value="INSTITUTIONAL">INSTITUTIONAL</option>
                        <option value="ENTERPRISE">ENTERPRISE</option>
                      </select>

                      {u.status === "ACTIVE" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyActionId === u.id}
                          onClick={async () => {
                            const reason = window.prompt(`Enter suspension reason for ${u.code}:`);
                            if (!reason) return;
                            setBusyActionId(u.id);
                            try {
                              const res = await toggleUniversityStatusAction({ universityId: u.id, suspend: true, reason });
                              if (!res.ok) {
                                toast.error(res.error);
                                return;
                              }
                              toast.success(`${u.code} suspended.`);
                              router.refresh();
                            } finally {
                              setBusyActionId(null);
                            }
                          }}
                        >
                          Suspend
                        </Button>
                      )}

                      {u.status === "SUSPENDED" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyActionId === u.id}
                          onClick={async () => {
                            setBusyActionId(u.id);
                            try {
                              const res = await toggleUniversityStatusAction({ universityId: u.id, suspend: false });
                              if (!res.ok) {
                                toast.error(res.error);
                                return;
                              }
                              toast.success(`${u.code} reactivated.`);
                              router.refresh();
                            } finally {
                              setBusyActionId(null);
                            }
                          }}
                        >
                          Reactivate
                        </Button>
                      )}

                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={busyActionId === u.id}
                        onClick={async () => {
                          const confirmCode = window.prompt(`Type "${u.code}" exactly to confirm audited deletion:`);
                          if (!confirmCode) return;
                          const reason = window.prompt("Enter mandatory audit reason for deleting this university:");
                          if (!reason) return;
                          setBusyActionId(u.id);
                          try {
                            const res = await deleteUniversityAction({ universityId: u.id, confirmCode, reason });
                            if (!res.ok) {
                              toast.error(res.error);
                              return;
                            }
                            toast.success(`University ${u.code} archived & deleted from active tenants.`);
                            router.refresh();
                          } finally {
                            setBusyActionId(null);
                          }
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5 mr-1" /> Delete
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="requests" className="mt-4 space-y-4">
          {pendingUnis.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                No pending university onboarding requests.
              </CardContent>
            </Card>
          ) : (
            pendingUnis.map((u) => (
              <Card key={u.id}>
                <CardHeader>
                  <CardTitle className="text-base">
                    {u.name} ({u.code})
                  </CardTitle>
                  <CardDescription>
                    {u.city}, {u.state} • Official Email: {u.email} • Phone: {u.phone} • Submitted {formatDateTime(u.createdAt)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={busyActionId === u.id}
                    onClick={async () => {
                      setBusyActionId(u.id);
                      try {
                        const res = await reviewUniversityRegistrationAction({ universityId: u.id, decision: "APPROVE" });
                        if (!res.ok) {
                          toast.error(res.error);
                          return;
                        }
                        toast.success(`Approved ${u.name}! Admin activated.`);
                        router.refresh();
                      } finally {
                        setBusyActionId(null);
                      }
                    }}
                  >
                    <CheckCircle2 className="h-4 w-4 mr-1.5" /> Approve &amp; Provision Environment
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={busyActionId === u.id}
                    onClick={async () => {
                      const reason = window.prompt("Enter rejection reason:");
                      if (!reason) return;
                      setBusyActionId(u.id);
                      try {
                        const res = await reviewUniversityRegistrationAction({ universityId: u.id, decision: "REJECT", reason });
                        if (!res.ok) {
                          toast.error(res.error);
                          return;
                        }
                        toast.info(`Rejected ${u.code}.`);
                        router.refresh();
                      } finally {
                        setBusyActionId(null);
                      }
                    }}
                  >
                    <XCircle className="h-4 w-4 mr-1.5" /> Reject
                  </Button>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="add" className="mt-4 grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <PlusCircle className="h-4 w-4 text-primary" /> Directly Add &amp; Activate University
              </CardTitle>
              <CardDescription>Creates an ACTIVE university environment and primary University Admin immediately</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (creatingUni) return;
                  setCreateUniError(null);
                  setCreatingUni(true);
                  try {
                    const res = await addUniversityAction(newUni);
                    if (!res.ok) {
                      setCreateUniError(res.error);
                      toast.error(res.error);
                      return;
                    }
                    toast.success(`University ${res.data.code} created & activated! Login: /u/${res.data.slug}/login`);
                    setNewUni(EMPTY_NEW_UNIVERSITY);
                    router.refresh();
                  } catch (err) {
                    const msg = err instanceof Error ? err.message : "Failed to create & activate university.";
                    setCreateUniError(msg);
                    toast.error(msg);
                  } finally {
                    setCreatingUni(false);
                  }
                }}
                className="grid gap-3 sm:grid-cols-2"
              >
                {createUniError && (
                  <div className="sm:col-span-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                    {createUniError}
                  </div>
                )}
                <div className="sm:col-span-2"><Label>University Full Name</Label><Input required minLength={3} value={newUni.name} onChange={(e) => setNewUni({ ...newUni, name: e.target.value })} /></div>
                <div><Label>Short Name</Label><Input required minLength={2} value={newUni.shortName} onChange={(e) => setNewUni({ ...newUni, shortName: e.target.value })} /></div>
                <div><Label>Unique Code</Label><Input required minLength={3} maxLength={20} className="font-mono uppercase" value={newUni.code} onChange={(e) => setNewUni({ ...newUni, code: e.target.value.toUpperCase() })} /></div>
                <div><Label>Official Email</Label><Input type="email" required value={newUni.email} onChange={(e) => setNewUni({ ...newUni, email: e.target.value })} /></div>
                <div><Label>Phone</Label><Input required minLength={8} value={newUni.phone} onChange={(e) => setNewUni({ ...newUni, phone: e.target.value })} /></div>
                <div className="sm:col-span-2"><Label>Address</Label><Input required minLength={5} value={newUni.address} onChange={(e) => setNewUni({ ...newUni, address: e.target.value })} /></div>
                <div><Label>City</Label><Input required minLength={2} value={newUni.city} onChange={(e) => setNewUni({ ...newUni, city: e.target.value })} /></div>
                <div><Label>State</Label><Input required minLength={2} value={newUni.state} onChange={(e) => setNewUni({ ...newUni, state: e.target.value })} /></div>
                <div><Label>Registrar Name</Label><Input required minLength={2} value={newUni.registrarName} onChange={(e) => setNewUni({ ...newUni, registrarName: e.target.value })} /></div>
                <div><Label>Accreditation</Label><Input value={newUni.accreditation} onChange={(e) => setNewUni({ ...newUni, accreditation: e.target.value })} /></div>
                <div><Label>Admin Name</Label><Input required minLength={2} value={newUni.adminName} onChange={(e) => setNewUni({ ...newUni, adminName: e.target.value })} /></div>
                <div><Label>Admin Email</Label><Input type="email" required value={newUni.adminEmail} onChange={(e) => setNewUni({ ...newUni, adminEmail: e.target.value })} /></div>
                <div className="sm:col-span-2">
                  <Label>Admin Strong Password</Label>
                  <Input type="password" required minLength={8} value={newUni.adminPassword} onChange={(e) => setNewUni({ ...newUni, adminPassword: e.target.value })} />
                  <p className="text-[11px] text-muted-foreground mt-1">Min 8 characters with uppercase, lowercase, number, and special symbol.</p>
                </div>
                <div className="sm:col-span-2">
                  <Button type="submit" disabled={creatingUni} className="w-full">
                    {creatingUni ? "Creating & Activating..." : "Create & Activate University"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <UserPlus className="h-4 w-4 text-primary" /> Create Additional University Administrator
              </CardTitle>
              <CardDescription>Assign a scoped COLLEGE_ADMIN account for a specific university</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (creatingAdmin) return;
                  setCreatingAdmin(true);
                  try {
                    const res = await createUniversityAdminAction(adminInvite);
                    if (!res.ok) {
                      toast.error(res.error);
                      return;
                    }
                    toast.success(`University Admin (${res.data.email}) created!`);
                    setAdminInvite((prev) => ({ ...prev, name: "", email: "", phone: "", password: "" }));
                    router.refresh();
                  } finally {
                    setCreatingAdmin(false);
                  }
                }}
                className="space-y-3"
              >
                <div>
                  <Label>Target University</Label>
                  <select
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={adminInvite.universityId}
                    onChange={(e) => setAdminInvite({ ...adminInvite, universityId: e.target.value })}
                    required
                  >
                    <option value="">-- Select University --</option>
                    {props.universities.filter((u) => u.status === "ACTIVE").map((u) => (
                      <option key={u.id} value={u.id}>{u.code} — {u.name}</option>
                    ))}
                  </select>
                </div>
                <div><Label>Admin Full Name</Label><Input required value={adminInvite.name} onChange={(e) => setAdminInvite({ ...adminInvite, name: e.target.value })} /></div>
                <div><Label>Email</Label><Input type="email" required value={adminInvite.email} onChange={(e) => setAdminInvite({ ...adminInvite, email: e.target.value })} /></div>
                <div><Label>Phone</Label><Input value={adminInvite.phone} onChange={(e) => setAdminInvite({ ...adminInvite, phone: e.target.value })} /></div>
                <div><Label>Strong Password</Label><Input type="password" required minLength={8} value={adminInvite.password} onChange={(e) => setAdminInvite({ ...adminInvite, password: e.target.value })} /></div>
                <Button type="submit" disabled={creatingAdmin} className="w-full">
                  {creatingAdmin ? "Creating Admin..." : "Create University Admin"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="support" className="mt-4 grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <KeyRound className="h-4 w-4 text-amber-600" /> Exceptional Audited Support Access
              </CardTitle>
              <CardDescription>
                Super Admin cannot view private university student records without recording a support justification (30-min expiry, logged to AuditLog &amp; SecurityAlert).
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (startingSupport) return;
                  setStartingSupport(true);
                  try {
                    const res = await startSupportAccessAction(supportForm);
                    if (!res.ok) {
                      toast.error(res.error);
                      return;
                    }
                    toast.success("Audited 30-minute support access grant started!");
                    router.refresh();
                  } finally {
                    setStartingSupport(false);
                  }
                }}
                className="space-y-3"
              >
                <div>
                  <Label>Target Active University</Label>
                  <select
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={supportForm.universityId}
                    onChange={(e) => setSupportForm({ ...supportForm, universityId: e.target.value })}
                    required
                  >
                    <option value="">-- Select Active University --</option>
                    {props.universities.filter((u) => u.status === "ACTIVE").map((u) => (
                      <option key={u.id} value={u.id}>{u.code} — {u.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <Label>Support Ticket Reference (Optional)</Label>
                  <Input
                    value={supportForm.supportTicketNo}
                    onChange={(e) => setSupportForm({ ...supportForm, supportTicketNo: e.target.value })}
                    placeholder="SUP-2026-..."
                  />
                </div>
                <div>
                  <Label>Mandatory Support Justification (min 10 chars)</Label>
                  <Input
                    required
                    minLength={10}
                    value={supportForm.reason}
                    onChange={(e) => setSupportForm({ ...supportForm, reason: e.target.value })}
                    placeholder="Authorized troubleshooting per ticket..."
                  />
                </div>
                <Button type="submit" className="w-full">Start Time-Boxed Support Session</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <LifeBuoy className="h-4 w-4 text-primary" /> University Support Requests
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {props.supportRequests.length === 0 ? (
                <p className="text-sm text-muted-foreground">No support tickets submitted by universities.</p>
              ) : (
                props.supportRequests.map((t) => (
                  <div key={t.id} className="rounded-lg border border-border p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold">{t.ticketNumber} • {t.universityCode}</span>
                      <Badge variant={t.status === "RESOLVED" ? "success" : "warning"}>{t.status}</Badge>
                    </div>
                    <p className="font-medium text-sm">{t.subject}</p>
                    <p className="text-muted-foreground">{t.description}</p>
                    {t.status !== "RESOLVED" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          const resolution = window.prompt("Resolution note:");
                          if (!resolution) return;
                          const res = await updateSupportRequestAction({ requestId: t.id, status: "RESOLVED", resolution });
                          if (!res.ok) {
                            toast.error(res.error);
                            return;
                          }
                          toast.success("Support request resolved.");
                          router.refresh();
                        }}
                      >
                        Mark Resolved
                      </Button>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="security" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-rose-600" /> Platform Security Alerts
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {props.alerts.length === 0 ? (
                <p className="text-sm text-muted-foreground">No security alerts recorded.</p>
              ) : (
                props.alerts.map((a) => (
                  <div key={a.id} className="rounded-lg border border-border p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Badge variant={a.severity === "CRITICAL" || a.severity === "HIGH" ? "destructive" : "warning"}>
                          {a.severity}
                        </Badge>
                        <span className="font-mono font-semibold">{a.alertType}</span>
                        {a.universityCode && <Badge variant="outline">{a.universityCode}</Badge>}
                      </div>
                      <p>{a.description}</p>
                      <p className="text-muted-foreground">IP: {a.ipAddress || "internal"} • {formatDateTime(a.createdAt)}</p>
                    </div>
                    {a.resolved ? (
                      <Badge variant="success">RESOLVED</Badge>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          const res = await resolveSecurityAlertAction(a.id);
                          if (!res.ok) {
                            toast.error(res.error);
                            return;
                          }
                          toast.success("Security alert resolved.");
                          router.refresh();
                        }}
                      >
                        Resolve
                      </Button>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="announcements" className="mt-4 grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-primary" /> Broadcast Platform Announcement
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await createPlatformAnnouncementAction(noticeForm);
                  if (!res.ok) {
                    toast.error(res.error);
                    return;
                  }
                  toast.success("Platform announcement published!");
                  setNoticeForm({ title: "", content: "", audience: "ALL_UNIVERSITIES", priority: "NORMAL", isPinned: false });
                  router.refresh();
                }}
                className="space-y-3"
              >
                <div><Label>Title</Label><Input required value={noticeForm.title} onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })} /></div>
                <div><Label>Message</Label><textarea required className="w-full rounded-md border border-input bg-background p-2 text-sm min-h-24" value={noticeForm.content} onChange={(e) => setNoticeForm({ ...noticeForm, content: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Priority</Label>
                    <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={noticeForm.priority} onChange={(e) => setNoticeForm({ ...noticeForm, priority: e.target.value as AnnouncementPriority })}>
                      <option value="NORMAL">NORMAL</option>
                      <option value="IMPORTANT">IMPORTANT</option>
                      <option value="URGENT">URGENT</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 text-sm pt-6">
                    <input type="checkbox" checked={noticeForm.isPinned} onChange={(e) => setNoticeForm({ ...noticeForm, isPinned: e.target.checked })} />
                    Pin Announcement
                  </label>
                </div>
                <Button type="submit" className="w-full">Publish Platform Notice</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent Platform Announcements</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {props.announcements.map((n) => (
                <div key={n.id} className="rounded-lg border border-border p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm">{n.title}</span>
                    <Badge variant="outline">{n.priority}</Badge>
                  </div>
                  <p className="text-muted-foreground">{n.content}</p>
                  <p className="text-[11px] text-muted-foreground">{formatDateTime(n.createdAt)}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="branding" className="mt-4">
          <Card className="max-w-3xl">
            <CardHeader>
              <CardTitle className="text-base">Platform Name, Branding, Colors &amp; Global Settings</CardTitle>
              <CardDescription>Configure central platform identity displayed to all onboarding institutions</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label className="mb-2 block">Platform Official Logo</Label>
                <PhotoUploader
                  currentUrl={platformForm.logoUrl}
                  category="PLATFORM_LOGO"
                  label="Upload Platform Logo"
                  onUploaded={async (url) => {
                    setPlatformForm((prev) => ({ ...prev, logoUrl: url }));
                    router.refresh();
                  }}
                  onDeleted={() => setPlatformForm((prev) => ({ ...prev, logoUrl: null }))}
                />
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await updatePlatformSettingsAction(platformForm);
                  if (!res.ok) {
                    toast.error(res.error);
                    return;
                  }
                  toast.success("Platform branding & settings updated!");
                  router.refresh();
                }}
                className="grid gap-4 sm:grid-cols-2"
              >
                <div className="sm:col-span-2"><Label>Platform Name</Label><Input required value={platformForm.platformName} onChange={(e) => setPlatformForm({ ...platformForm, platformName: e.target.value })} /></div>
                <div><Label>Short Name</Label><Input required value={platformForm.shortName} onChange={(e) => setPlatformForm({ ...platformForm, shortName: e.target.value })} /></div>
                <div><Label>Primary Color</Label><Input value={platformForm.primaryColor} onChange={(e) => setPlatformForm({ ...platformForm, primaryColor: e.target.value })} /></div>
                <div className="sm:col-span-2"><Label>Tagline</Label><Input value={platformForm.tagline} onChange={(e) => setPlatformForm({ ...platformForm, tagline: e.target.value })} /></div>
                <div><Label>Support Email</Label><Input type="email" value={platformForm.supportEmail} onChange={(e) => setPlatformForm({ ...platformForm, supportEmail: e.target.value })} /></div>
                <div><Label>Support Phone</Label><Input value={platformForm.supportPhone} onChange={(e) => setPlatformForm({ ...platformForm, supportPhone: e.target.value })} /></div>
                <div className="sm:col-span-2"><Label>DPDP Act 2023 Privacy Notice</Label><textarea className="w-full rounded-md border border-input bg-background p-2 text-sm min-h-20" value={platformForm.dpdpNoticeText} onChange={(e) => setPlatformForm({ ...platformForm, dpdpNoticeText: e.target.value })} /></div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={platformForm.allowUniversitySignup} onChange={(e) => setPlatformForm({ ...platformForm, allowUniversitySignup: e.target.checked })} />
                  Allow Public University Registration
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={platformForm.maintenanceMode} onChange={(e) => setPlatformForm({ ...platformForm, maintenanceMode: e.target.checked })} />
                  Enable Platform Maintenance Mode
                </label>
                <div className="sm:col-span-2">
                  <Button type="submit">Save Platform Settings</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audits" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Platform Audit Trail (Recent 60 Events)</CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Timestamp</th>
                    <th className="px-4 py-2.5 text-left">Actor</th>
                    <th className="px-4 py-2.5 text-left">Action</th>
                    <th className="px-4 py-2.5 text-left">Entity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {props.audits.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-2.5 font-mono">{formatDateTime(a.createdAt)}</td>
                      <td className="px-4 py-2.5">{a.actorEmail} ({a.actorRole})</td>
                      <td className="px-4 py-2.5 font-mono font-semibold">{a.action}</td>
                      <td className="px-4 py-2.5">{a.entityType} • {a.entityId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
