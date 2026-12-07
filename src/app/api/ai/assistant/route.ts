import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { calculateAttendanceStats } from "@/lib/utils";
import { resolveAuthorizedTenant } from "@/lib/rbac";

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const tenant = await resolveAuthorizedTenant(session.user);
  if (!tenant) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { prompt } = (await req.json()) as { prompt?: string };
  if (!prompt?.trim()) {
    return NextResponse.json({ error: "Prompt required" }, { status: 400 });
  }

  const [university, students] = await Promise.all([
    prisma.university.findUnique({ where: { id: tenant.universityId }, select: { shortName: true } }),
    prisma.student.findMany({
      where: {
        universityId: tenant.universityId,
        ...(session.user.role === "STUDENT" && session.user.studentId ? { id: session.user.studentId } : {}),
      },
      take: 30,
      include: {
        user: { select: { name: true } },
        program: { include: { department: true } },
        attendances: { select: { status: true } },
        feeInvoices: { select: { totalAmount: true, paidAmount: true, status: true } },
      },
    }),
  ]);

  const uniLabel = university?.shortName || "University";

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

  const contextSummary = `University: ${uniLabel}. Role: ${session.user.role}. Total scoped students: ${students.length}. At-risk count (<75% attendance or backlogs or CGPA<7): ${atRisk.length}. Sample at-risk: ${JSON.stringify(atRisk.slice(0, 5))}`;

  const ollamaUrl = process.env.OLLAMA_BASE_URL;
  const ollamaModel = process.env.OLLAMA_MODEL || "llama3.2";
  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (ollamaUrl) {
    try {
      const res = await fetch(`${ollamaUrl.replace(/\/$/, "")}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: ollamaModel,
          prompt: `You are ${uniLabel} Academic ERP Assistant. Live database context: ${contextSummary}\n\nUser query: ${prompt}`,
          stream: false,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as { response?: string };
        if (json.response) {
          return NextResponse.json({ mode: `LOCAL_OLLAMA (${ollamaModel})`, configured: true, answer: json.response, atRisk });
        }
      }
    } catch {
      // Fallback cleanly to deterministic analytics if local Ollama is unreachable
    }
  }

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
                  text: `You are ${uniLabel} Academic ERP Assistant. Live database context: ${contextSummary}\n\nUser query: ${prompt}`,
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
            content: `You are ${uniLabel} Academic ERP Assistant. Live database context: ${contextSummary}`,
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

  const deterministicLines = [
    `${uniLabel} Deterministic PostgreSQL Analysis (No external AI API key configured):`,
    `• Scoped Records Analyzed: ${students.length} student(s)`,
    `• At-Risk Students Identified (<75% attendance, backlog > 0, or CGPA < 7.0): ${atRisk.length}`,
    ...atRisk.slice(0, 6).map(
      (r) =>
        `  - ${r.name} (${r.enrollmentNo}, ${r.dept}): Attendance ${r.attendancePct}%, CGPA ${r.cgpa.toFixed(2)}, Backlogs ${r.backlogs}, Dues INR ${r.feeDue.toLocaleString("en-IN")}`
    ),
    atRisk.length > 0
      ? `• Recommended Intervention: Prioritize attendance condonation/remedial classes for <75% students.`
      : `• Institutional Academic Health is steady across all evaluated records.`,
  ];

  return NextResponse.json({
    mode: "DETERMINISTIC_POSTGRES",
    configured: false,
    answer: deterministicLines.join("\n"),
    atRisk,
  });
}
