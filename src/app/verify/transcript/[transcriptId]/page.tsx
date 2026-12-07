import Link from "next/link";
import { Award, CheckCircle2, ShieldAlert, ShieldCheck, ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { verifyTranscriptHash } from "@/lib/crypto";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function VerifyTranscriptPage({
  params,
  searchParams,
}: {
  params: Promise<{ transcriptId: string }>;
  searchParams: Promise<{ sig?: string }>;
}) {
  const { transcriptId } = await params;
  const { sig } = await searchParams;
  const codeOrId = decodeURIComponent(transcriptId);

  const transcript = await prisma.transcript.findFirst({
    where: { OR: [{ id: codeOrId }, { transcriptCode: codeOrId }] },
    include: {
      semester: true,
      university: { select: { name: true, code: true, logoUrl: true } },
      student: {
        include: {
          user: { select: { name: true } },
          program: true,
          examMarks: {
            include: { courseOffering: { include: { course: true } } },
          },
        },
      },
    },
  });

  if (!transcript) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <Card className="max-w-md w-full border-destructive/40">
          <CardHeader>
            <div className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="h-6 w-6" />
              <CardTitle>Transcript Not Found</CardTitle>
            </div>
            <CardDescription>
              No official transcript matches <span className="font-mono">{codeOrId}</span>.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const providedHash = sig || transcript.verificationHash;
  const isValid = verifyTranscriptHash(
    transcript.transcriptCode,
    transcript.student.enrollmentNo,
    transcript.sgpa,
    transcript.cgpa,
    providedHash
  );

  const courses = transcript.student.examMarks.filter(
    (m) => m.courseOffering.semesterId === transcript.semesterId
  );

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-blue-50/30 dark:from-[#070a11] dark:to-[#0d1424] p-4 sm:p-8">
      <Card className="max-w-2xl w-full shadow-xl">
        <CardHeader className="border-b border-border">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {transcript.university.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={transcript.university.logoUrl}
                  alt={transcript.university.name}
                  className="h-11 w-11 rounded-xl object-contain border border-border bg-white p-1"
                />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                  <Award className="h-6 w-6" />
                </div>
              )}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                  {transcript.university.name} ({transcript.university.code})
                </p>
                <CardTitle className="text-lg">Official Transcript Verification</CardTitle>
                <CardDescription className="font-mono">{transcript.transcriptCode}</CardDescription>
              </div>
            </div>
            {isValid ? (
              <Badge variant="success" className="gap-1.5 py-1 px-2.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                AUTHENTIC
              </Badge>
            ) : (
              <Badge variant="destructive" className="gap-1.5 py-1 px-2.5">
                <ShieldAlert className="h-3.5 w-3.5" />
                SIGNATURE INVALID
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="pt-6 space-y-5">
          <div className="grid gap-3 sm:grid-cols-3 text-sm">
            <div className="rounded-lg border border-border p-3 bg-muted/30">
              <p className="text-xs text-muted-foreground">Student</p>
              <p className="font-semibold">{transcript.student.user.name}</p>
              <p className="text-xs font-mono text-muted-foreground">{transcript.student.enrollmentNo}</p>
            </div>
            <div className="rounded-lg border border-border p-3 bg-muted/30">
              <p className="text-xs text-muted-foreground">SGPA / CGPA</p>
              <p className="font-mono text-lg font-bold text-primary">
                {transcript.sgpa.toFixed(2)} / {transcript.cgpa.toFixed(2)}
              </p>
            </div>
            <div className="rounded-lg border border-border p-3 bg-muted/30">
              <p className="text-xs text-muted-foreground">Credits Earned</p>
              <p className="font-mono text-lg font-bold">
                {transcript.earnedCredits} / {transcript.totalCredits}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-border overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left">Course</th>
                  <th className="px-3 py-2 text-right">Credits</th>
                  <th className="px-3 py-2 text-right">Marks</th>
                  <th className="px-3 py-2 text-right">Grade</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {courses.map((m) => (
                  <tr key={m.id}>
                    <td className="px-3 py-2">
                      <span className="font-mono font-semibold mr-2">{m.courseOffering.course.code}</span>
                      <span>{m.courseOffering.course.title}</span>
                    </td>
                    <td className="px-3 py-2 text-right font-mono">{m.courseOffering.course.credits}</td>
                    <td className="px-3 py-2 text-right font-mono">{m.totalMarks}/100</td>
                    <td className="px-3 py-2 text-right font-mono font-bold">{m.letterGrade}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 flex items-start gap-2.5 text-xs">
            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                Cryptographic Transcript Seal
              </p>
              <p className="font-mono text-muted-foreground break-all">{providedHash}</p>
              <p className="text-muted-foreground mt-0.5">
                Issued on {formatDate(transcript.issuedAt)} • {transcript.semester.label}
              </p>
            </div>
          </div>

          <div className="flex justify-between items-center">
            <Link href="/login" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
              <ArrowLeft className="h-3.5 w-3.5" /> Return to ERP Portal
            </Link>
            <span className="text-[11px] font-mono text-muted-foreground">
              {transcript.student.program.name}
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
