"use client";

import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { CheckCircle2, GraduationCap, UserPlus, XCircle } from "lucide-react";
import { AdmissionStatus } from "@prisma/client";
import { enrollApplicantAction, updateAdmissionStatusAction } from "@/actions/admissions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export interface AdmissionRow {
  id: string;
  applicationNo: string;
  applicantName: string;
  email: string;
  phone: string;
  programName: string;
  previousSchool: string;
  previousScorePct: number;
  meritRank: number | null;
  categoryQuota: string;
  status: AdmissionStatus;
  remarks: string | null;
}

export function AdmissionsClient({ applications }: { applications: AdmissionRow[] }) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Admission Applications &amp; Merit List</h1>
          <p className="text-sm text-muted-foreground">
            Verify online applications, publish merit ranks, and confirm student enrollment
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href="/apply" target="_blank">Public Application Form</Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/students/new"><UserPlus className="h-4 w-4 mr-1.5" /> Direct Admission</Link>
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Merit-Ranked Applications ({applications.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-left">App #</th>
                <th className="px-4 py-3 text-left">Applicant</th>
                <th className="px-4 py-3 text-left">Program &amp; Quota</th>
                <th className="px-4 py-3 text-right">Score %</th>
                <th className="px-4 py-3 text-left">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {applications.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3 font-mono font-semibold text-primary">{a.applicationNo}</td>
                  <td className="px-4 py-3">
                    <span className="font-medium">{a.applicantName}</span>
                    <span className="block text-xs text-muted-foreground">{a.email} • {a.previousSchool}</span>
                  </td>
                  <td className="px-4 py-3 text-xs">{a.programName} <Badge variant="secondary" className="ml-1 text-[10px]">{a.categoryQuota}</Badge></td>
                  <td className="px-4 py-3 text-right font-mono font-bold">{a.previousScorePct.toFixed(1)}%</td>
                  <td className="px-4 py-3">
                    <Badge variant={a.status === "ENROLLED" || a.status === "APPROVED" ? "success" : a.status === "REJECTED" ? "destructive" : "warning"}>
                      {a.status}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right space-x-1.5">
                    {a.status !== "ENROLLED" && a.status !== "REJECTED" && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            updateAdmissionStatusAction(a.id, AdmissionStatus.APPROVED, "Verified by Admissions Cell")
                              .then(() => toast.success("Application approved"))
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Approve
                        </Button>
                        <Button
                          size="sm"
                          onClick={() =>
                            enrollApplicantAction(a.id)
                              .then((res) => toast.success(`Enrolled as ${res.enrollmentNo}`))
                              .catch((err) => toast.error(err.message))
                          }
                        >
                          <GraduationCap className="h-3.5 w-3.5 mr-1" /> Enroll
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() =>
                            updateAdmissionStatusAction(a.id, AdmissionStatus.REJECTED, "Criteria not met")
                              .then(() => toast.info("Application rejected"))
                          }
                        >
                          <XCircle className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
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
