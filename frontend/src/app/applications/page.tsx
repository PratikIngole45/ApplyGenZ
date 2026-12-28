"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckSquare, ExternalLink, Search } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Badge, Button, Card, EmptyState } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api";

interface AppRow {
  id: string;
  job_title: string;
  company: string;
  original_url: string;
  application_mode: string;
  status: string;
  submitted_at?: string | null;
  interview_at?: string | null;
  created_at: string;
}

const PAGE_SIZE = 10;

export default function ApplicationsPage() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortDir, setSortDir] = useState<"desc" | "asc">("desc");
  const [page, setPage] = useState(1);

  const { data } = useQuery({
    queryKey: ["applications"],
    queryFn: () => apiFetch<{ summary: Record<string, number>; items: AppRow[] }>("/applications"),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      apiFetch(`/applications/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["applications"] }),
  });

  const filtered = useMemo(() => {
    const items = data?.items || [];
    return items
      .filter((a) => {
        if (statusFilter && a.status !== statusFilter) return false;
        if (q.trim()) {
          const ql = q.toLowerCase();
          return a.job_title.toLowerCase().includes(ql) || a.company.toLowerCase().includes(ql);
        }
        return true;
      })
      .sort((a, b) => {
        const ta = new Date(a.created_at).getTime();
        const tb = new Date(b.created_at).getTime();
        return sortDir === "desc" ? tb - ta : ta - tb;
      });
  }, [data, q, statusFilter, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)]">My Applications</h1>
          <p className="mt-1 text-xs text-[var(--muted-fg)]">
            Searchable, centralized tracker across Direct, Assisted, and External applications
          </p>
        </div>

        {/* Controls */}
        <Card className="flex flex-wrap items-center gap-3 p-4">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[var(--muted-fg)]" />
            <input
              placeholder="Search role or company..."
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              className="h-9 w-full rounded-lg border border-[var(--border)] bg-transparent pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm"
          >
            <option value="">All Statuses</option>
            <option value="awaiting_user_action">Awaiting User Action</option>
            <option value="submitted">Submitted</option>
            <option value="under_review">Under Review</option>
            <option value="interview_scheduled">Interview Scheduled</option>
            <option value="selected">Selected</option>
            <option value="rejected">Rejected</option>
            <option value="withdrawn">Withdrawn</option>
          </select>
          <select
            value={sortDir}
            onChange={(e) => setSortDir(e.target.value as "desc" | "asc")}
            className="h-9 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-sm"
          >
            <option value="desc">Newest First</option>
            <option value="asc">Oldest First</option>
          </select>
        </Card>

        {paged.length > 0 ? (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--muted-fg)]">
                  <tr>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Company</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Update Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {paged.map((app) => (
                    <tr key={app.id} className="hover:bg-[var(--surface)]">
                      <td className="px-4 py-3 font-medium">
                        <a href={app.original_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[var(--fg)] hover:text-[var(--primary)]">
                          {app.job_title} <ExternalLink className="h-3 w-3" />
                        </a>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--muted-fg)]">{app.company}</td>
                      <td className="px-4 py-3">
                        <Badge tone={app.application_mode === "direct" ? "success" : app.application_mode === "assisted" ? "purple" : "warning"}>
                          {app.application_mode}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={app.status === "submitted" || app.status === "selected" ? "success" : app.status === "rejected" ? "danger" : "neutral"}>
                          {app.status.replace(/_/g, " ")}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--muted-fg)]">
                        {new Date(app.submitted_at || app.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          value={app.status}
                          onChange={(e) => updateMut.mutate({ id: app.id, status: e.target.value })}
                          className="h-8 rounded-md border border-[var(--border)] bg-[var(--card)] px-2 text-xs"
                        >
                          <option value="awaiting_user_action">Awaiting User Action</option>
                          <option value="submitted">Submitted</option>
                          <option value="under_review">Under Review</option>
                          <option value="interview_scheduled">Interview Scheduled</option>
                          <option value="selected">Selected</option>
                          <option value="rejected">Rejected</option>
                          <option value="withdrawn">Withdrawn</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-[var(--border)] px-4 py-3 text-xs text-[var(--muted-fg)]">
              <span>Showing {paged.length} of {filtered.length} applications</span>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</Button>
                <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Next</Button>
              </div>
            </div>
          </Card>
        ) : (
          <EmptyState
            icon={<CheckSquare className="h-5 w-5" />}
            title="No applications found"
            description="Apply to relevant jobs from Discover Jobs or Bulk Apply to start tracking your progress here."
          />
        )}
      </div>
    </AppShell>
  );
}
