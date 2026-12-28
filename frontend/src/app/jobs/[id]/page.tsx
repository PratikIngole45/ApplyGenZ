"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Building2, ExternalLink, MapPin, Sparkles, Zap } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api";

export default function JobDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const [msg, setMsg] = useState("");
  const { data: job } = useQuery({
    queryKey: ["job-detail", id],
    queryFn: () =>
      apiFetch<{
        id: string;
        title: string;
        company: string;
        description: string;
        location: string;
        work_mode: string;
        employment_type: string;
        application_method: string;
        original_url: string;
        match_score?: number;
        matching_skills: string[];
        missing_skills: string[];
        explanation?: string;
      }>(`/jobs/${id}`),
  });

  const applyMut = useMutation({
    mutationFn: () =>
      apiFetch<{ status: string; application_mode: string }>("/applications", {
        method: "POST",
        body: JSON.stringify({
          job_id: id,
          idempotency_key: `detail-${id}-${Date.now()}`,
          confirm_submission: true,
        }),
      }),
    onSuccess: (res) => setMsg(`Application recorded (${res.application_mode.toUpperCase()} — ${res.status.replace(/_/g, " ")}).`),
    onError: (err: Error) => setMsg(err.message),
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-5">
        <Link href="/jobs" className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted-fg)] hover:text-[var(--fg)]">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Discover Jobs
        </Link>

        {job ? (
          <Card className="p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold text-[var(--fg)]">{job.title}</h1>
                  <Badge tone="purple">{job.application_method.toUpperCase()} APPLY</Badge>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[var(--muted-fg)]">
                  <span className="inline-flex items-center gap-1 font-medium text-[var(--fg-secondary)]">
                    <Building2 className="h-3.5 w-3.5" /> {job.company}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {job.location} ({job.work_mode})
                  </span>
                  <span className="capitalize">{job.employment_type.replace("_", " ")}</span>
                </div>
              </div>
              {job.match_score !== undefined && (
                <div className="flex items-center gap-1.5 rounded-lg bg-[var(--primary-soft)] px-3 py-1.5 text-sm font-semibold text-[var(--primary)]">
                  <Sparkles className="h-4 w-4" /> {Math.round(job.match_score)}% Match
                </div>
              )}
            </div>

            {msg && (
              <div className="rounded-lg bg-[var(--primary-soft)] px-4 py-2.5 text-xs font-medium text-[var(--primary)]">{msg}</div>
            )}

            {job.explanation && (
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 text-xs text-[var(--fg-secondary)]">
                <span className="font-semibold text-[var(--fg)]">Match Explanation: </span>
                {job.explanation}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {job.matching_skills.map((s) => (
                <Badge key={s} tone="success">✓ {s}</Badge>
              ))}
              {job.missing_skills.map((s) => (
                <Badge key={s} tone="neutral">+ {s}</Badge>
              ))}
            </div>

            <div className="border-t border-[var(--border)] pt-4 text-sm leading-relaxed text-[var(--fg-secondary)] whitespace-pre-wrap">
              {job.description}
            </div>

            <div className="flex flex-wrap gap-3 border-t border-[var(--border)] pt-4">
              <Button onClick={() => applyMut.mutate()} disabled={applyMut.isPending}>
                <Zap className="h-4 w-4" /> Apply ({job.application_method.toUpperCase()})
              </Button>
              <a href={job.original_url} target="_blank" rel="noreferrer">
                <Button variant="outline">
                  Open Original Listing <ExternalLink className="h-4 w-4" />
                </Button>
              </a>
            </div>
          </Card>
        ) : (
          <div className="h-64 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--muted)]" />
        )}
      </div>
    </AppShell>
  );
}
