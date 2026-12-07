import Link from "next/link";
import { CheckCircle2, ShieldAlert, ShieldCheck, GraduationCap, ArrowLeft } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { verifyStudentQr } from "@/lib/crypto";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function VerifyStudentPage({
  params,
  searchParams,
}: {
  params: Promise<{ enrollmentNo: string }>;
  searchParams: Promise<{ sig?: string }>;
}) {
  const { enrollmentNo } = await params;
  const { sig } = await searchParams;

  const student = await prisma.student.findUnique({
    where: { enrollmentNo: decodeURIComponent(enrollmentNo) },
    include: {
      university: { select: { name: true, shortName: true, code: true, logoUrl: true } },
      user: { select: { name: true, email: true } },
      program: { include: { department: true } },
      batch: true,
      section: true,
    },
  });

  if (!student) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <Card className="max-w-md w-full border-destructive/40">
          <CardHeader>
            <div className="flex items-center gap-2 text-destructive">
              <ShieldAlert className="h-6 w-6" />
              <CardTitle>Verification Record Not Found</CardTitle>
            </div>
            <CardDescription>
              No student record matches enrollment ID <span className="font-mono">{enrollmentNo}</span>.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    );
  }

  const providedSig = sig || student.qrSignature;
  const isCryptographicallyValid = verifyStudentQr(
    student.enrollmentNo,
    student.apaarAbcId,
    providedSig
  );

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-blue-50/30 dark:from-[#070a11] dark:to-[#0d1424] p-4 sm:p-8">
      <Card className="max-w-xl w-full shadow-xl">
        <CardHeader className="border-b border-border">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              {student.university.logoUrl ? (
                <img
                  src={student.university.logoUrl}
                  alt={student.university.name}
                  className="h-11 w-11 rounded-xl border object-cover bg-white p-0.5"
                />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                  <GraduationCap className="h-6 w-6" />
                </div>
              )}
              <div>
                <CardTitle className="text-lg">{student.university.name}</CardTitle>
                <CardDescription>Tamper-Evident HMAC-SHA256 Digital ID Check ({student.university.code})</CardDescription>
              </div>
            </div>
            {isCryptographicallyValid ? (
              <Badge variant="success" className="gap-1.5 py-1 px-2.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                VERIFIED
              </Badge>
            ) : (
              <Badge variant="destructive" className="gap-1.5 py-1 px-2.5">
                <ShieldAlert className="h-3.5 w-3.5" />
                TAMPERED SIG
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="pt-6 space-y-5">
          <div className="flex items-center gap-4">
            {student.photoUrl && (
              <img
                src={student.photoUrl}
                alt={student.user.name}
                className="h-20 w-20 rounded-xl border border-border object-cover shrink-0"
              />
            )}
            <div className="grid gap-3 sm:grid-cols-2 text-sm flex-1">
              <div className="rounded-lg border border-border p-3 bg-muted/30">
                <p className="text-xs text-muted-foreground">Student Name</p>
                <p className="font-semibold mt-0.5">{student.user.name}</p>
              </div>
              <div className="rounded-lg border border-border p-3 bg-muted/30">
                <p className="text-xs text-muted-foreground">Enrollment Number</p>
                <p className="font-mono font-semibold mt-0.5">{student.enrollmentNo}</p>
              </div>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 text-sm">
            <div className="rounded-lg border border-border p-3 bg-muted/30">
              <p className="text-xs text-muted-foreground">APAAR / ABC ID</p>
              <p className="font-mono font-semibold mt-0.5">{student.apaarAbcId}</p>
            </div>
            <div className="rounded-lg border border-border p-3 bg-muted/30">
              <p className="text-xs text-muted-foreground">Institutional Status</p>
              <p className="font-semibold mt-0.5">{student.status}</p>
            </div>
            <div className="rounded-lg border border-border p-3 bg-muted/30 sm:col-span-2">
              <p className="text-xs text-muted-foreground">Academic Program &amp; Batch</p>
              <p className="font-semibold mt-0.5">
                {student.program.name} ({student.program.department.code}) • Batch {student.batch.name} • Sem{" "}
                {student.currentSemester} Sec {student.section.name}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3.5 flex items-start gap-2.5 text-xs">
            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                Cryptographic Signature Digest
              </p>
              <p className="font-mono text-muted-foreground break-all mt-0.5">
                HMAC-SHA256: {providedSig}
              </p>
              <p className="text-muted-foreground mt-1">
                Admission Date: {formatDate(student.admissionDate)} • Verified against {student.university.shortName} Registrar DB.
              </p>
            </div>
          </div>

          <div className="text-center">
            <Link href="/login" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
              <ArrowLeft className="h-3.5 w-3.5" /> Portal Sign In
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
