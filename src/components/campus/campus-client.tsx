"use client";

import * as React from "react";
import { toast } from "sonner";
import { BedDouble, Bus, Plus, Utensils } from "lucide-react";
import { MessPlan } from "@prisma/client";
import {
  allotHostelRoomAction,
  logHostelVisitorAction,
  logVehicleMaintenanceAction,
  subscribeTransportAction,
} from "@/actions/campus";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface CampusData {
  canManage: boolean;
  students: { id: string; name: string; enrollmentNo: string }[];
  blocks: {
    id: string;
    name: string;
    genderType: string;
    wardenName: string;
    rooms: { id: string; roomNumber: string; roomType: string; capacity: number; occupiedCount: number; semesterFee: number }[];
  }[];
  allotments: {
    id: string;
    studentName: string;
    enrollmentNo: string;
    blockName: string;
    roomNumber: string;
    bedNumber: string;
    messPlan: MessPlan;
    messFee: number;
  }[];
  routes: {
    id: string;
    routeCode: string;
    routeName: string;
    vehicleNo: string;
    driverName: string;
    stops: string;
    semesterFee: number;
    subscriberCount: number;
  }[];
  transportSubs: {
    id: string;
    studentName: string;
    enrollmentNo: string;
    routeCode: string;
    routeName: string;
    boardingStop: string;
  }[];
  visitors: {
    id: string;
    visitorName: string;
    relation: string;
    studentName: string;
    blockName: string;
    purpose: string;
    checkInAt: string;
  }[];
  maintenances: {
    id: string;
    routeCode: string;
    vehicleNo: string;
    serviceType: string;
    serviceDate: string;
    costInr: number;
    odometerKm: number;
  }[];
}

