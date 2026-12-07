"use client";

import * as React from "react";
import { toast } from "sonner";
import { BookMarked, CheckCircle2, Clock, ExternalLink, FileText, Plus, Send, Upload } from "lucide-react";
import { MaterialType } from "@prisma/client";
import {
  createAssignmentAction,
  createQuizAction,
  gradeAssignmentSubmissionAction,
  publishCourseMaterialAction,
  submitAssignmentAction,
  submitQuizAttemptAction,
} from "@/actions/lms";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface LmsData {
  offerings: { id: string; label: string }[];
  materials: {
    id: string;
    courseCode: string;
    title: string;
    moduleName: string;
    materialType: MaterialType;
    resourceUrl: string;
    description: string | null;
  }[];
  assignments: {
    id: string;
    courseCode: string;
    title: string;
    description: string;
    dueDate: string;
    maxMarks: number;
    rubric: string | null;
    mySubmission?: { status: string; marksAwarded: number | null; feedback: string | null; submissionUrl: string } | null;
    submissions: {
      id: string;
      studentName: string;
      enrollmentNo: string;
      submissionUrl: string;
      status: string;
      marksAwarded: number | null;
      feedback: string | null;
    }[];
  }[];
  quizzes: {
    id: string;
    courseCode: string;
    title: string;
    description: string | null;
    durationMinutes: number;
    totalMarks: number;
    attemptCount: number;
    myScore: number | null;
    questions: { id: string; questionText: string; options: string[]; marks: number }[];
  }[];
}

