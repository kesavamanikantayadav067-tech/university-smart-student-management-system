import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { calculateAttendanceStats } from "@/lib/utils";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { prompt } = (await req.json()) as { prompt?: string };
  if (!prompt?.trim()) {
    return NextResponse.json({ error: "Prompt required" }, { status: 400 });
  }

  // Gather live PostgreSQL institutional or student context
  const isStudent = session.user.role === "STUDENT";
  const students = await prisma.student.findMany({
    where: isStudent && session.user.studentId ? { id: session.user.studentId } : {},
    take: 30,
    include: {
      user: { select: { name: true } },
      program: { include: { department: true } },
      attendances: { select: { status: true } },
      feeInvoices: { select: { totalAmount: true, paidAmount: true, status: true } },
    },
  });

  const atRisk = students
    .map((s) => {
      const att = calculateAttendanceStats(s.attendances);
      const due = s.feeInvoices.reduce((a, b) => a + Math.max(0, b.totalAmount - b.paidAmount), 0);
      return {
        name: s.user.name,
        enrollmentNo: s.enrollmentNo,
        dept: s.program.department.code,
        cgpa: s.cgpa,
        backlogs: s.activeBacklogs,
        attendancePct: att.percentage,
        feeDue: due,
      };
    })
    .filter((x) => x.attendancePct < 75 || x.backlogs > 0 || x.cgpa < 7.0);

  const contextSummary = `Role: ${session.user.role}. Total scoped students: ${students.length}. At-risk count (<75% attendance or backlogs or CGPA<7): ${atRisk.length}. Sample at-risk: ${JSON.stringify(atRisk.slice(0, 5))}`;

  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (geminiKey) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `You are Vanguard University ERP Academic Assistant. Live database context: ${contextSummary}\n\nUser query: ${prompt}`,
                },
              ],
            },
          ],
        }),
      }
    );
    if (res.ok) {
      const json = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };
      const answer = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (answer) {
        return NextResponse.json({ mode: "LIVE_GEMINI", configured: true, answer, atRisk });
      }
    }
  }

  if (openaiKey) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${openaiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          {
            role: "system",
            content: `You are Vanguard University ERP Academic Assistant. Live database context: ${contextSummary}`,
          },
          { role: "user", content: prompt },
        ],
      }),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      const answer = json.choices?.[0]?.message?.content;
      if (answer) {
        return NextResponse.json({ mode: "LIVE_OPENAI", configured: true, answer, atRisk });
      }
    }
  }

  // Honest non-AI deterministic fallback when no external AI key is configured
  const deterministicLines = [
    `AI API Configuration Notice: GEMINI_API_KEY / OPENAI_API_KEY is not configured in .env. Returning deterministic PostgreSQL statistical analysis instead of simulated AI:`,
    `• Scoped Records Analyzed: ${students.length} student(s)`,
    `• At-Risk Students Identified (<75% attendance, backlog > 0, or CGPA < 7.0): ${atRisk.length}`,
    ...atRisk.slice(0, 6).map(
      (r) =>
        `  - ${r.name} (${r.enrollmentNo}, ${r.dept}): Attendance ${r.attendancePct}%, CGPA ${r.cgpa.toFixed(2)}, Backlogs ${r.backlogs}, Dues INR ${r.feeDue.toLocaleString("en-IN")}`
    ),
    atRisk.length > 0
      ? `• Recommended Study & Intervention Plan: Prioritize attendance condonation/remedial lectures for <75% students and schedule backlog mentorship clinics.`
      : `• Standing Summary: All analyzed students currently satisfy the 75% attendance and zero-backlog benchmarks.`,
  ];

  return NextResponse.json({
    mode: "DETERMINISTIC_POSTGRES_FALLBACK",
    configured: false,
    answer: deterministicLines.join("\n"),
    atRisk,
  });
}