export function CampusClient({ data }: { data: CampusData }) {
  const [hostelOpen, setHostelOpen] = React.useState(false);
  const [busOpen, setBusOpen] = React.useState(false);

  const availableRooms = data.blocks.flatMap((b) =>
    b.rooms.filter((r) => r.occupiedCount < r.capacity).map((r) => ({ id: r.id, label: `${b.name} • ${r.roomNumber} (${r.roomType})` }))
  );

  const [hostelForm, setHostelForm] = React.useState({
    studentId: data.students[0]?.id ?? "",
    roomId: availableRooms[0]?.id ?? "",
    bedNumber: "Bed-A",
    messPlan: MessPlan.VEG_STANDARD as MessPlan,
  });

  const [busForm, setBusForm] = React.useState({
    studentId: data.students[0]?.id ?? "",
    routeId: data.routes[0]?.id ?? "",
    boardingStop: "Indiranagar Metro",
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Hostel, Mess &amp; Campus Transport</h1>
          <p className="text-sm text-muted-foreground">
            Bed capacity management &amp; automated fee-ledger synchronization
          </p>
        </div>
        {data.canManage && (
          <div className="flex gap-2">
            <Dialog open={hostelOpen} onOpenChange={setHostelOpen}>
              <DialogTrigger asChild>
                <Button size="sm"><Plus className="h-4 w-4 mr-1.5" /> Allot Hostel Bed</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Allot Hostel Room &amp; Mess Plan</DialogTitle></DialogHeader>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await allotHostelRoomAction(hostelForm);
                      toast.success("Hostel bed allotted & charges synced to student Fee Ledger!");
                      setHostelOpen(false);
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : "Failed");
                    }
                  }}
                  className="space-y-3"
                >
                  <div>
                    <Label>Student</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={hostelForm.studentId} onChange={(e) => setHostelForm({ ...hostelForm, studentId: e.target.value })}>
                      {data.students.map((s) => <option key={s.id} value={s.id}>{s.enrollmentNo} — {s.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <Label>Available Room</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={hostelForm.roomId} onChange={(e) => setHostelForm({ ...hostelForm, roomId: e.target.value })}>
                      {availableRooms.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label>Bed</Label><Input value={hostelForm.bedNumber} onChange={(e) => setHostelForm({ ...hostelForm, bedNumber: e.target.value })} /></div>
                    <div>
                      <Label>Mess Plan</Label>
                      <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={hostelForm.messPlan} onChange={(e) => setHostelForm({ ...hostelForm, messPlan: e.target.value as MessPlan })}>
                        <option value="VEG_STANDARD">VEG_STANDARD (₹18k)</option>
                        <option value="NON_VEG">NON_VEG (₹18k)</option>
                        <option value="SPECIAL_DIET">SPECIAL_DIET (₹22k)</option>
                      </select>
                    </div>
                  </div>
                  <Button type="submit" className="w-full">Allot &amp; Sync Fee Ledger</Button>
                </form>
              </DialogContent>
            </Dialog>

            <Dialog open={busOpen} onOpenChange={setBusOpen}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline"><Bus className="h-4 w-4 mr-1.5" /> Assign Bus Route</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Subscribe Campus Transport</DialogTitle></DialogHeader>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await subscribeTransportAction(busForm);
                    toast.success("Transport pass assigned & fee synced to invoice!");
                    setBusOpen(false);
                  }}
                  className="space-y-3"
                >
                  <div>
                    <Label>Student</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={busForm.studentId} onChange={(e) => setBusForm({ ...busForm, studentId: e.target.value })}>
                      {data.students.map((s) => <option key={s.id} value={s.id}>{s.enrollmentNo} — {s.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <Label>Route</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={busForm.routeId} onChange={(e) => setBusForm({ ...busForm, routeId: e.target.value })}>
                      {data.routes.map((r) => <option key={r.id} value={r.id}>{r.routeCode} — {r.routeName} ({formatCurrency(r.semesterFee)})</option>)}
                    </select>
                  </div>
                  <div><Label>Boarding Stop</Label><Input required value={busForm.boardingStop} onChange={(e) => setBusForm({ ...busForm, boardingStop: e.target.value })} /></div>
                  <Button type="submit" className="w-full">Assign &amp; Sync Fee</Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        )}
      </div>

      <Tabs defaultValue="hostel">
        <TabsList>
          <TabsTrigger value="hostel">Hostel Blocks &amp; Rooms</TabsTrigger>
          <TabsTrigger value="allotments">Residents ({data.allotments.length})</TabsTrigger>
          <TabsTrigger value="visitors">Visitor Log ({data.visitors.length})</TabsTrigger>
          <TabsTrigger value="transport">Transport &amp; Fleet ({data.routes.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="hostel" className="mt-4 grid gap-4 md:grid-cols-2">
          {data.blocks.map((b) => (
            <Card key={b.id}>
              <CardHeader>
                <div className="flex justify-between items-center">
                  <CardTitle className="text-base">{b.name}</CardTitle>
                  <Badge variant="info">{b.genderType}</Badge>
                </div>
                <CardDescription>Warden: {b.wardenName}</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {b.rooms.map((r) => (
                  <div key={r.id} className="rounded-lg border border-border p-2.5 text-xs">
                    <div className="flex items-center justify-between font-mono font-semibold">
                      <span>{r.roomNumber}</span>
                      <BedDouble className="h-3.5 w-3.5 text-muted-foreground" />
                    </div>
                    <p className="text-[11px] text-muted-foreground">{r.roomType}</p>
                    <div className="flex items-center justify-between mt-1.5">
                      <Badge variant={r.occupiedCount >= r.capacity ? "destructive" : "success"} className="text-[10px]">
                        {r.occupiedCount}/{r.capacity} beds
                      </Badge>
                      <span className="font-mono text-[10px]">{formatCurrency(r.semesterFee)}</span>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="allotments" className="mt-4">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 text-left">Resident</th>
                    <th className="px-4 py-3 text-left">Block &amp; Room</th>
                    <th className="px-4 py-3 text-left">Mess Plan</th>
                    <th className="px-4 py-3 text-right">Mess Fee</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.allotments.map((a) => (
                    <tr key={a.id}>
                      <td className="px-4 py-3">
                        <span className="font-medium">{a.studentName}</span>
                        <span className="block text-xs font-mono text-muted-foreground">{a.enrollmentNo}</span>
                      </td>
                      <td className="px-4 py-3 text-xs">{a.blockName} • <span className="font-mono font-semibold">{a.roomNumber} ({a.bedNumber})</span></td>
                      <td className="px-4 py-3"><Badge variant="secondary" className="gap-1"><Utensils className="h-3 w-3" /> {a.messPlan}</Badge></td>
                      <td className="px-4 py-3 text-right font-mono">{formatCurrency(a.messFee)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="visitors" className="mt-4 space-y-4">
          {data.canManage && data.blocks[0] && data.students[0] && (
            <Card>
              <CardHeader><CardTitle className="text-base">Log Hostel Visitor Entry</CardTitle></CardHeader>
              <CardContent>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    await logHostelVisitorAction({
                      blockId: String(fd.get("blockId")),
                      studentId: String(fd.get("studentId")),
                      visitorName: String(fd.get("visitorName")),
                      relation: String(fd.get("relation")),
                      phone: String(fd.get("phone")),
                      purpose: String(fd.get("purpose")),
                    });
                    toast.success("Visitor entry logged.");
                    e.currentTarget.reset();
                  }}
                  className="grid gap-2 sm:grid-cols-6"
                >
                  <select name="blockId" className="h-9 rounded-md border border-input bg-background px-2 text-xs">
                    {data.blocks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                  <select name="studentId" className="h-9 rounded-md border border-input bg-background px-2 text-xs">
                    {data.students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <Input name="visitorName" required placeholder="Visitor Name" />
                  <Input name="relation" required placeholder="Relation" />
                  <Input name="phone" required placeholder="Phone" />
                  <div className="flex gap-1">
                    <Input name="purpose" required placeholder="Purpose" />
                    <Button type="submit" size="sm">Log</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-muted/50 uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Visitor</th>
                    <th className="px-4 py-2.5 text-left">Student &amp; Block</th>
                    <th className="px-4 py-2.5 text-left">Purpose</th>
                    <th className="px-4 py-2.5 text-right">Check-In</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.visitors.map((v) => (
                    <tr key={v.id}>
                      <td className="px-4 py-2.5 font-medium">{v.visitorName} ({v.relation})</td>
                      <td className="px-4 py-2.5">{v.studentName} • {v.blockName}</td>
                      <td className="px-4 py-2.5 text-muted-foreground">{v.purpose}</td>
                      <td className="px-4 py-2.5 text-right font-mono">{formatDate(v.checkInAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="transport" className="mt-4 space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {data.routes.map((r) => (
              <Card key={r.id}>
                <CardHeader className="pb-2">
                  <div className="flex justify-between items-center">
                    <Badge variant="info" className="font-mono">{r.routeCode}</Badge>
                    <span className="font-mono text-sm font-bold">{formatCurrency(r.semesterFee)}/sem</span>
                  </div>
                  <CardTitle className="text-base mt-1">{r.routeName}</CardTitle>
                  <CardDescription>Bus {r.vehicleNo} • Driver: {r.driverName}</CardDescription>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">
                  <p>Stops: {r.stops}</p>
                  <p className="font-semibold text-foreground mt-2">{r.subscriberCount} active student passes</p>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader><CardTitle className="text-base">Vehicle Maintenance Ledger</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {data.canManage && data.routes[0] && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const fd = new FormData(e.currentTarget);
                    await logVehicleMaintenanceAction({
                      routeId: String(fd.get("routeId")),
                      serviceType: String(fd.get("serviceType")),
                      serviceDate: String(fd.get("serviceDate")),
                      costInr: Number(fd.get("costInr")),
                      odometerKm: Number(fd.get("odometerKm")),
                    });
                    toast.success("Fleet service logged.");
                    e.currentTarget.reset();
                  }}
                  className="grid gap-2 sm:grid-cols-5 border-b border-border pb-3"
                >
                  <select name="routeId" className="h-9 rounded-md border border-input bg-background px-2 text-xs">
                    {data.routes.map((r) => <option key={r.id} value={r.id}>{r.routeCode} ({r.vehicleNo})</option>)}
                  </select>
                  <Input name="serviceType" required placeholder="Service type" />
                  <Input name="serviceDate" type="date" defaultValue="2026-12-04" required />
                  <Input name="costInr" type="number" required placeholder="Cost INR" />
                  <div className="flex gap-1">
                    <Input name="odometerKm" type="number" required placeholder="Odometer" />
                    <Button type="submit" size="sm">Log</Button>
                  </div>
                </form>
              )}
              {data.maintenances.map((m) => (
                <div key={m.id} className="flex justify-between items-center rounded-lg border border-border p-3 text-xs">
                  <span><strong className="font-mono">{m.routeCode}</strong> ({m.vehicleNo}) • {m.serviceType}</span>
                  <span className="font-mono">{formatDate(m.serviceDate)} • {m.odometerKm.toLocaleString()} km • <strong>{formatCurrency(m.costInr)}</strong></span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
