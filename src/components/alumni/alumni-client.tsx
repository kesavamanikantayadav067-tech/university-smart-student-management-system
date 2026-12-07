"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Award, Briefcase, ExternalLink } from "lucide-react";
import { updateAlumniProfileAction } from "@/actions/staff";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AlumniClient({
  canManage,
  currentStudentId,
  alumni,
}: {
  canManage: boolean;
  currentStudentId?: string | null;
  alumni: {
    id: string;
    studentId: string;
    name: string;
    email: string;
    enrollmentNo: string;
    programCode: string;
    graduationYear: number;
    degreeAwarded: string;
    finalCgpa: number;
    currentCompany: string | null;
    currentRole: string | null;
    city: string | null;
    linkedInUrl: string | null;
    isMentorAvailable: boolean;
  }[];
}) {
  const router = useRouter();
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({
    currentCompany: "",
    currentRole: "",
    city: "",
    linkedInUrl: "",
    isMentorAvailable: false,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Award className="h-6 w-6 text-primary" /> Alumni Network &amp; Graduate Registry
        </h1>
        <p className="text-sm text-muted-foreground">
          Verified graduates, career placements &amp; mentorship registry (graduated via Student Lifecycle)
        </p>
      </div>

      {alumni.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            No graduated alumni records yet. Graduate students from the Student Profile lifecycle dialog.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {alumni.map((a) => {
            const canEdit = canManage || currentStudentId === a.studentId;
            return (
              <Card key={a.id}>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">{a.name}</CardTitle>
                      <CardDescription className="font-mono text-xs">
                        {a.enrollmentNo} • Class of {a.graduationYear}
                      </CardDescription>
                    </div>
                    {a.isMentorAvailable && <Badge variant="success">Mentor</Badge>}
                  </div>
                </CardHeader>
                <CardContent className="space-y-2.5 text-xs">
                  <p>
                    <strong>{a.degreeAwarded}</strong> ({a.programCode}) • Final CGPA:{" "}
                    <span className="font-mono font-semibold">{a.finalCgpa.toFixed(2)}</span>
                  </p>
                  {a.currentCompany ? (
                    <p className="flex items-center gap-1.5 text-muted-foreground">
                      <Briefcase className="h-3.5 w-3.5" /> {a.currentRole} at <strong>{a.currentCompany}</strong> ({a.city})
                    </p>
                  ) : (
                    <p className="text-muted-foreground">Career profile not updated yet.</p>
                  )}

                  {a.linkedInUrl && (
                    <a href={a.linkedInUrl} target="_blank" rel="noreferrer" className="text-primary underline inline-flex items-center gap-1">
                      LinkedIn Profile <ExternalLink className="h-3 w-3" />
                    </a>
                  )}

                  {canEdit && editingId !== a.id && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full mt-2"
                      onClick={() => {
                        setEditingId(a.id);
                        setForm({
                          currentCompany: a.currentCompany || "",
                          currentRole: a.currentRole || "",
                          city: a.city || "",
                          linkedInUrl: a.linkedInUrl || "",
                          isMentorAvailable: a.isMentorAvailable,
                        });
                      }}
                    >
                      Update Career Info
                    </Button>
                  )}

                  {editingId === a.id && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        await updateAlumniProfileAction({ alumniId: a.id, ...form });
                        toast.success("Alumni profile updated.");
                        setEditingId(null);
                        router.refresh();
                      }}
                      className="space-y-2 pt-2 border-t border-border"
                    >
                      <div><Label>Company</Label><Input required value={form.currentCompany} onChange={(e) => setForm({ ...form, currentCompany: e.target.value })} /></div>
                      <div><Label>Role</Label><Input required value={form.currentRole} onChange={(e) => setForm({ ...form, currentRole: e.target.value })} /></div>
                      <div><Label>City</Label><Input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></div>
                      <div><Label>LinkedIn URL</Label><Input value={form.linkedInUrl} onChange={(e) => setForm({ ...form, linkedInUrl: e.target.value })} /></div>
                      <label className="flex items-center gap-2">
                        <input type="checkbox" checked={form.isMentorAvailable} onChange={(e) => setForm({ ...form, isMentorAvailable: e.target.checked })} />
                        Available for student mentoring
                      </label>
                      <div className="flex gap-2">
                        <Button type="submit" size="sm" className="flex-1">Save</Button>
                        <Button type="button" size="sm" variant="ghost" onClick={() => setEditingId(null)}>Cancel</Button>
                      </div>
                    </form>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
