"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Download, FileText, Sparkles, Star, Trash2, Upload } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/providers";
import { Badge, Button, Card, EmptyState } from "@/components/ui/primitives";
import { apiFetch, getToken } from "@/lib/api";

interface ResumeItem {
  id: string;
  title: string;
  is_primary: boolean;
  versions: {
    id: string;
    version_number: number;
    file_name: string;
    parse_status: string;
    ats_score?: number;
    is_tailored: boolean;
    parsed_json?: {
      classification?: { primary_domain_name?: string; secondary_domains?: string[] };
      skills?: { name: string }[];
    };
  }[];
}

export default function ResumesPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [msg, setMsg] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const { data: resumes } = useQuery({
    queryKey: ["resumes"],
    queryFn: () => apiFetch<ResumeItem[]>("/resumes"),
  });

  const uploadMut = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("title", file.name);
      fd.append("set_as_primary", "true");
      return apiFetch("/resumes/upload", { method: "POST", body: fd });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["resumes"] });
      qc.invalidateQueries({ queryKey: ["profile"] });
      setMsg("Resume uploaded, parsed, and classified!");
      toast({ title: "Resume uploaded", description: "Parsed and classified for your job feed.", tone: "success" });
    },
    onError: (err: Error) => {
      setMsg(err.message);
      toast({ title: "Upload failed", description: err.message, tone: "error" });
    },
  });

  const primaryMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/resumes/${id}/set-primary`, { method: "POST" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["resumes"] });
      toast({ title: "Primary resume updated", tone: "success" });
    },
    onError: (err: Error) => toast({ title: "Failed to set primary resume", description: err.message, tone: "error" }),
  });

  const optimizeMut = useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ ats_score: number; suggestions: string[] }>(`/resumes/${id}/optimize`, {
        method: "POST",
        body: JSON.stringify({}),
      }),
    onSuccess: (res) => {
      const text = `ATS Readability Score: ${res.ats_score}/100 — ${res.suggestions.join(" ")}`;
      setMsg(text);
      toast({ title: `ATS Score: ${res.ats_score}/100`, description: res.suggestions[0] || "Optimization complete.", tone: "info" });
    },
    onError: (err: Error) => toast({ title: "Optimization failed", description: err.message, tone: "error" }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiFetch(`/resumes/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["resumes"] });
      toast({ title: "Resume deleted", tone: "success" });
    },
    onError: (err: Error) => toast({ title: "Delete failed", description: err.message, tone: "error" }),
  });

  const handleDownload = async (id: string, filename: string) => {
    const base = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";
    const token = getToken();
    const res = await fetch(`${base}/resumes/${id}/download`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) return setMsg("Failed to download resume.");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)]">Resume Manager</h1>
            <p className="mt-1 text-xs text-[var(--muted-fg)]">
              Upload PDF or DOCX resumes, inspect AI-extracted skills & domain, and run ATS optimization
            </p>
          </div>
          <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-[var(--primary)] px-4 text-sm font-medium text-white shadow-sm hover:bg-[var(--primary-hover)]">
            <Upload className="h-4 w-4" />
            {uploadMut.isPending ? "Uploading..." : "Upload Resume"}
            <input
              type="file"
              accept=".pdf,.docx"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) uploadMut.mutate(file);
              }}
            />
          </label>
        </div>

        {msg && (
          <div className="rounded-lg border border-purple-200 bg-[var(--primary-soft)] px-4 py-2.5 text-xs font-medium text-[var(--primary)]">
            {msg}
          </div>
        )}

        {resumes?.length ? (
          <div className="grid gap-4">
            {resumes.map((r) => {
              const latest = r.versions[0];
              const skills = latest?.parsed_json?.skills || [];
              const domainName = latest?.parsed_json?.classification?.primary_domain_name;
              return (
                <Card key={r.id} className="p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <FileText className="h-4 w-4 text-[var(--primary)]" />
                        <h3 className="text-base font-semibold text-[var(--fg)]">{r.title}</h3>
                        {r.is_primary && <Badge tone="success"><CheckCircle2 className="h-3 w-3" /> Primary</Badge>}
                        <Badge tone={latest?.parse_status === "completed" ? "purple" : "warning"}>
                          Parse: {latest?.parse_status || "pending"}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-[var(--muted-fg)]">
                        {r.versions.length} version(s) · Latest: v{latest?.version_number} ({latest?.file_name}) · ATS Score:{" "}
                        <strong className="text-[var(--fg)]">{latest?.ats_score ?? "—"}</strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!r.is_primary && (
                        <Button variant="outline" size="sm" onClick={() => primaryMut.mutate(r.id)}>
                          <Star className="h-3.5 w-3.5" /> Set Primary
                        </Button>
                      )}
                      <Button variant="outline" size="sm" onClick={() => optimizeMut.mutate(r.id)}>
                        <Sparkles className="h-3.5 w-3.5" /> ATS Optimize
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => handleDownload(r.id, latest?.file_name || "resume.pdf")}>
                        <Download className="h-3.5 w-3.5" /> Download
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete ${r.title}`}
                        onClick={() => setConfirmDeleteId(r.id)}
                        className="text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  {domainName && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-[var(--muted-fg)]">Detected Domain:</span>
                      <Badge tone="purple">{domainName}</Badge>
                    </div>
                  )}

                  {skills.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[var(--border)] pt-3">
                      {skills.slice(0, 14).map((s) => (
                        <Badge key={s.name} tone="neutral">
                          {s.name}
                        </Badge>
                      ))}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<FileText className="h-5 w-5" />}
            title="No resumes uploaded yet"
            description="Upload a PDF or DOCX resume to unlock AI domain classification and your personalized job feed."
          />
        )}

        {confirmDeleteId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Card className="max-h-[90dvh] w-full max-w-sm overflow-y-auto p-5 text-start shadow-xl">
              <h3 className="text-base font-bold text-[var(--fg)]">Delete resume?</h3>
              <p className="mt-1.5 text-xs text-[var(--muted-fg)]">
                This removes the resume and all its saved versions. This action cannot be undone.
              </p>
              <div className="mt-5 flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setConfirmDeleteId(null)}>
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  loading={deleteMut.isPending}
                  onClick={() => {
                    deleteMut.mutate(confirmDeleteId, {
                      onSuccess: () => setConfirmDeleteId(null),
                    });
                  }}
                >
                  Delete
                </Button>
              </div>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}
