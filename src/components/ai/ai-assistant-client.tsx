"use client";

import * as React from "react";
import { toast } from "sonner";
import { AlertTriangle, Bot, Send, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

export function AiAssistantClient({
  aiConfigured,
  atRiskList,
}: {
  aiConfigured: boolean;
  atRiskList: { name: string; enrollmentNo: string; attendancePct: number; cgpa: number; backlogs: number }[];
}) {
  const [prompt, setPrompt] = React.useState("Identify at-risk students and recommend an intervention study plan.");
  const [loading, setLoading] = React.useState(false);
  const [response, setResponse] = React.useState<{ mode: string; configured: boolean; answer: string } | null>(null);

  const runAnalysis = async (customPrompt?: string) => {
    setLoading(true);
    try {
      const res = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: customPrompt ?? prompt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Analysis failed");
      setResponse(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Sparkles className="h-6 w-6 text-primary" /> Academic Insights &amp; AI Assistant
        </h1>
        <p className="text-sm text-muted-foreground">
          Live PostgreSQL performance insights, at-risk detection &amp; configurable Gemini / OpenAI assistant
        </p>
      </div>

      {!aiConfigured && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs flex items-start gap-2.5">
          <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>External LLM Key Not Configured:</strong> Set <span className="font-mono">GEMINI_API_KEY</span> or{" "}
            <span className="font-mono">OPENAI_API_KEY</span> in <span className="font-mono">.env</span> for generative AI chat. Until then, queries run through our real PostgreSQL deterministic statistical &amp; study-planner engine (zero fake AI output).
          </div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2"><Bot className="h-4 w-4 text-primary" /> Query Assistant</CardTitle>
            <CardDescription>Ask about at-risk students, attendance trends, or study plans</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {[
                "Identify at-risk students and recommend an intervention study plan.",
                "Summarize attendance eligibility risks below 75%.",
                "Generate weekly study planner for backlog clearance.",
              ].map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => {
                    setPrompt(q);
                    runAnalysis(q);
                  }}
                  className="text-[11px] rounded-full border border-border px-2.5 py-1 hover:bg-muted cursor-pointer"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runAnalysis();
              }}
              className="flex gap-2"
            >
              <Input value={prompt} onChange={(e) => setPrompt(e.target.value)} />
              <Button type="submit" disabled={loading}>
                <Send className="h-4 w-4 mr-1.5" /> {loading ? "Running..." : "Analyze"}
              </Button>
            </form>

            {response && (
              <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-2">
                <Badge variant={response.configured ? "success" : "warning"} className="font-mono text-[10px]">
                  {response.mode}
                </Badge>
                <pre className="whitespace-pre-wrap text-xs font-sans leading-relaxed">{response.answer}</pre>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="text-base">Deterministic At-Risk Detector</CardTitle>
            <CardDescription>Real-time PostgreSQL rule engine (&lt;75% attendance / backlogs / CGPA &lt;7.0)</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {atRiskList.length === 0 ? (
              <p className="text-sm text-muted-foreground">No at-risk students detected in your scope.</p>
            ) : (
              atRiskList.map((s) => (
                <div key={s.enrollmentNo} className="rounded-lg border border-border p-3 text-xs flex justify-between items-center">
                  <div>
                    <p className="font-semibold">{s.name}</p>
                    <p className="font-mono text-muted-foreground">{s.enrollmentNo} • CGPA {s.cgpa.toFixed(2)} • BL {s.backlogs}</p>
                  </div>
                  <Badge variant={s.attendancePct < 75 ? "destructive" : "warning"} className="font-mono">
                    {s.attendancePct}% Att
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
