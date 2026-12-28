"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/app-shell";
import { JobCard, JobFeedItem } from "@/components/job-card";
import { useToast } from "@/components/providers";
import { apiFetch } from "@/lib/api";

export default function RecommendedJobsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [msg, setMsg] = useState("");
  const [page, setPage] = useState(1);
  const { data } = useQuery({
    queryKey: ["recommended-jobs", page],
    queryFn: () => apiFetch<{ items: JobFeedItem[]; total: number; page: number; total_pages: number }>(`/jobs/feed?tab=recommended&min_score=35&page=${page}&page_size=50`),
  });

  const saveMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/jobs/${id}/save`, { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["recommended-jobs"] });
      toast({ title: "Saved status updated", tone: "success" });
    },
    onError: (err: Error) => toast({ title: "Could not save job", description: err.message, tone: "error" }),
  });

  const applyMut = useMutation({
    mutationFn: (job: JobFeedItem) =>
      apiFetch("/applications", {
        method: "POST",
        body: JSON.stringify({
          job_id: job.id,
          idempotency_key: `rec-${job.id}-${Date.now()}`,
          confirm_submission: true,
        }),
      }),
    onSuccess: () => {
      setMsg("Application recorded! View status in My Applications.");
      toast({ title: "Application recorded", description: "View status in My Applications.", tone: "success" });
    },
    onError: (err: Error) => {
      setMsg(err.message);
      toast({ title: "Application error", description: err.message, tone: "error" });
    },
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Recommended for You</h1>
          <p className="text-sm text-[var(--muted-fg)]">Top resume-matched roles & internships (Stage-1 filtered)</p>
        </div>
        {msg && <div className="rounded-lg bg-indigo-500/10 p-3 text-sm text-indigo-600">{msg}</div>}
        {data?.items?.length ? (
          <>
            <div className="grid gap-4">
              {data.items.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  onSave={(id) => saveMut.mutate(id)}
                  onApply={(j) => applyMut.mutate(j)}
                />
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-[var(--border)] pt-4 text-xs text-[var(--muted-fg)]">
              <span>Page {data.page} of {data.total_pages} ({data.total} total recommended jobs)</span>
              <div className="flex gap-2">
                <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-lg border border-[var(--border)] px-3 py-1.5 disabled:opacity-40">Prev</button>
                <button disabled={page >= data.total_pages} onClick={() => setPage(page + 1)} className="rounded-lg border border-[var(--border)] px-3 py-1.5 disabled:opacity-40">Next</button>
              </div>
            </div>
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-[var(--border)] p-8 text-center text-sm text-[var(--muted-fg)]">
            No recommended jobs yet. Upload your resume and sync sources in Discover Jobs.
          </div>
        )}
      </div>
    </AppShell>
  );
}
