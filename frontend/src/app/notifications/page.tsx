"use client";

import React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Badge, Button, Card, EmptyState } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api";

export default function NotificationsPage() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ["notifications"],
    queryFn: () =>
      apiFetch<{ id: string; type: string; title: string; body: string; is_read: boolean; created_at: string }[]>("/notifications"),
  });

  const readMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/notifications/${id}/read`, { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)]">Notifications</h1>
          <p className="mt-1 text-xs text-[var(--muted-fg)]">Application confirmations, action-required alerts, and job updates</p>
        </div>

        {data?.length ? (
          <div className="space-y-3">
            {data.map((n) => (
              <Card key={n.id} className={`p-4 transition-opacity ${n.is_read ? "opacity-65" : ""}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-[var(--fg)]">{n.title}</h3>
                    <Badge tone={n.is_read ? "neutral" : "purple"}>{n.is_read ? "Read" : "New"}</Badge>
                  </div>
                  {!n.is_read && (
                    <Button variant="outline" size="sm" onClick={() => readMut.mutate(n.id)}>
                      <Check className="h-3.5 w-3.5" /> Mark Read
                    </Button>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-[var(--muted-fg)]">{n.body}</p>
                <p className="mt-2 text-[11px] text-[var(--muted-fg)]">{new Date(n.created_at).toLocaleString()}</p>
              </Card>
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Bell className="h-5 w-5" />}
            title="You're all caught up"
            description="Notifications for application submissions, interviews, and matching jobs will appear here."
          />
        )}
      </div>
    </AppShell>
  );
}
