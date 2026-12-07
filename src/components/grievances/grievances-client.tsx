"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MessageSquareWarning, ShieldCheck } from "lucide-react";
import { GrievanceStatus } from "@prisma/client";
import {
  processPrivacyRequestAction,
  submitGrievanceAction,
  submitPrivacyRequestAction,
  updateGrievanceStatusAction,
} from "@/actions/grievances";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function GrievancesClient({
  canManageGrievances,
  canManagePrivacy,
  grievances,
  privacyRequests,
}: {
  canManageGrievances: boolean;
  canManagePrivacy: boolean;
  grievances: {
    id: string;
    grievanceNo: string;
    isAnonymous: boolean;
    category: string;
    subject: string;
    description: string;
    status: GrievanceStatus;
    assignedToName: string | null;
    resolutionNotes: string | null;
    createdAt: string;
  }[];
  privacyRequests: {
    id: string;
    userName: string;
    userEmail: string;
    requestType: string;
    status: string;
    notes: string;
    createdAt: string;
  }[];
}) {
  const router = useRouter();
  const [gForm, setGForm] = React.useState({
    category: "ACADEMIC",
    subject: "",
    description: "",
    isAnonymous: false,
  });
  const [pForm, setPForm] = React.useState({
    requestType: "EXPORT" as "EXPORT" | "CORRECTION" | "ERASURE",
    notes: "",
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <MessageSquareWarning className="h-6 w-6 text-primary" /> Grievance Redressal &amp; DPDP Data Rights
        </h1>
        <p className="text-sm text-muted-foreground">
          Institutional grievance tracking and Digital Personal Data Protection Act, 2023 compliance requests
        </p>
      </div>

      <Tabs defaultValue="grievances">
        <TabsList>
          <TabsTrigger value="grievances">Grievances ({grievances.length})</TabsTrigger>
          <TabsTrigger value="privacy">DPDP Privacy Requests ({privacyRequests.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="grievances" className="mt-4 grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Submit Institutional Grievance</CardTitle>
              <CardDescription>Supports optional anonymous submission to the University Grievance Cell</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await submitGrievanceAction(gForm);
                  toast.success("Grievance submitted.");
                  setGForm({ category: "ACADEMIC", subject: "", description: "", isAnonymous: false });
                  router.refresh();
                }}
                className="space-y-3"
              >
                <div>
                  <Label>Category</Label>
                  <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={gForm.category} onChange={(e) => setGForm({ ...gForm, category: e.target.value })}>
                    <option value="ACADEMIC">ACADEMIC</option>
                    <option value="EXAMINATION">EXAMINATION</option>
                    <option value="HOSTEL">HOSTEL</option>
                    <option value="FINANCE">FINANCE</option>
                    <option value="INFRASTRUCTURE">INFRASTRUCTURE</option>
                    <option value="HARASSMENT">HARASSMENT / DISCIPLINARY</option>
                    <option value="OTHER">OTHER</option>
                  </select>
                </div>
                <div><Label>Subject</Label><Input required value={gForm.subject} onChange={(e) => setGForm({ ...gForm, subject: e.target.value })} /></div>
                <div><Label>Detailed Description</Label><textarea required className="w-full rounded-md border border-input bg-background p-2 text-sm min-h-24" value={gForm.description} onChange={(e) => setGForm({ ...gForm, description: e.target.value })} /></div>
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" checked={gForm.isAnonymous} onChange={(e) => setGForm({ ...gForm, isAnonymous: e.target.checked })} />
                  Submit anonymously (identity omitted from grievance record)
                </label>
                <Button type="submit">Submit Grievance</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Grievance Tracking</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-xs">
              {grievances.length === 0 ? (
                <p className="text-muted-foreground">No grievances recorded.</p>
              ) : (
                grievances.map((g) => (
                  <div key={g.id} className="rounded-lg border border-border p-3 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold">{g.grievanceNo} • {g.category}</span>
                      <Badge variant={g.status === "RESOLVED" ? "success" : g.status === "ESCALATED" ? "destructive" : "warning"}>
                        {g.status}
                      </Badge>
                    </div>
                    <p className="font-semibold text-sm">{g.subject}</p>
                    <p className="text-muted-foreground">{g.description}</p>
                    {g.resolutionNotes && <p className="text-emerald-600">Resolution: {g.resolutionNotes}</p>}
                    <p className="text-[11px] text-muted-foreground">{formatDateTime(g.createdAt)}</p>
                    {canManageGrievances && g.status !== "RESOLVED" && (
                      <div className="flex gap-2 pt-1">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            const resolutionNotes = window.prompt("Enter resolution notes:");
                            if (!resolutionNotes) return;
                            await updateGrievanceStatusAction({
                              grievanceId: g.id,
                              status: GrievanceStatus.RESOLVED,
                              resolutionNotes,
                            });
                            toast.success("Grievance resolved.");
                            router.refresh();
                          }}
                        >
                          Resolve
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={async () => {
                            await updateGrievanceStatusAction({
                              grievanceId: g.id,
                              status: GrievanceStatus.ESCALATED,
                            });
                            toast.info("Grievance escalated.");
                            router.refresh();
                          }}
                        >
                          Escalate
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="privacy" className="mt-4 grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" /> Submit DPDP Act 2023 Data Request
              </CardTitle>
              <CardDescription>Request personal data export, correction, or erasure/archival</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await submitPrivacyRequestAction(pForm);
                  toast.success("Data privacy request logged.");
                  setPForm({ requestType: "EXPORT", notes: "" });
                  router.refresh();
                }}
                className="space-y-3"
              >
                <div>
                  <Label>Request Type</Label>
                  <select className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={pForm.requestType} onChange={(e) => setPForm({ ...pForm, requestType: e.target.value as "EXPORT" | "CORRECTION" | "ERASURE" })}>
                    <option value="EXPORT">Right to Access / Data Export</option>
                    <option value="CORRECTION">Right to Correction</option>
                    <option value="ERASURE">Right to Erasure / Retention Review</option>
                  </select>
                </div>
                <div><Label>Details / Justification</Label><textarea required className="w-full rounded-md border border-input bg-background p-2 text-sm min-h-24" value={pForm.notes} onChange={(e) => setPForm({ ...pForm, notes: e.target.value })} /></div>
                <Button type="submit">Submit DPDP Request</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-base">Privacy Request Queue</CardTitle></CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {privacyRequests.map((p) => (
                <div key={p.id} className="rounded-lg border border-border p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold">{p.requestType} • {p.userEmail}</span>
                    <Badge variant={p.status === "COMPLETED" ? "success" : "warning"}>{p.status}</Badge>
                  </div>
                  <p className="text-muted-foreground">{p.notes}</p>
                  {canManagePrivacy && p.status === "PENDING" && (
                    <div className="flex gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await processPrivacyRequestAction({ requestId: p.id, status: "COMPLETED" });
                          toast.success("Request completed.");
                          router.refresh();
                        }}
                      >
                        Mark Completed
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
