"use client";

import * as React from "react";
import { toast } from "sonner";
import { CheckCircle2, Download, FileBadge2, LifeBuoy, ShieldAlert } from "lucide-react";
import { CertificateType } from "@prisma/client";
import {
  createHelpdeskTicketAction,
  issueCertificateAction,
  requestCertificateAction,
  resolveHelpdeskTicketAction,
} from "@/actions/certificates";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface CertificatesData {
  role: string;
  requests: {
    id: string;
    requestNumber: string;
    studentName: string;
    enrollmentNo: string;
    certificateType: CertificateType;
    purpose: string;
    status: string;
    accountsCleared: boolean;
    libraryCleared: boolean;
    hostelCleared: boolean;
    issuedCode: string | null;
    remarks: string | null;
    createdAt: string;
  }[];
  tickets: {
    id: string;
    ticketNumber: string;
    studentName: string;
    category: string;
    subject: string;
    description: string;
    status: string;
    resolution: string | null;
  }[];
}

export function CertificatesClient({ data }: { data: CertificatesData }) {
  const isStaff = data.role === "SUPER_ADMIN" || data.role === "FINANCE_OFFICER";

  const [certType, setCertType] = React.useState<CertificateType>(CertificateType.BONAFIDE);
  const [purpose, setPurpose] = React.useState("");

  const [ticketCat, setTicketCat] = React.useState("ACADEMICS");
  const [ticketSubj, setTicketSubj] = React.useState("");
  const [ticketDesc, setTicketDesc] = React.useState("");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Certificates, No-Dues Exit &amp; Campus Helpdesk</h1>
        <p className="text-sm text-muted-foreground">
          Bonafide, Character, Migration &amp; TC workflow with automated No-Dues checks across Accounts, Library &amp; Hostel
        </p>
      </div>

      <Tabs defaultValue="certificates">
        <TabsList>
          <TabsTrigger value="certificates">Certificates ({data.requests.length})</TabsTrigger>
          <TabsTrigger value="helpdesk">Campus Helpdesk ({data.tickets.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="certificates" className="mt-4 grid gap-4 lg:grid-cols-3">
          {!isStaff && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <FileBadge2 className="h-4 w-4 text-primary" /> Request Official Certificate
                </CardTitle>
                <CardDescription>Auto-verifies Accounts &amp; Library No-Dues status</CardDescription>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await requestCertificateAction({ certificateType: certType, purpose });
                    toast.success("Certificate request submitted & No-Dues checked.");
                    setPurpose("");
                  }}
                  className="space-y-3"
                >
                  <div>
                    <Label>Certificate Type</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={certType} onChange={(e) => setCertType(e.target.value as CertificateType)}>
                      <option value="BONAFIDE">Bonafide Certificate</option>
                      <option value="CHARACTER">Character Certificate</option>
                      <option value="MIGRATION">Migration Certificate</option>
                      <option value="TRANSFER">Transfer Certificate (TC)</option>
                    </select>
                  </div>
                  <div>
                    <Label>Purpose</Label>
                    <Input required value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="Education Loan / Visa Application" />
                  </div>
                  <Button type="submit" className="w-full">Submit &amp; Run No-Dues Check</Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card className={isStaff ? "lg:col-span-3" : "lg:col-span-2"}>
            <CardHeader>
              <CardTitle className="text-base">Certificate &amp; No-Dues Queue</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.requests.map((r) => (
                <div key={r.id} className="rounded-xl border border-border p-3.5 text-sm space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs font-semibold text-primary mr-2">{r.requestNumber}</span>
                      <span className="font-semibold">{r.certificateType}</span> • {r.studentName} (<span className="font-mono text-xs">{r.enrollmentNo}</span>)
                    </div>
                    <Badge variant={r.status === "ISSUED" ? "success" : r.status === "APPROVED" ? "info" : "warning"}>
                      {r.status}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">Purpose: {r.purpose} • Requested {formatDate(r.createdAt)}</p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex gap-2 text-[11px] font-mono">
                      <span className={`inline-flex items-center gap-1 ${r.accountsCleared ? "text-emerald-600" : "text-rose-600"}`}>
                        {r.accountsCleared ? <CheckCircle2 className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />} Accounts
                      </span>
                      <span className={`inline-flex items-center gap-1 ${r.libraryCleared ? "text-emerald-600" : "text-rose-600"}`}>
                        {r.libraryCleared ? <CheckCircle2 className="h-3 w-3" /> : <ShieldAlert className="h-3 w-3" />} Library
                      </span>
                      <span className="inline-flex items-center gap-1 text-emerald-600">
                        <CheckCircle2 className="h-3 w-3" /> Hostel
                      </span>
                    </div>

                    <div className="flex gap-2">
                      {r.status === "ISSUED" && (
                        <Button asChild size="sm" variant="outline">
                          <a href={`/api/pdf/certificate/${r.id}`} target="_blank" rel="noreferrer">
                            <Download className="h-3.5 w-3.5 mr-1" /> Certificate PDF
                          </a>
                        </Button>
                      )}
                      {isStaff && r.status !== "ISSUED" && (
                        <Button
                          size="sm"
                          onClick={() =>
                            issueCertificateAction(r.id)
                              .then(() => toast.success("Certificate issued & signed!"))
                              .catch((err) => toast.error(err.message))
                          }
                        >
                          Verify Clearance &amp; Issue PDF
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="helpdesk" className="mt-4 grid gap-4 lg:grid-cols-3">
          {!isStaff && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2"><LifeBuoy className="h-4 w-4 text-primary" /> Open Helpdesk Ticket</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await createHelpdeskTicketAction({ category: ticketCat, subject: ticketSubj, description: ticketDesc });
                    toast.success("Support ticket raised.");
                    setTicketSubj("");
                    setTicketDesc("");
                  }}
                  className="space-y-3"
                >
                  <div>
                    <Label>Category</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={ticketCat} onChange={(e) => setTicketCat(e.target.value)}>
                      <option value="ACADEMICS">Academics</option>
                      <option value="ACCOUNTS">Accounts &amp; Fees</option>
                      <option value="HOSTEL">Hostel &amp; Mess</option>
                      <option value="EXAM_CELL">Exam Cell</option>
                      <option value="IT_PORTAL">IT Portal</option>
                    </select>
                  </div>
                  <div><Label>Subject</Label><Input required value={ticketSubj} onChange={(e) => setTicketSubj(e.target.value)} /></div>
                  <div><Label>Description</Label><Input required value={ticketDesc} onChange={(e) => setTicketDesc(e.target.value)} /></div>
                  <Button type="submit" className="w-full">Raise Ticket</Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card className={isStaff ? "lg:col-span-3" : "lg:col-span-2"}>
            <CardHeader><CardTitle className="text-base">Campus Helpdesk Tickets</CardTitle></CardHeader>
            <CardContent className="space-y-2.5">
              {data.tickets.map((t) => (
                <div key={t.id} className="rounded-lg border border-border p-3 text-xs space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="font-mono font-semibold text-primary">{t.ticketNumber} • {t.category}</span>
                    <Badge variant={t.status === "RESOLVED" ? "success" : "warning"}>{t.status}</Badge>
                  </div>
                  <p className="font-semibold text-sm">{t.subject}</p>
                  <p className="text-muted-foreground">{t.description}</p>
                  {t.resolution && <p className="text-emerald-600 font-medium">Resolution: {t.resolution}</p>}
                  {isStaff && t.status !== "RESOLVED" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        resolveHelpdeskTicketAction(t.id, "Resolved by University Administration.")
                          .then(() => toast.success("Ticket marked resolved"))
                      }
                    >
                      Mark Resolved
                    </Button>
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
