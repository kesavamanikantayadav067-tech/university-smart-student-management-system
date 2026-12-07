"use client";

import * as React from "react";
import { toast } from "sonner";
import { Briefcase, CheckCircle2, MapPin, Plus, ShieldAlert } from "lucide-react";
import { PlacementAppStatus } from "@prisma/client";
import {
  applyPlacementDriveAction,
  createPlacementDriveAction,
  updatePlacementApplicationStatusAction,
} from "@/actions/placements";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface PlacementData {
  role: string;
  studentProfile?: { cgpa: number; activeBacklogs: number; branch: string } | null;
  drives: {
    id: string;
    companyName: string;
    roleTitle: string;
    packageLpa: number;
    location: string;
    driveDate: string;
    deadline: string;
    minCgpa: number;
    maxBacklogs: number;
    allowedBranches: string[];
    description: string;
    myAppStatus?: PlacementAppStatus | null;
    applications: {
      id: string;
      studentName: string;
      enrollmentNo: string;
      cgpa: number;
      status: PlacementAppStatus;
    }[];
  }[];
}

export function PlacementsClient({ data }: { data: PlacementData }) {
  const canManage = data.role === "SUPER_ADMIN" || data.role === "PLACEMENT_OFFICER";
  const [open, setOpen] = React.useState(false);

  const [form, setForm] = React.useState({
    companyName: "",
    roleTitle: "",
    packageLpa: 18,
    location: "Bengaluru",
    driveDate: "2027-01-10",
    deadline: "2026-12-28",
    minCgpa: 7.0,
    maxBacklogs: 0,
    allowedBranches: "CSE,ECE",
    description: "",
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Training &amp; Placement (T&amp;P) Cell</h1>
          <p className="text-sm text-muted-foreground">
            Eligibility-gated campus recruitment drives (CGPA + zero active backlogs + branch rules)
          </p>
        </div>
        {canManage && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm"><Plus className="h-4 w-4 mr-1.5" /> Post Recruitment Drive</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Publish Corporate Recruitment Drive</DialogTitle></DialogHeader>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await createPlacementDriveAction({
                    ...form,
                    allowedBranches: form.allowedBranches.split(",").map((b) => b.trim().toUpperCase()),
                  });
                  toast.success("Placement drive published & eligible students notified!");
                  setOpen(false);
                }}
                className="space-y-3"
              >
                <div className="grid grid-cols-2 gap-2">
                  <div><Label>Company</Label><Input required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} placeholder="Stripe" /></div>
                  <div><Label>Role</Label><Input required value={form.roleTitle} onChange={(e) => setForm({ ...form, roleTitle: e.target.value })} placeholder="Software Engineer" /></div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div><Label>CTC (LPA)</Label><Input type="number" step="0.5" value={form.packageLpa} onChange={(e) => setForm({ ...form, packageLpa: Number(e.target.value) })} /></div>
                  <div><Label>Min CGPA</Label><Input type="number" step="0.1" value={form.minCgpa} onChange={(e) => setForm({ ...form, minCgpa: Number(e.target.value) })} /></div>
                  <div><Label>Max Backlogs</Label><Input type="number" value={form.maxBacklogs} onChange={(e) => setForm({ ...form, maxBacklogs: Number(e.target.value) })} /></div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div><Label>Branches (CSV)</Label><Input required value={form.allowedBranches} onChange={(e) => setForm({ ...form, allowedBranches: e.target.value })} /></div>
                  <div><Label>Location</Label><Input required value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div><Label>Deadline</Label><Input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} /></div>
                  <div><Label>Drive Date</Label><Input type="date" value={form.driveDate} onChange={(e) => setForm({ ...form, driveDate: e.target.value })} /></div>
                </div>
                <div><Label>Description</Label><Input required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
                <Button type="submit" className="w-full">Publish &amp; Alert Eligible Students</Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <div className="space-y-4">
        {data.drives.map((d) => {
          const sp = data.studentProfile;
          const isEligible = sp
            ? sp.cgpa >= d.minCgpa &&
              sp.activeBacklogs <= d.maxBacklogs &&
              d.allowedBranches.includes(sp.branch)
            : true;

          return (
            <Card key={d.id}>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Briefcase className="h-4 w-4 text-primary" />
                      <CardTitle className="text-lg">{d.companyName} — {d.roleTitle}</CardTitle>
                      <Badge variant="success" className="font-mono">{d.packageLpa} LPA</Badge>
                    </div>
                    <CardDescription className="mt-1 flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {d.location}</span>
                      <span>Deadline: {formatDate(d.deadline)}</span>
                      <span className="font-mono">Min CGPA: {d.minCgpa} • Max BL: {d.maxBacklogs} • Branches: {d.allowedBranches.join(", ")}</span>
                    </CardDescription>
                  </div>

                  {!canManage && (
                    <div>
                      {d.myAppStatus ? (
                        <Badge variant="info" className="gap-1 py-1 px-3">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Status: {d.myAppStatus}
                        </Badge>
                      ) : isEligible ? (
                        <Button
                          size="sm"
                          onClick={() =>
                            applyPlacementDriveAction(d.id)
                              .then(() => toast.success(`Applied to ${d.companyName}!`))
                              .catch((err) => toast.error(err.message))
                          }
                        >
                          One-Click Apply
                        </Button>
                      ) : (
                        <Badge variant="destructive" className="gap-1">
                          <ShieldAlert className="h-3.5 w-3.5" /> Not Eligible
                        </Badge>
                      )}
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="text-sm text-muted-foreground">{d.description}</p>

                {canManage && d.applications.length > 0 && (
                  <div className="rounded-xl border border-border overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/50 uppercase text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2 text-left">Applicant</th>
                          <th className="px-3 py-2 text-right">CGPA</th>
                          <th className="px-3 py-2 text-right">Stage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {d.applications.map((app) => (
                          <tr key={app.id}>
                            <td className="px-3 py-2 font-medium">{app.studentName} <span className="font-mono text-muted-foreground">({app.enrollmentNo})</span></td>
                            <td className="px-3 py-2 text-right font-mono">{app.cgpa.toFixed(2)}</td>
                            <td className="px-3 py-2 text-right">
                              <select
                                className="h-7 rounded border border-input bg-background px-2 text-xs font-mono"
                                value={app.status}
                                onChange={(e) =>
                                  updatePlacementApplicationStatusAction(app.id, e.target.value as PlacementAppStatus)
                                    .then(() => toast.success("Candidate stage updated"))
                                }
                              >
                                {Object.values(PlacementAppStatus).map((st) => (
                                  <option key={st} value={st}>{st}</option>
                                ))}
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