export function LmsClient({ data, isStaff }: { data: LmsData; isStaff: boolean }) {
  const [matOpen, setMatOpen] = React.useState(false);
  const [assignOpen, setAssignOpen] = React.useState(false);
  const [quizOpen, setQuizOpen] = React.useState(false);
  const [activeQuizId, setActiveQuizId] = React.useState<string | null>(null);
  const [quizAnswers, setQuizAnswers] = React.useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = React.useState(0);
  const [submitUrls, setSubmitUrls] = React.useState<Record<string, string>>({});
  const [gradeInputs, setGradeInputs] = React.useState<Record<string, { marks: number; feedback: string }>>({});

  const [quizForm, setQuizForm] = React.useState({
    courseOfferingId: data.offerings[0]?.id ?? "",
    title: "",
    durationMinutes: 10,
    qText: "",
    opt0: "",
    opt1: "",
    opt2: "",
    opt3: "",
    correctIndex: 0,
  });

  React.useEffect(() => {
    if (!activeQuizId || secondsLeft <= 0) return;
    const t = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [activeQuizId, secondsLeft]);

  const [matForm, setMatForm] = React.useState({
    courseOfferingId: data.offerings[0]?.id ?? "",
    title: "",
    moduleName: "Unit 4",
    materialType: MaterialType.SLIDES as MaterialType,
    resourceUrl: "",
    description: "",
  });

  const [assignForm, setAssignForm] = React.useState({
    courseOfferingId: data.offerings[0]?.id ?? "",
    title: "",
    description: "",
    dueDate: "2026-12-18",
    maxMarks: 15,
    rubric: "Design (5), Implementation (6), Benchmarks (4)",
  });

  const handlePublishMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await publishCourseMaterialAction(matForm);
      toast.success("Study material published to LMS.");
      setMatOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to publish material");
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createAssignmentAction(assignForm);
      toast.success("Timed assignment created.");
      setAssignOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create assignment");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">LMS-Lite &amp; Assignments</h1>
          <p className="text-sm text-muted-foreground">
            Syllabus modules, lecture materials, submissions &amp; rubric grading feeding Internal Assessment marks
          </p>
        </div>
        {isStaff && (
          <div className="flex gap-2">
            <Dialog open={matOpen} onOpenChange={setMatOpen}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline"><FileText className="h-4 w-4 mr-1.5" /> Publish Material</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Publish Lecture Material</DialogTitle></DialogHeader>
                <form onSubmit={handlePublishMaterial} className="space-y-3">
                  <div>
                    <Label>Course</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={matForm.courseOfferingId} onChange={(e) => setMatForm({ ...matForm, courseOfferingId: e.target.value })}>
                      {data.offerings.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label>Module</Label><Input required value={matForm.moduleName} onChange={(e) => setMatForm({ ...matForm, moduleName: e.target.value })} /></div>
                    <div>
                      <Label>Type</Label>
                      <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={matForm.materialType} onChange={(e) => setMatForm({ ...matForm, materialType: e.target.value as MaterialType })}>
                        <option value="SLIDES">SLIDES</option>
                        <option value="SYLLABUS">SYLLABUS</option>
                        <option value="READING">READING</option>
                        <option value="VIDEO_LINK">VIDEO_LINK</option>
                      </select>
                    </div>
                  </div>
                  <div><Label>Title</Label><Input required value={matForm.title} onChange={(e) => setMatForm({ ...matForm, title: e.target.value })} /></div>
                  <div><Label>Resource URL (or upload below)</Label><Input type="url" required placeholder="https://... or upload a file below" value={matForm.resourceUrl} onChange={(e) => setMatForm({ ...matForm, resourceUrl: e.target.value })} /></div>
                  <label className="inline-flex items-center gap-1.5 text-xs text-primary cursor-pointer hover:underline">
                    <Upload className="h-3.5 w-3.5" /> Upload PDF/Slide File
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const fd = new FormData();
                        fd.append("file", file);
                        fd.append("category", "MATERIAL");
                        const res = await fetch("/api/uploads", { method: "POST", body: fd });
                        const d = await res.json();
                        if (res.ok) {
                          setMatForm((f) => ({ ...f, resourceUrl: `${window.location.origin}${d.url}` }));
                          toast.success("Material uploaded!");
                        } else toast.error(d.error || "Upload failed");
                      }}
                    />
                  </label>
                  <Button type="submit" className="w-full">Publish to Students</Button>
                </form>
              </DialogContent>
            </Dialog>

            <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
              <DialogTrigger asChild>
                <Button size="sm"><Plus className="h-4 w-4 mr-1.5" /> Create Assignment</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Create Graded Assignment</DialogTitle></DialogHeader>
                <form onSubmit={handleCreateAssignment} className="space-y-3">
                  <div>
                    <Label>Course</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={assignForm.courseOfferingId} onChange={(e) => setAssignForm({ ...assignForm, courseOfferingId: e.target.value })}>
                      {data.offerings.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                    </select>
                  </div>
                  <div><Label>Title</Label><Input required value={assignForm.title} onChange={(e) => setAssignForm({ ...assignForm, title: e.target.value })} /></div>
                  <div><Label>Description</Label><Input required value={assignForm.description} onChange={(e) => setAssignForm({ ...assignForm, description: e.target.value })} /></div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><Label>Due Date</Label><Input type="date" value={assignForm.dueDate} onChange={(e) => setAssignForm({ ...assignForm, dueDate: e.target.value })} /></div>
                    <div><Label>Max Marks</Label><Input type="number" value={assignForm.maxMarks} onChange={(e) => setAssignForm({ ...assignForm, maxMarks: Number(e.target.value) })} /></div>
                  </div>
                  <div><Label>Rubric</Label><Input value={assignForm.rubric} onChange={(e) => setAssignForm({ ...assignForm, rubric: e.target.value })} /></div>
                  <Button type="submit" className="w-full">Publish Assignment</Button>
                </form>
              </DialogContent>
            </Dialog>
            <Dialog open={quizOpen} onOpenChange={setQuizOpen}>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline"><Clock className="h-4 w-4 mr-1.5" /> Create Quiz</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Create Timed MCQ Quiz</DialogTitle></DialogHeader>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await createQuizAction({
                      courseOfferingId: quizForm.courseOfferingId,
                      title: quizForm.title,
                      durationMinutes: quizForm.durationMinutes,
                      questions: [
                        {
                          questionText: quizForm.qText,
                          options: [quizForm.opt0, quizForm.opt1, quizForm.opt2, quizForm.opt3],
                          correctIndex: quizForm.correctIndex,
                          marks: 2,
                        },
                      ],
                    });
                    toast.success("MCQ Quiz published!");
                    setQuizOpen(false);
                  }}
                  className="space-y-3"
                >
                  <div>
                    <Label>Course</Label>
                    <select className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm" value={quizForm.courseOfferingId} onChange={(e) => setQuizForm({ ...quizForm, courseOfferingId: e.target.value })}>
                      {data.offerings.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                    </select>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="col-span-2"><Label>Quiz Title</Label><Input required value={quizForm.title} onChange={(e) => setQuizForm({ ...quizForm, title: e.target.value })} /></div>
                    <div><Label>Mins</Label><Input type="number" min={5} value={quizForm.durationMinutes} onChange={(e) => setQuizForm({ ...quizForm, durationMinutes: Number(e.target.value) })} /></div>
                  </div>
                  <div><Label>Question</Label><Input required value={quizForm.qText} onChange={(e) => setQuizForm({ ...quizForm, qText: e.target.value })} /></div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input required placeholder="Option A" value={quizForm.opt0} onChange={(e) => setQuizForm({ ...quizForm, opt0: e.target.value })} />
                    <Input required placeholder="Option B" value={quizForm.opt1} onChange={(e) => setQuizForm({ ...quizForm, opt1: e.target.value })} />
                    <Input required placeholder="Option C" value={quizForm.opt2} onChange={(e) => setQuizForm({ ...quizForm, opt2: e.target.value })} />
                    <Input required placeholder="Option D" value={quizForm.opt3} onChange={(e) => setQuizForm({ ...quizForm, opt3: e.target.value })} />
                  </div>
                  <div>
                    <Label>Correct Option Index (0-3)</Label>
                    <Input type="number" min={0} max={3} value={quizForm.correctIndex} onChange={(e) => setQuizForm({ ...quizForm, correctIndex: Number(e.target.value) })} />
                  </div>
                  <Button type="submit" className="w-full">Publish Quiz</Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        )}
      </div>

      <Tabs defaultValue="assignments">
        <TabsList>
          <TabsTrigger value="assignments">Assignments ({data.assignments.length})</TabsTrigger>
          <TabsTrigger value="quizzes">Online Quizzes ({data.quizzes.length})</TabsTrigger>
          <TabsTrigger value="materials">Course Materials ({data.materials.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="assignments" className="mt-4 space-y-4">
          {data.assignments.map((a) => (
            <Card key={a.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="info" className="font-mono">{a.courseCode}</Badge>
                    <CardTitle className="text-base">{a.title}</CardTitle>
                  </div>
                  <span className="font-mono text-xs text-muted-foreground">
                    Due: {formatDate(a.dueDate)} • Max: {a.maxMarks} marks
                  </span>
                </div>
                <CardDescription>{a.description}</CardDescription>
                {a.rubric && <p className="text-xs font-mono text-muted-foreground">Rubric: {a.rubric}</p>}
              </CardHeader>
              <CardContent className="space-y-3">
                {!isStaff && (
                  <div className="rounded-lg border border-border p-3 bg-muted/20 space-y-2">
                    {a.mySubmission && (
                      <div className="flex items-center justify-between text-xs">
                        <span>Status: <Badge variant={a.mySubmission.status === "GRADED" ? "success" : "info"}>{a.mySubmission.status}</Badge></span>
                        {a.mySubmission.marksAwarded !== null && (
                          <span className="font-mono font-bold text-emerald-600">
                            Score: {a.mySubmission.marksAwarded}/{a.maxMarks} — {a.mySubmission.feedback}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2 items-center">
                      <Input
                        className="flex-1"
                        placeholder="Paste submission URL or upload file..."
                        value={submitUrls[a.id] ?? a.mySubmission?.submissionUrl ?? ""}
                        onChange={(e) => setSubmitUrls({ ...submitUrls, [a.id]: e.target.value })}
                      />
                      <label className="inline-flex items-center gap-1 rounded-md border border-input px-2.5 h-9 text-xs cursor-pointer hover:bg-muted">
                        <Upload className="h-3.5 w-3.5" /> File
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const fd = new FormData();
                            fd.append("file", file);
                            fd.append("category", "ASSIGNMENT");
                            const res = await fetch("/api/uploads", { method: "POST", body: fd });
                            const d = await res.json();
                            if (res.ok) {
                              setSubmitUrls({ ...submitUrls, [a.id]: `${window.location.origin}${d.url}` });
                              toast.success("Assignment file uploaded!");
                            } else toast.error(d.error || "Upload failed");
                          }}
                        />
                      </label>
                      <Button
                        size="sm"
                        onClick={() =>
                          submitAssignmentAction({
                            assignmentId: a.id,
                            submissionUrl: submitUrls[a.id] || "https://github.com/student/submission",
                          })
                            .then(() => toast.success("Assignment submitted!"))
                            .catch((err) => toast.error(err.message))
                        }
                      >
                        <Send className="h-3.5 w-3.5 mr-1" /> Submit
                      </Button>
                    </div>
                  </div>
                )}

                {isStaff && a.submissions.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Student Submissions ({a.submissions.length})
                    </p>
                    {a.submissions.map((sub) => (
                      <div key={sub.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-2.5 text-xs">
                        <div>
                          <span className="font-semibold">{sub.studentName}</span> (<span className="font-mono">{sub.enrollmentNo}</span>)
                          <a href={sub.submissionUrl} target="_blank" rel="noreferrer" className="block text-primary hover:underline truncate max-w-xs">
                            {sub.submissionUrl}
                          </a>
                        </div>
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            className="w-20 h-8 text-xs font-mono"
                            placeholder="Marks"
                            defaultValue={sub.marksAwarded ?? 13}
                            onChange={(e) =>
                              setGradeInputs({
                                ...gradeInputs,
                                [sub.id]: {
                                  marks: Number(e.target.value),
                                  feedback: gradeInputs[sub.id]?.feedback ?? "Well structured.",
                                },
                              })
                            }
                          />
                          <Input
                            className="w-40 h-8 text-xs"
                            placeholder="Rubric feedback"
                            defaultValue={sub.feedback ?? "Good work"}
                            onChange={(e) =>
                              setGradeInputs({
                                ...gradeInputs,
                                [sub.id]: {
                                  marks: gradeInputs[sub.id]?.marks ?? sub.marksAwarded ?? 13,
                                  feedback: e.target.value,
                                },
                              })
                            }
                          />
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              gradeAssignmentSubmissionAction({
                                submissionId: sub.id,
                                marksAwarded: gradeInputs[sub.id]?.marks ?? 13,
                                feedback: gradeInputs[sub.id]?.feedback ?? "Good work",
                              }).then(() => toast.success("Graded & synced to Internal Marks!"))
                            }
                          >
                            Grade
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="materials" className="mt-4 grid gap-4 md:grid-cols-2">
          {data.materials.map((m) => (
            <Card key={m.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <Badge variant="info" className="font-mono">{m.courseCode}</Badge>
                  <Badge variant="secondary" className="text-[10px]">{m.materialType}</Badge>
                </div>
                <CardTitle className="text-base mt-2 flex items-center gap-2">
                  <BookMarked className="h-4 w-4 text-primary shrink-0" /> {m.title}
                </CardTitle>
                <CardDescription>{m.moduleName}</CardDescription>
              </CardHeader>
              <CardContent className="flex items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground truncate">{m.description || "Lecture resource"}</span>
                <Button asChild size="sm" variant="outline">
                  <a href={m.resourceUrl} target="_blank" rel="noreferrer">
                    Open <ExternalLink className="h-3 w-3 ml-1" />
                  </a>
                </Button>
              </CardContent>
            </Card>
          ))}
        </TabsContent>

        <TabsContent value="quizzes" className="mt-4 space-y-4">
          {data.quizzes.map((q) => {
            const isActive = activeQuizId === q.id;
            return (
              <Card key={q.id}>
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant="info" className="font-mono">{q.courseCode}</Badge>
                      <CardTitle className="text-base">{q.title}</CardTitle>
                    </div>
                    <div className="flex items-center gap-2 font-mono text-xs">
                      <Badge variant="secondary"><Clock className="h-3 w-3 mr-1" /> {q.durationMinutes} min • {q.totalMarks} pts</Badge>
                      {q.myScore !== null && (
                        <Badge variant="success"><CheckCircle2 className="h-3 w-3 mr-1" /> Score: {q.myScore}/{q.totalMarks}</Badge>
                      )}
                    </div>
                  </div>
                  {q.description && <CardDescription>{q.description}</CardDescription>}
                </CardHeader>
                <CardContent className="space-y-3">
                  {isStaff ? (
                    <p className="text-xs font-mono text-muted-foreground">
                      {q.questions.length} question(s) • {q.attemptCount} student attempt(s) recorded
                    </p>
                  ) : !isActive ? (
                    <Button
                      size="sm"
                      onClick={() => {
                        setActiveQuizId(q.id);
                        setSecondsLeft(q.durationMinutes * 60);
                        setQuizAnswers({});
                      }}
                    >
                      {q.myScore !== null ? "Retake Timed Quiz" : "Start Timed Quiz"}
                    </Button>
                  ) : (
                    <div className="space-y-4 rounded-xl border border-primary/30 bg-muted/20 p-4">
                      <div className="flex justify-between items-center text-xs font-mono">
                        <span className="font-semibold text-primary">QUIZ IN PROGRESS</span>
                        <Badge variant="warning">
                          Time Left: {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}
                        </Badge>
                      </div>
                      {q.questions.map((qn, idx) => (
                        <div key={qn.id} className="space-y-1.5 text-sm">
                          <p className="font-medium">{idx + 1}. {qn.questionText} <span className="text-xs font-mono text-muted-foreground">({qn.marks} pt)</span></p>
                          <div className="grid gap-1.5 sm:grid-cols-2">
                            {qn.options.map((opt, optIdx) => (
                              <label key={optIdx} className="flex items-center gap-2 rounded border border-border px-2.5 py-1.5 text-xs cursor-pointer hover:bg-accent">
                                <input
                                  type="radio"
                                  name={qn.id}
                                  checked={quizAnswers[qn.id] === optIdx}
                                  onChange={() => setQuizAnswers({ ...quizAnswers, [qn.id]: optIdx })}
                                />
                                <span>{opt}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      ))}
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={async () => {
                            const res = await submitQuizAttemptAction({ quizId: q.id, answers: quizAnswers });
                            toast.success(`Quiz evaluated! Score: ${res.score}/${res.totalMarks}`);
                            setActiveQuizId(null);
                          }}
                        >
                          Submit &amp; Auto-Evaluate
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setActiveQuizId(null)}>Cancel</Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </TabsContent>
      </Tabs>
    </div>
  );
}
