"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Briefcase, Layers, RefreshCw, Search } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { JobCard, JobFeedItem } from "@/components/job-card";
import { useToast } from "@/components/providers";
import { Badge, Button, Card, EmptyState } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api";

export default function DiscoverJobsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const initialQ = sp.get("q");
    if (initialQ) {
      setQ(initialQ);
      setDebouncedQ(initialQ);
    }
  }, []);
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQ(q);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [q]);
  const [workMode, setWorkMode] = useState("");
  const [empType, setEmpType] = useState("");
  const [tab, setTab] = useState<"recommended" | "latest">("recommended");
  const [minScore, setMinScore] = useState(0);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string[]>([]);
  const [statusMsg, setStatusMsg] = useState("");

  const params = new URLSearchParams();
  params.set("tab", tab);
  params.set("page", String(page));
  params.set("page_size", "50");
  if (debouncedQ) params.set("q", debouncedQ);
  if (workMode) params.set("work_mode", workMode);
  if (empType) params.set("employment_type", empType);
  if (minScore > 0) params.set("min_score", String(minScore));

  const { data, isLoading } = useQuery({
    queryKey: ["jobs-feed", tab, page, debouncedQ, workMode, empType, minScore],
    queryFn: ({ signal }) =>
      apiFetch<{ items: JobFeedItem[]; total: number; page: number; total_pages: number }>(
        `/jobs/feed?${params.toString()}`,
        { signal }
      ),
  });

  const syncMut = useMutation({
    mutationFn: () => apiFetch<{ inserted: number }>("/jobs/sync", { method: "POST" }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["jobs-feed"] });
      const message = `Synced live job sources (${res.inserted} new real opportunities added).`;
      setStatusMsg(message);
      toast({ title: "Sources synced", description: message, tone: "success" });
    },
    onError: (err: Error) => {
      setStatusMsg(err.message);
      toast({ title: "Sync failed", description: err.message, tone: "error" });
    },
  });

  const saveMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/jobs/${id}/save`, { method: "POST" }),
    onMutate: async (id: string) => {
      const key = ["jobs-feed", tab, page, debouncedQ, workMode, empType, minScore];
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<{ items: JobFeedItem[]; total: number; page: number; total_pages: number }>(key);
      if (prev) {
        qc.setQueryData(key, {
          ...prev,
          items: prev.items.map((j) => (j.id === id ? { ...j, is_saved: !j.is_saved } : j)),
        });
      }
      return { prev, key };
    },
    onSuccess: () => {
      toast({ title: "Saved status updated", tone: "success" });
    },
    onError: (err: Error, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(ctx.key, ctx.prev);
      toast({ title: "Could not update saved job", description: err.message, tone: "error" });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["jobs-feed"] }),
  });

  const applyMut = useMutation({
    mutationFn: (job: JobFeedItem) =>
      apiFetch("/applications", {
        method: "POST",
        body: JSON.stringify({
          job_id: job.id,
          idempotency_key: `ui-${job.id}-${Date.now()}`,
          confirm_submission: true,
        }),
      }),
    onSuccess: () => {
      setStatusMsg("Application processed! Check My Applications for status.");
      toast({ title: "Application processed", description: "Check My Applications for status.", tone: "success" });
    },
    onError: (err: Error) => {
      setStatusMsg(err.message);
      toast({ title: "Application error", description: err.message, tone: "error" });
    },
  });

  const bulkMut = useMutation({
    mutationFn: () =>
      apiFetch("/batches", {
        method: "POST",
        body: JSON.stringify({ job_ids: selected, authorized: true }),
      }),
    onSuccess: () => {
      setSelected([]);
      setStatusMsg("Bulk Apply batch launched! View live progress in Bulk Apply.");
      toast({ title: "Bulk Apply launched", description: "View live progress in Bulk Apply.", tone: "success" });
    },
    onError: (err: Error) => toast({ title: "Bulk Apply failed", description: err.message, tone: "error" }),
  });

  const toggleSelect = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 30 ? [...prev, id] : prev));
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-[var(--fg)]">Discover jobs</h1>
              <Badge tone="purple">Stage-1 Filtered</Badge>
            </div>
            <p className="mt-1 text-xs tabular-nums text-[var(--muted-fg)]">
              Showing only opportunities aligned with your verified resume, domain, and preferences ({data?.total ?? 0} jobs)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {selected.length > 0 && (
              <Button onClick={() => bulkMut.mutate()} size="sm">
                <Layers className="h-3.5 w-3.5" /> Bulk Apply ({selected.length}/30)
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => syncMut.mutate()} disabled={syncMut.isPending}>
              <RefreshCw className={`h-3.5 w-3.5 ${syncMut.isPending ? "animate-spin" : ""}`} /> Sync Sources
            </Button>
          </div>
        </div>

        {statusMsg && (
          <div className="rounded-lg border border-purple-200 bg-[var(--primary-soft)] px-4 py-2.5 text-xs font-medium text-[var(--primary)] dark:border-purple-800/50">
            {statusMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 text-xs text-[var(--muted-fg)]">
          <span>
            <strong className="text-[var(--fg)]">How jobs are retrieved:</strong> Live feeds from{" "}
            <strong className="text-[var(--fg)]">Remotive, Remote OK, Himalayas, Arbeitnow &amp; Greenhouse</strong> sync when you click{" "}
            <strong>Sync Sources</strong> and are filtered by your primary resume.
          </span>
          <a href="/settings" className="font-medium text-[var(--primary)] hover:underline">
            View all 81 sources &amp; connection guide →
          </a>
        </div>

        <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--muted-fg)]" />
            <input
              placeholder="Search title, company, or skill..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="h-9 w-full rounded-lg border border-[var(--border)] bg-transparent pl-9 pr-3 text-sm focus:border-[var(--primary)] focus:outline-none"
            />
          </div>
          <select
            value={workMode}
            onChange={(e) => setWorkMode(e.target.value)}
            className="h-9 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm"
          >
            <option value="">All Work Modes</option>
            <option value="remote">Remote</option>
            <option value="hybrid">Hybrid</option>
            <option value="onsite">Onsite</option>
          </select>
          <select
            value={empType}
            onChange={(e) => setEmpType(e.target.value)}
            className="h-9 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm"
          >
            <option value="">All Types</option>
            <option value="internship">Internship</option>
            <option value="full_time">Full Time</option>
          </select>
          <div className="flex gap-2">
            <select
              value={tab}
              onChange={(e) => setTab(e.target.value as "recommended" | "latest")}
              className="h-9 flex-1 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm"
            >
              <option value="recommended">Best Match</option>
              <option value="latest">Newest</option>
            </select>
            <input
              type="number"
              min={0}
              max={100}
              placeholder="Min %"
              value={minScore || ""}
              onChange={(e) => setMinScore(Number(e.target.value) || 0)}
              className="h-9 w-20 rounded-lg border border-[var(--border)] bg-transparent px-2.5 text-sm"
            />
          </div>
        </Card>

        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-36 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--muted)]" />
            ))}
          </div>
        ) : data?.items?.length ? (
          <>
            <div className="grid gap-4">
              {data.items.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  selected={selected.includes(job.id)}
                  onToggleSelect={toggleSelect}
                  onSave={(id) => saveMut.mutate(id)}
                  onApply={(j) => applyMut.mutate(j)}
                />
              ))}
            </div>
            <div className="flex items-center justify-between border-t border-[var(--border)] pt-4 text-xs text-[var(--muted-fg)]">
              <span>
                Page {data.page} of {data.total_pages} ({data.total} total relevant jobs)
              </span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  Prev
                </Button>
                <Button variant="outline" size="sm" disabled={page >= data.total_pages} onClick={() => setPage(page + 1)}>
                  Next
                </Button>
              </div>
            </div>
          </>
        ) : (
          <EmptyState
            icon={<Briefcase className="h-5 w-5" />}
            title="No matching jobs found"
            description="Try clearing your search filters or click Sync Sources to fetch the latest authorized openings."
            action={
              <Button variant="outline" size="sm" onClick={() => syncMut.mutate()}>
                <RefreshCw className="h-3.5 w-3.5" /> Sync Sources
              </Button>
            }
          />
        )}
      </div>
    </AppShell>
  );
}
