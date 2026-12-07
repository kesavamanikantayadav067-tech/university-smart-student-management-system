"use client";

import * as React from "react";
import { toast } from "sonner";
import { BellRing, Code2, Mail, MessageSquare, Paperclip, Send } from "lucide-react";
import { NotificationChannel, NotificationStatus } from "@prisma/client";
import { triggerSandboxNotificationAction } from "@/actions/admin";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface NotificationLogItem {
  id: string;
  channel: NotificationChannel;
  eventType: string;
  recipientName: string;
  recipientEmail: string | null;
  recipientPhone: string | null;
  subject: string | null;
  body: string;
  payloadJson: unknown;
  attachmentName: string | null;
  status: NotificationStatus;
  providerMessageId: string | null;
  createdAt: string;
}

export function NotificationsClient({ logs }: { logs: NotificationLogItem[] }) {
  const [selected, setSelected] = React.useState<NotificationLogItem | null>(logs[0] ?? null);
  const [channel, setChannel] = React.useState<"WHATSAPP" | "EMAIL">("WHATSAPP");
  const [eventType, setEventType] = React.useState("ABSENCE_ALERT");
  const [recipientName, setRecipientName] = React.useState("");
  const [recipientContact, setRecipientContact] = React.useState("");
  const [body, setBody] = React.useState("");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Notification Delivery &amp; Logs Console</h1>
        <p className="text-sm text-muted-foreground">
          Inspect Resend/SMTP emails (with PDF attachments), Meta WhatsApp Cloud / Twilio payloads, and institutional delivery logs
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <BellRing className="h-4 w-4 text-primary" /> Dispatch Notification Test
          </CardTitle>
          <CardDescription>
            Dispatches through NotificationService and records exact payload in PostgreSQL
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                await triggerSandboxNotificationAction({
                  channel,
                  eventType,
                  recipientName,
                  recipientContact,
                  body,
                });
                toast.success(`${channel} notification logged and dispatched!`);
                setBody("");
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Failed to dispatch notification");
              }
            }}
            className="grid gap-3 sm:grid-cols-6 items-end"
          >
            <div>
              <Label>Channel</Label>
              <select
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                value={channel}
                onChange={(e) => {
                  const ch = e.target.value as "WHATSAPP" | "EMAIL";
                  setChannel(ch);
                  setRecipientContact("");
                }}
              >
                <option value="WHATSAPP">WHATSAPP</option>
                <option value="EMAIL">EMAIL</option>
              </select>
            </div>
            <div>
              <Label>Event Trigger</Label>
              <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={eventType} onChange={(e) => setEventType(e.target.value)}>
                <option value="ABSENCE_ALERT">ABSENCE_ALERT</option>
                <option value="SHORTAGE_WARNING">SHORTAGE_WARNING</option>
                <option value="FEE_REMINDER">FEE_REMINDER</option>
                <option value="PAYMENT_RECEIPT">PAYMENT_RECEIPT</option>
                <option value="EXAM_RESULT">EXAM_RESULT</option>
                <option value="PLACEMENT_DRIVE">PLACEMENT_DRIVE</option>
              </select>
            </div>
            <div>
              <Label>Recipient</Label>
              <Input required value={recipientName} onChange={(e) => setRecipientName(e.target.value)} placeholder="Recipient name" />
            </div>
            <div>
              <Label>{channel === "EMAIL" ? "Email" : "Phone"}</Label>
              <Input
                required
                value={recipientContact}
                onChange={(e) => setRecipientContact(e.target.value)}
                placeholder={channel === "EMAIL" ? "recipient@university.edu" : "+9198XXXXXXXX"}
              />
            </div>
            <div className="sm:col-span-2 flex gap-2">
              <Input required value={body} onChange={(e) => setBody(e.target.value)} placeholder="Message payload..." />
              <Button type="submit" size="sm" className="shrink-0">
                <Send className="h-3.5 w-3.5 mr-1" /> Test
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-base">Delivery Stream ({logs.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 max-h-[540px] overflow-y-auto">
            {logs.map((log) => (
              <button
                key={log.id}
                type="button"
                onClick={() => setSelected(log)}
                className={`w-full text-left rounded-xl border p-3 text-xs transition-colors cursor-pointer ${
                  selected?.id === log.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {log.channel === "WHATSAPP" ? (
                      <MessageSquare className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <Mail className="h-4 w-4 text-blue-600" />
                    )}
                    <span className="font-mono font-semibold">{log.eventType}</span>
                    <Badge variant={log.status === "FAILED" ? "destructive" : log.status === "SENT" ? "success" : "info"} className="text-[10px]">
                      {log.status}
                    </Badge>
                  </div>
                  <span className="font-mono text-muted-foreground">{formatDateTime(log.createdAt)}</span>
                </div>
                <p className="font-medium mt-1">
                  To: {log.recipientName} ({log.recipientEmail || log.recipientPhone})
                </p>
                <p className="text-muted-foreground truncate mt-0.5">{log.subject || log.body}</p>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Code2 className="h-4 w-4 text-primary" /> Payload Inspector
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {selected ? (
              <>
                <div className="rounded-lg border border-border p-3 bg-muted/30 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="font-mono font-semibold text-primary">{selected.channel} • {selected.eventType}</span>
                    <Badge variant="outline" className="font-mono text-[10px]">{selected.providerMessageId}</Badge>
                  </div>
                  {selected.subject && <p className="font-semibold">Subject: {selected.subject}</p>}
                  <p className="text-foreground whitespace-pre-wrap">{selected.body}</p>
                  {selected.attachmentName && (
                    <p className="inline-flex items-center gap-1 text-emerald-600 font-mono pt-1">
                      <Paperclip className="h-3.5 w-3.5" /> Attachment: {selected.attachmentName}
                    </p>
                  )}
                </div>
                <div>
                  <p className="font-semibold text-muted-foreground mb-1">JSON Event Payload</p>
                  <pre className="rounded-lg border border-border bg-slate-950 text-slate-100 p-3 font-mono text-[11px] overflow-x-auto">
                    {JSON.stringify(selected.payloadJson, null, 2)}
                  </pre>
                </div>
              </>
            ) : (
              <p className="text-muted-foreground">Select a delivery log to inspect its payload.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
