"use client";

import * as React from "react";
import { toast } from "sonner";
import { Megaphone, Pin, Plus } from "lucide-react";
import { AnnouncementPriority } from "@prisma/client";
import { createAnnouncementAction } from "@/actions/admin";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface NoticeItem {
  id: string;
  title: string;
  content: string;
  audience: string;
  priority: AnnouncementPriority;
  isPinned: boolean;
  authorName: string;
  createdAt: string;
}

export function NoticesClient({
  notices,
  canPost,
}: {
  notices: NoticeItem[];
  canPost: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [form, setForm] = React.useState({
    title: "",
    content: "",
    audience: "ALL",
    priority: AnnouncementPriority.NORMAL as AnnouncementPriority,
    isPinned: false,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">University Notice Board</h1>
          <p className="text-sm text-muted-foreground">
            Official institutional circulars, exam advisories &amp; placement updates
          </p>
        </div>
        {canPost && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm"><Plus className="h-4 w-4 mr-1.5" /> Publish Circular</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader><DialogTitle>Publish Institutional Notice</DialogTitle></DialogHeader>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await createAnnouncementAction(form);
                  toast.success("Notice published.");
                  setOpen(false);
                }}
                className="space-y-3"
              >
                <div><Label>Title</Label><Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
                <div><Label>Content</Label><Input required value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} /></div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label>Audience</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
                      <option value="ALL">ALL</option>
                      <option value="STUDENTS">STUDENTS</option>
                      <option value="FACULTY">FACULTY</option>
                    </select>
                  </div>
                  <div>
                    <Label>Priority</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as AnnouncementPriority })}>
                      <option value="NORMAL">NORMAL</option>
                      <option value="IMPORTANT">IMPORTANT</option>
                      <option value="URGENT">URGENT</option>
                    </select>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.isPinned} onChange={(e) => setForm({ ...form, isPinned: e.target.checked })} />
                  Pin to top of notice board
                </label>
                <Button type="submit" className="w-full">Publish</Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <div className="space-y-4">
        {notices.map((n) => (
          <Card key={n.id} className={n.isPinned ? "border-primary/40" : ""}>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {n.isPinned ? <Pin className="h-4 w-4 text-primary" /> : <Megaphone className="h-4 w-4 text-muted-foreground" />}
                  <CardTitle className="text-base">{n.title}</CardTitle>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-mono text-[10px]">{n.audience}</Badge>
                  <Badge variant={n.priority === "URGENT" ? "destructive" : n.priority === "IMPORTANT" ? "warning" : "secondary"}>
                    {n.priority}
                  </Badge>
                </div>
              </div>
              <CardDescription>Posted by {n.authorName} • {formatDateTime(n.createdAt)}</CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">{n.content}</CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
