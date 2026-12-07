import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildTranscriptPdf } from "@/lib/pdf";
import { assertTenantOwnership, resolveAuthorizedTenant } from "@/lib/rbac";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ transcriptId: string }> }
) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const tenant = await resolveAuthorizedTenant(session.user);
  if (!tenant) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { transcriptId } = await params;
  const transcript = await prisma.transcript.findFirst({
    where: {
      OR: [{ id: transcriptId }, { transcriptCode: transcriptId }],
    },
    include: {
      university: { select: { name: true, logoUrl: true } },
      semester: true,
      student: {
        include: {
          user: { select: { name: true } },
          program: { select: { name: true } },
          examMarks: {
            include: {
              courseOffering: {
                include: { course: true },
              },
            },
          },
        },
      },
    },
  });

  if (!transcript) {
    return NextResponse.json({ error: "Transcript not found" }, { status: 404 });
  }
  await assertTenantOwnership(transcript.universityId, tenant.universityId, session.user, "Transcript.PDF");

  if (session.user.role === "STUDENT" && session.user.studentId !== transcript.studentId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const origin = req.nextUrl.origin;
  const verifyUrl = `${origin}/verify/transcript/${transcript.transcriptCode}?sig=${transcript.verificationHash}`;

  const courses = transcript.student.examMarks
    .filter((m) => m.courseOffering.semesterId === transcript.semesterId)
    .map((m) => ({
      code: m.courseOffering.course.code,
      title: m.courseOffering.course.title,
      credits: m.courseOffering.course.credits,
      total: m.totalMarks,
      grade: m.letterGrade,
      gp: m.gradePoint,
    }));

  const pdfBytes = await buildTranscriptPdf({
    universityName: transcript.university.name,
    universityLogoUrl: transcript.university.logoUrl,
    transcriptCode: transcript.transcriptCode,
    studentName: transcript.student.user.name,
    enrollmentNo: transcript.student.enrollmentNo,
    apaarAbcId: transcript.student.apaarAbcId,
    programName: transcript.student.program.name,
    semesterLabel: transcript.semester.label,
    sgpa: transcript.sgpa,
    cgpa: transcript.cgpa,
    totalCredits: transcript.totalCredits,
    earnedCredits: transcript.earnedCredits,
    verifyUrl,
    courses,
  });

  return new NextResponse(Buffer.from(pdfBytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${transcript.transcriptCode}.pdf"`,
    },
  });
}
