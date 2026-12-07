"use client";

import * as React from "react";
import { toast } from "sonner";
import { AlertCircle, CalendarDays, Plus, Trash2 } from "lucide-react";
import { SlotType } from "@prisma/client";
import { createTimetableSlotAction, deleteTimetableSlotAction } from "@/actions/academics";
import { DAYS_OF_WEEK } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface TimetableSlotItem {
  id: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  roomNumber: string;
  slotType: SlotType;
  courseCode: string;
  courseTitle: string;
  facultyName: string;
  sectionLabel: string;
}

export interface OfferingOption {
  id: string;
  label: string;
}

export function TimetableClient({
  slots,
  offerings,
  canEdit,
}: {
  slots: TimetableSlotItem[];
  offerings: OfferingOption[];
  canEdit: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [clashError, setClashError] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({
    courseOfferingId: offerings[0]?.id ?? "",
    dayOfWeek: 1,
    startTime: "09:00",
    endTime: "10:00",
    roomNumber: "AB1-301",
    slotType: SlotType.LECTURE as SlotType,
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setClashError(null);
    try {
      await createTimetableSlotAction(form);
      toast.success("Clash-free timetable slot scheduled!");
      setOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Conflict detected";
      setClashError(msg);
      toast.error(msg);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Clash-Free Weekly Timetable</h1>
          <p className="text-sm text-muted-foreground">
            Automated conflict guard prevents double-booking of Faculty, Lecture Halls, or Sections
          </p>
        </div>
        {canEdit && (
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm"><Plus className="h-4 w-4 mr-1.5" /> Schedule Slot</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Schedule Timetable Slot</DialogTitle>
                <DialogDescription>
                  Conflicts with existing section, faculty, or room bookings are automatically blocked.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleAdd} className="space-y-3">
                {clashError && (
                  <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{clashError}</span>
                  </div>
                )}
                <div>
                  <Label>Course Offering</Label>
                  <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={form.courseOfferingId} onChange={(e) => setForm({ ...form, courseOfferingId: e.target.value })}>
                    {offerings.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <Label>Day</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={form.dayOfWeek} onChange={(e) => setForm({ ...form, dayOfWeek: Number(e.target.value) })}>
                      {DAYS_OF_WEEK.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <Label>Type</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={form.slotType} onChange={(e) => setForm({ ...form, slotType: e.target.value as SlotType })}>
                      <option value="LECTURE">LECTURE</option>
                      <option value="TUTORIAL">TUTORIAL</option>
                      <option value="LAB">LAB</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div><Label>Start</Label><Input type="time" value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} /></div>
                  <div><Label>End</Label><Input type="time" value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} /></div>
                  <div><Label>Room</Label><Input required value={form.roomNumber} onChange={(e) => setForm({ ...form, roomNumber: e.target.value })} /></div>
                </div>
                <Button type="submit" className="w-full">Verify &amp; Save Slot</Button>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {DAYS_OF_WEEK.map((day) => {
          const daySlots = slots.filter((s) => s.dayOfWeek === day.value);
          return (
            <Card key={day.value}>
              <CardHeader className="pb-3 border-b border-border">
                <CardTitle className="text-sm font-semibold flex items-center justify-between">
                  <span className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-primary" /> {day.label}</span>
                  <Badge variant="secondary" className="font-mono text-[10px]">{daySlots.length} slots</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-3 space-y-2.5">
                {daySlots.length === 0 ? (
                  <p className="text-xs text-muted-foreground py-4 text-center">No sessions scheduled.</p>
                ) : (
                  daySlots.map((s) => (
                    <div key={s.id} className="rounded-lg border border-border p-3 text-xs space-y-1 bg-muted/20">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-primary">{s.startTime} - {s.endTime}</span>
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline" className="text-[10px] font-mono">{s.roomNumber}</Badge>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => deleteTimetableSlotAction(s.id).then(() => toast.success("Slot removed"))}
                              className="text-muted-foreground hover:text-destructive cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="font-semibold text-sm">{s.courseCode} — {s.courseTitle}</p>
                      <p className="text-muted-foreground">{s.facultyName} • {s.sectionLabel}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
