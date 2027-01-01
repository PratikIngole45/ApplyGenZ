"use client";

import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/app-shell";
import { apiFetch } from "@/lib/api";

export default function AdminDashboardPage() {
  const qc = useQueryClient();
  const { data: overview, error } = useQuery({
    queryKey: ["admin-overview"],
    queryFn: () =>
      apiFetch<{
        total_users: number;
        total_jobs: number;
        unclassified_jobs: number;
        total_applications: number;
        total_batches: number;
        sources: { name: string; adapter_key: string; is_enabled: boolean; last_sync_status?: string }[];
      }>("/admin/overview"),
  });

  const { data: unclassified } = useQuery({
    queryKey: ["admin-unclassified"],
    queryFn: () => apiFetch<{ id: string; title: string; company: string; confidence_score: number }[]>("/jobs/unclassified"),
    enabled: !!overview,
  });

  const classifyMut = useMutation({
    mutationFn: ({ id, domain_slug }: { id: string; domain_slug: string }) =>
      apiFetch(`/admin/jobs/${id}/classify`, { method: "POST", body: JSON.stringify({ domain_slug }) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-unclassified"] });
      qc.invalidateQueries({ queryKey: ["admin-overview"] });
    },
  });

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--fg)]">Admin operations</h1>
          <p className="mt-1 text-sm text-[var(--muted-fg)]">System health, source integrations, and unclassified job review</p>
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-500">
            Admin privileges required to view this dashboard.
          </div>
        )}

        {overview && (
          <>
            <div className="grid grid-cols-2 divide-y divide-[var(--border)] border-y border-[var(--border)] bg-[var(--bg)] sm:grid-cols-5 sm:divide-y-0 sm:divide-x">
              <div className="p-4"><p className="text-xs text-[var(--muted-fg)]">Users</p><p className="mt-1 text-2xl font-semibold tabular-nums">{overview.total_users}</p></div>
              <div className="p-4"><p className="text-xs text-[var(--muted-fg)]">Total jobs</p><p className="mt-1 text-2xl font-semibold tabular-nums">{overview.total_jobs}</p></div>
              <div className="p-4"><p className="text-xs text-[var(--muted-fg)]">Unclassified</p><p className="mt-1 text-2xl font-semibold tabular-nums">{overview.unclassified_jobs}</p></div>
              <div className="p-4"><p className="text-xs text-[var(--muted-fg)]">Applications</p><p className="mt-1 text-2xl font-semibold tabular-nums">{overview.total_applications}</p></div>
              <div className="p-4"><p className="text-xs text-[var(--muted-fg)]">Bulk batches</p><p className="mt-1 text-2xl font-semibold tabular-nums">{overview.total_batches}</p></div>
            </div>

            <div className="rounded-xl border border-[var(--border)] p-5">
              <h2 className="font-semibold">Unclassified Jobs Review Queue</h2>
              <div className="mt-3 space-y-2">
                {unclassified?.map((j) => (
                  <div key={j.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3 text-sm">
                    <span>
                      <strong>{j.title}</strong> · {j.company} (conf: {j.confidence_score})
                    </span>
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) classifyMut.mutate({ id: j.id, domain_slug: e.target.value });
                      }}
                      className="rounded-md border border-[var(--border)] bg-[var(--bg)] px-2 py-1 text-xs"
                    >
                      <option value="" disabled>Assign domain...</option>
                      <option value="cs_it">CS / IT</option>
                      <option value="mechanical">Mechanical</option>
                      <option value="civil">Civil</option>
                      <option value="electrical_electronics">Electrical & Electronics</option>
                      <option value="business_management">Business & Management</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
