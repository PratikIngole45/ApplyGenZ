"use client";

import Link from "next/link";
import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Briefcase, CalendarClock, CheckCircle2, FileText, Layers, Sparkles } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { JobCard, JobFeedItem } from "@/components/job-card";
import { Badge, Button, Card, EmptyState } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from "recharts";
import { useToast } from "@/components/providers";

export default function DashboardPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [statusMsg, setStatusMsg] = React.useState("");

  const saveMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/jobs/${id}/save`, { method: "POST" }),
    onMutate: async (id: string) => {
      await qc.cancelQueries({ queryKey: ["feed-top"] });
      const prev = qc.getQueryData<{ items: JobFeedItem[]; total: number }>(["feed-top"]);
      if (prev) {
        qc.setQueryData(["feed-top"], {
          ...prev,
          items: prev.items.map((j) => (j.id === id ? { ...j, is_saved: !j.is_saved } : j)),
        });
      }
      return { prev };
    },
    onSuccess: () => {
      toast({ title: "Saved status updated", tone: "success" });
    },
    onError: (err: Error, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(["feed-top"], ctx.prev);
      toast({ title: "Could not update saved job", description: err.message, tone: "error" });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["feed-top"] }),
  });

  const applyMut = useMutation({
    mutationFn: (job: JobFeedItem) =>
      apiFetch<{ status: string; application_mode: string }>("/applications", {
        method: "POST",
        body: JSON.stringify({
          job_id: job.id,
          idempotency_key: `dash-${job.id}-${Date.now()}`,
          confirm_submission: true,
        }),
      }),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["applications"] });
      const msg = `Application recorded (${res.application_mode.toUpperCase()} — ${res.status.replace(/_/g, " ")}).`;
      setStatusMsg(msg);
      toast({ title: "Application recorded", description: msg, tone: "success" });
    },
    onError: (err: Error) => {
      setStatusMsg(err.message);
      toast({ title: "Application error", description: err.message, tone: "error" });
    },
  });

  /* ── Profile ── */
  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: () =>
      apiFetch<{
        email: string;
        personal: { full_name?: string; profile_completion_pct: number; is_validated: boolean };
        skills: { name: string }[];
        domains: { name: string; is_primary: boolean }[];
      }>("/profile"),
  });

  /* ── Feed (top 4 personalized matches) ── */
  const { data: feed, isLoading: feedLoading } = useQuery({
    queryKey: ["feed-top"],
    queryFn: () => apiFetch<{ items: JobFeedItem[]; total: number }>("/jobs/feed?page_size=4"),
  });

  /* ── Applications ── */
  const { data: apps } = useQuery({
    queryKey: ["applications"],
    queryFn: () =>
      apiFetch<{
        summary: {
          total: number;
          submitted: number;
          awaiting_user_action: number;
          interview_scheduled: number;
          rejected: number;
          selected: number;
        };
        items: { id: string; job_title: string; company: string; status: string; interview_at?: string | null }[];
      }>("/applications"),
  });

  /* ── Chart data ── */
  const chartData = [
    { name: "Submitted", count: apps?.summary?.submitted ?? 0 },
    { name: "Action Req", count: apps?.summary?.awaiting_user_action ?? 0 },
    { name: "Interview", count: apps?.summary?.interview_scheduled ?? 0 },
    { name: "Selected", count: apps?.summary?.selected ?? 0 },
  ];

  /* ── Interviews ── */
  const interviews = (apps?.items || []).filter((a) => a.status === "interview_scheduled" || a.interview_at);

  /* ── KPI card helpers ── */
  const completion = profile?.personal?.profile_completion_pct ?? 0;

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-8 text-start">
        {/* Header (flat section, leading edge aligned) */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--fg)]">
              Career overview
            </h1>
            <p className="mt-1 text-sm text-[var(--muted-fg)]">
              {profile?.personal?.full_name ? `${profile.personal.full_name} · ` : ""}Resume-matched feed and application tracker
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link href="/resumes">
              <Button variant="outline" size="sm">
                <FileText className="h-3.5 w-3.5" /> Upload Resume
              </Button>
            </Link>
            <Link href="/jobs">
              <Button size="sm">
                <Briefcase className="h-3.5 w-3.5" /> Discover Jobs
              </Button>
            </Link>
            <Link href="/bulk-apply">
              <Button variant="secondary" size="sm">
                <Layers className="h-3.5 w-3.5" /> Bulk Apply
              </Button>
            </Link>
          </div>
        </div>

        {/* ── Flat KPI Strip (replaces 4 redundant card wrappers) ── */}
        <div className="grid grid-cols-2 divide-y divide-[var(--border)] border-y border-[var(--border)] bg-[var(--bg)] sm:divide-y-0 sm:divide-x lg:grid-cols-4">
          <div className="p-4">
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted-fg)]">
              <span>Resume completion</span>
              <Badge tone="success">Validated</Badge>
            </div>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--fg)]">{completion}%</p>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--muted)]">
              <div
                className="h-full rounded-full bg-[var(--primary)] transition-[width] duration-200"
                style={{ width: `${completion}%` }}
              />
            </div>
          </div>

          <div className="p-4">
            <div className="flex items-center justify-between text-xs text-[var(--muted-fg)]">
              <span>Relevant jobs</span>
              <Sparkles className="h-4 w-4 text-[var(--primary)]" />
            </div>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--fg)]">{feed?.total ?? 0}</p>
            <p className="mt-1 text-xs text-[var(--muted-fg)]">Stage-1 domain filtered</p>
          </div>

          <div className="p-4">
            <div className="flex items-center justify-between text-xs text-[var(--muted-fg)]">
              <span>Submitted</span>
              <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
            </div>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--fg)]">{apps?.summary?.submitted ?? 0}</p>
            <p className="mt-1 text-xs text-[var(--muted-fg)] tabular-nums">{apps?.summary?.total ?? 0} total tracked</p>
          </div>

          <div className="p-4">
            <div className="flex items-center justify-between text-xs text-[var(--muted-fg)]">
              <span>Needs action</span>
              <CalendarClock className="h-4 w-4 text-[var(--warning)]" />
            </div>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-[var(--fg)]">{apps?.summary?.awaiting_user_action ?? 0}</p>
            <p className="mt-1 text-xs text-[var(--muted-fg)]">Assisted & External handoffs</p>
          </div>
        </div>

        {/* ── Analytics + Profile row (balanced 2-column grid) ── */}
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Activity chart */}
          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--fg)]">Application activity</h2>
              <Link href="/applications" className="text-xs font-medium text-[var(--primary)] hover:underline">
                View tracker →
              </Link>
            </div>
            <div className="h-48 w-full overflow-hidden rounded-lg bg-[var(--surface)] p-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 4, right: 4, left: 4, bottom: 4 }}>
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11, fill: "var(--muted-fg)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "var(--muted-fg)" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      background: "var(--bg)",
                      color: "var(--fg)",
                      border: "0.5px solid var(--border)",
                      borderRadius: "6px",
                    }}
                  />
                  <Bar dataKey="count" fill="var(--primary)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          {/* AI Career profile */}
          <Card className="flex flex-col justify-between p-5">
            <div>
              <h2 className="text-sm font-semibold text-[var(--fg)]">Skills & interviews</h2>
              <p className="mt-1 text-xs text-[var(--muted-fg)]">
                Verified skills powering your job feed
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(profile?.skills || []).slice(0, 8).map((s) => (
                  <Badge key={s.name} tone="neutral">
                    {s.name}
                  </Badge>
                ))}
                {(!profile?.skills || profile.skills.length === 0) && (
                  <p className="text-xs text-[var(--muted-fg)]">No skills extracted yet.</p>
                )}
              </div>
            </div>

            <div className="mt-5 border-t border-[var(--border)] pt-4">
              <p className="text-xs font-semibold text-[var(--fg)]">
                Upcoming interviews ({interviews.length})
              </p>
              {interviews.length > 0 ? (
                <ul className="mt-2 space-y-1.5">
                  {interviews.slice(0, 2).map((iv) => (
                    <li key={iv.id} className="text-xs text-[var(--muted-fg)]">
                      • <span className="font-medium text-[var(--fg)]">{iv.job_title}</span> at {iv.company}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-[var(--muted-fg)]">No interviews scheduled yet.</p>
              )}
            </div>
          </Card>
        </div>

        {/* ── Top matches ── */}
        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--fg)]">Top matches</h2>
            <Link href="/jobs" className="inline-flex items-center gap-1 text-xs font-medium text-[var(--primary)] hover:underline">
              Explore all relevant jobs <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {statusMsg && (
            <div className="mb-3 rounded-lg border border-purple-200 bg-[var(--primary-soft)] px-4 py-2 text-xs font-medium text-[var(--primary)]">
              {statusMsg}
            </div>
          )}
          {feedLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-44 animate-pulse rounded-xl border border-[var(--border)] bg-[var(--card)]" />
              ))}
            </div>
          ) : feed?.items?.length ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {feed.items.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  onSave={(id) => saveMut.mutate(id)}
                  onApply={(j) => applyMut.mutate(j)}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              icon={<Sparkles className="h-5 w-5" />}
              title="No personalized matches yet"
              description="Upload your resume in Resume Manager and sync authorized job sources to populate your Stage-1 filtered feed."
              action={
                <Link href="/resumes">
                  <Button size="sm">Upload Resume</Button>
                </Link>
              }
            />
          )}
        </div>
      </div>
    </AppShell>
  );
}