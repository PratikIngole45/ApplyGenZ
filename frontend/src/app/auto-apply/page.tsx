"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, FileText, ShieldCheck, Zap } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { JobFeedItem } from "@/components/job-card";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api";

interface MappedField {
  key: string;
  label: string;
  value: unknown;
  source: string;
  confidence: number;
  needs_review: boolean;
}

export default function AutoApplyPage() {
  const qc = useQueryClient();
  const [key, setKey] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [selectedJobId, setSelectedJobId] = useState("");
  const [msg, setMsg] = useState("");
  const [prepared, setPrepared] = useState<{
    job_id: string;
    application_mode: string;
    resume_version_id?: string | null;
    mapped_fields: MappedField[];
    custom_questions: { question_text: string; draft_answer: string; confidence: number }[];
  } | null>(null);

  const { data: feed } = useQuery({
    queryKey: ["jobs-feed-auto"],
    queryFn: () => apiFetch<{ items: JobFeedItem[] }>("/jobs/feed?page_size=20"),
  });

  const { data: resumes } = useQuery({
    queryKey: ["resumes"],
    queryFn: () => apiFetch<{ id: string; title: string; is_primary: boolean }[]>("/resumes"),
  });

  const { data: answers } = useQuery({
    queryKey: ["reusable-answers"],
    queryFn: () => apiFetch<{ id: string; question_key: string; question_text: string; answer_text: string }[]>("/applications/answers/reusable"),
  });

  const primaryResume = resumes?.find((r) => r.is_primary) || resumes?.[0];

  const prepareMut = useMutation({
    mutationFn: (jobId: string) =>
      apiFetch<NonNullable<typeof prepared>>("/applications/prepare", {
        method: "POST",
        body: JSON.stringify({ job_id: jobId }),
      }),
    onSuccess: (res) => {
      setPrepared(res);
      setMsg("");
    },
    onError: (err: Error) => setMsg(err.message),
  });

  const submitMut = useMutation({
    mutationFn: () =>
      apiFetch<{ status: string; application_mode: string }>("/applications", {
        method: "POST",
        body: JSON.stringify({
          job_id: prepared?.job_id,
          resume_version_id: prepared?.resume_version_id,
          idempotency_key: `auto-${prepared?.job_id}-${Date.now()}`,
          confirm_submission: true,
        }),
      }),
    onSuccess: (res) => {
      setMsg(`Confirmed: ${res.application_mode.toUpperCase()} Apply → ${res.status.replace(/_/g, " ").toUpperCase()}`);
      qc.invalidateQueries({ queryKey: ["applications"] });
    },
    onError: (err: Error) => setMsg(err.message),
  });

  const saveMut = useMutation({
    mutationFn: () => {
      if (!key.trim() || !question.trim() || !answer.trim()) {
        throw new Error("Please fill in Key, Question text, and Approved answer.");
      }
      return apiFetch("/applications/answers/reusable", {
        method: "PUT",
        body: JSON.stringify({ question_key: key.trim(), question_text: question.trim(), answer_text: answer.trim(), is_approved: true }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["reusable-answers"] });
      setKey("");
      setQuestion("");
      setAnswer("");
      setMsg("Reusable answer saved and approved.");
    },
    onError: (err: Error) => setMsg(err.message),
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)]">Auto Apply & Form Mapping</h1>
            <p className="mt-1 text-xs text-[var(--muted-fg)]">
              Review mapped profile data, verify application mode (Direct vs Assisted vs External), and confirm submission
            </p>
          </div>
          {primaryResume && (
            <Badge tone="purple">
              <FileText className="h-3.5 w-3.5" /> Active Resume: {primaryResume.title}
            </Badge>
          )}
        </div>

        {msg && (
          <div className="rounded-lg border border-purple-200 bg-[var(--primary-soft)] px-4 py-2.5 text-xs font-medium text-[var(--primary)]">
            {msg}
          </div>
        )}

        <Card className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[var(--fg)]">1. Select Eligible Opportunity & Review Mapping</h2>
            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--muted-fg)]">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Never fabricates unverified data
            </span>
          </div>

          <div className="flex flex-wrap gap-3">
            <select
              value={selectedJobId}
              onChange={(e) => setSelectedJobId(e.target.value)}
              className="h-9 flex-1 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm"
            >
              <option value="">Select an eligible job...</option>
              {feed?.items?.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} — {j.company} ({j.application_method.toUpperCase()})
                </option>
              ))}
            </select>
            <Button disabled={!selectedJobId || prepareMut.isPending} onClick={() => prepareMut.mutate(selectedJobId)} size="md">
              <Zap className="h-4 w-4" /> {prepareMut.isPending ? "Mapping..." : "Prepare Application"}
            </Button>
          </div>

          {prepared && (
            <div className="mt-4 space-y-4 border-t border-[var(--border)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-medium text-[var(--muted-fg)]">Authorized Mode:</span>
                  <Badge tone={prepared.application_mode === "direct" ? "success" : prepared.application_mode === "assisted" ? "purple" : "warning"}>
                    {prepared.application_mode.toUpperCase()} APPLY
                  </Badge>
                </div>
                <Button onClick={() => submitMut.mutate()} disabled={submitMut.isPending} size="sm">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {prepared.application_mode === "direct" ? "Confirm & Submit Direct Apply" : "Prepare & Track Handoff"}
                </Button>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2">
                {prepared.mapped_fields.map((f) => (
                  <div key={f.key} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--fg)]">{f.label}</span>
                      <Badge tone={f.needs_review ? "warning" : "success"}>
                        {f.needs_review ? "Needs Review" : `${Math.round(f.confidence * 100)}%`}
                      </Badge>
                    </div>
                    <p className="mt-1 truncate text-[var(--muted-fg)]">
                      {Array.isArray(f.value) ? f.value.join(", ") || "—" : String(f.value ?? "—")}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="space-y-3 p-5">
          <h2 className="text-sm font-semibold text-[var(--fg)]">2. Reusable Approved Answers</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              placeholder="Key (e.g. notice_period)"
              value={key}
              onChange={(e) => setKey(e.target.value)}
              className="h-9 rounded-lg border border-[var(--border)] bg-transparent px-3 text-sm"
            />
            <input
              placeholder="Question text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="h-9 rounded-lg border border-[var(--border)] bg-transparent px-3 text-sm"
            />
          </div>
          <textarea
            placeholder="Approved answer based on your verified experience..."
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            className="w-full rounded-lg border border-[var(--border)] bg-transparent p-3 text-sm"
            rows={2}
          />
          <Button onClick={() => saveMut.mutate()} size="sm">
            Save Reusable Answer
          </Button>
        </Card>

        {answers && answers.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {answers.map((a) => (
              <Card key={a.id} className="p-4">
                <Badge tone="purple">{a.question_key}</Badge>
                <p className="mt-2 text-xs font-semibold text-[var(--fg)]">{a.question_text}</p>
                <p className="mt-1 text-xs text-[var(--muted-fg)]">{a.answer_text}</p>
              </Card>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
