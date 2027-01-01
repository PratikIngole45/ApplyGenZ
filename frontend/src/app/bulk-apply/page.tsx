"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Edit3, ExternalLink, Layers, Pause, Play, RotateCcw, SkipForward, X, XCircle, Zap } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/providers";
import { formatCompensation, JobFeedItem } from "@/components/job-card";
import { Badge, Button, Card, EmptyState } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api";

interface BatchItem {
  id: string;
  job_id: string;
  job_title?: string;
  company?: string;
  original_url?: string;
  application_mode?: string;
  status: string;
  error_message?: string | null;
  retry_count: number;
}

interface Batch {
  id: string;
  status: string;
  total_count: number;
  submitted_count: number;
  awaiting_action_count: number;
  processing_count: number;
  failed_count: number;
  skipped_count: number;
  created_at: string;
  items: BatchItem[];
}

interface MappedField {
  key: string;
  label: string;
  value: unknown;
  confidence: number;
  needs_review: boolean;
}

export default function BulkApplyPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const [selected, setSelected] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [activeRunner, setActiveRunner] = useState<{ batchId: string; item: BatchItem } | null>(null);
  const [prepared, setPrepared] = useState<{ mapped_fields: MappedField[]; missing_required: string[] } | null>(null);
  const [phoneInput, setPhoneInput] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [formState, setFormState] = useState({
    full_name: "",
    phone: "",
    location: "",
    linkedin_url: "",
    github_url: "",
    degree: "",
    branch: "",
    college: "",
    graduation_year: "",
    cgpa: "",
  });

  const { data: batches } = useQuery({
    queryKey: ["batches"],
    queryFn: () => apiFetch<Batch[]>("/batches"),
  });

  const { data: feed } = useQuery({
    queryKey: ["bulk-eligible-jobs"],
    queryFn: () => apiFetch<{ items: JobFeedItem[] }>("/jobs/feed?page_size=50"),
  });

  const { data: apps } = useQuery({
    queryKey: ["applications"],
    queryFn: () => apiFetch<{ items: { job_id: string }[] }>("/applications"),
  });

  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: () =>
      apiFetch<{
        personal: { full_name?: string; phone?: string; location?: string; linkedin_url?: string; github_url?: string; is_validated?: boolean };
        education: { degree?: string; branch?: string; college?: string; graduation_year?: number; cgpa?: number }[];
      }>("/profile"),
  });

  const handleStartBatch = () => {
    if (!profile?.personal?.is_validated || !profile?.personal?.phone || !profile?.personal?.full_name) {
      const edu = profile?.education?.[0];
      setFormState({
        full_name: profile?.personal?.full_name || "",
        phone: profile?.personal?.phone || "",
        location: profile?.personal?.location || "",
        linkedin_url: profile?.personal?.linkedin_url || "",
        github_url: profile?.personal?.github_url || "",
        degree: edu?.degree || "",
        branch: edu?.branch || "",
        college: edu?.college || "",
        graduation_year: edu?.graduation_year ? String(edu.graduation_year) : "",
        cgpa: edu?.cgpa ? String(edu.cgpa) : "",
      });
      setMsg("Please confirm your required profile details once before starting the batch.");
      setEditModalOpen(true);
      return;
    }
    launchMut.mutate();
  };

  const appliedIds = new Set((apps?.items || []).map((a) => a.job_id));
  const eligibleJobs = (feed?.items || []).filter((j) => !appliedIds.has(j.id));

  const openRunnerForItem = async (batchId: string, item: BatchItem) => {
    setActiveRunner({ batchId, item });
    setPrepared(null);
    try {
      const res = await apiFetch<{ mapped_fields: MappedField[]; missing_required: string[] }>("/applications/prepare", {
        method: "POST",
        body: JSON.stringify({ job_id: item.job_id }),
      });
      setPrepared(res);
      const getVal = (k: string) => {
        const f = res.mapped_fields.find((m) => m.key === k);
        return f && f.value !== null && f.value !== undefined ? String(f.value) : "";
      };
      setFormState({
        full_name: getVal("full_name"),
        phone: getVal("phone"),
        location: getVal("location"),
        linkedin_url: getVal("linkedin_url"),
        github_url: getVal("github_url"),
        degree: getVal("degree"),
        branch: getVal("branch"),
        college: getVal("college"),
        graduation_year: getVal("graduation_year"),
        cgpa: getVal("cgpa"),
      });
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "Failed to prepare form mapping");
    }
  };

  const launchMut = useMutation({
    mutationFn: () =>
      apiFetch<Batch>("/batches", {
        method: "POST",
        body: JSON.stringify({ job_ids: selected, authorized: true }),
      }),
    onSuccess: (b) => {
      setSelected([]);
      const summary = `Batch ${b.id.slice(0, 8)} finished: ${b.submitted_count} submitted, ${b.awaiting_action_count} awaiting user action, ${b.skipped_count} skipped, ${b.failed_count} failed.`;
      setMsg(summary);
      toast({ title: "Bulk Apply batch updated", description: summary, tone: b.failed_count > 0 ? "warning" : "success" });
      qc.invalidateQueries({ queryKey: ["batches"] });
      qc.invalidateQueries({ queryKey: ["applications"] });
      const firstAwaiting = b.items.find((i) => i.status === "awaiting_user_action");
      if (firstAwaiting) {
        openRunnerForItem(b.id, firstAwaiting);
      } else {
        setActiveRunner(null);
      }
    },
    onError: (err: Error) => {
      setMsg(err.message);
      toast({ title: "Batch launch failed", description: err.message, tone: "error" });
    },
  });

  const actionMut = useMutation({
    mutationFn: ({ id, action }: { id: string; action: string }) =>
      apiFetch(`/batches/${id}/${action}`, { method: "POST" }),
    onSuccess: (_res, vars) => {
      qc.invalidateQueries({ queryKey: ["batches"] });
      toast({ title: `Batch ${vars.action}ed`, tone: "info" });
    },
    onError: (err: Error) => toast({ title: "Batch action failed", description: err.message, tone: "error" }),
  });

  const saveMissingMut = useMutation({
    mutationFn: () =>
      apiFetch("/profile", {
        method: "PUT",
        body: JSON.stringify({
          ...(nameInput.trim() ? { full_name: nameInput.trim() } : {}),
          ...(phoneInput.trim() ? { phone: phoneInput.trim() } : {}),
          is_validated: true,
        }),
      }),
    onSuccess: () => {
      setMsg("Required details saved to your profile! Re-checking form mapping...");
      if (activeRunner) openRunnerForItem(activeRunner.batchId, activeRunner.item);
    },
  });

  const saveAllDetailsMut = useMutation({
    mutationFn: async () => {
      await apiFetch("/profile", {
        method: "PUT",
        body: JSON.stringify({
          full_name: formState.full_name.trim() || null,
          phone: formState.phone.trim() || null,
          location: formState.location.trim() || null,
          linkedin_url: formState.linkedin_url.trim() || null,
          github_url: formState.github_url.trim() || null,
          is_validated: true,
        }),
      });
      if (formState.degree.trim()) {
        await apiFetch("/profile/education", {
          method: "PUT",
          body: JSON.stringify([
            {
              degree: formState.degree.trim(),
              branch: formState.branch.trim() || null,
              college: formState.college.trim() || null,
              graduation_year: formState.graduation_year ? Number(formState.graduation_year) : null,
              cgpa: formState.cgpa ? Number(formState.cgpa) : null,
              is_verified: true,
            },
          ]),
        });
      }
    },
    onSuccess: () => {
      setEditModalOpen(false);
      qc.invalidateQueries({ queryKey: ["profile"] });
      setMsg("Saved! Your updated details will now be auto-filled across this and all future applications.");
      if (activeRunner) openRunnerForItem(activeRunner.batchId, activeRunner.item);
    },
    onError: (err: Error) => setMsg(err.message),
  });

  const completeItemMut = useMutation({
    mutationFn: ({ batchId, itemId, status, note }: { batchId: string; itemId: string; status: "submitted" | "skipped"; note: string }) =>
      apiFetch<Batch>(`/batches/${batchId}/items/${itemId}/complete`, {
        method: "POST",
        body: JSON.stringify({ status, note }),
      }),
    onSuccess: (updatedBatch, vars) => {
      qc.invalidateQueries({ queryKey: ["batches"] });
      qc.invalidateQueries({ queryKey: ["applications"] });
      setMsg(
        vars.status === "submitted"
          ? `Marked "${activeRunner?.item.job_title}" as Submitted! Moving to next application...`
          : `Skipped "${activeRunner?.item.job_title}". Moving to next application...`
      );
      const nextAwaiting = updatedBatch.items.find((i) => i.status === "awaiting_user_action");
      if (nextAwaiting) {
        openRunnerForItem(updatedBatch.id, nextAwaiting);
      } else {
        setActiveRunner(null);
        setPrepared(null);
        setMsg(`All pending items in Batch #${updatedBatch.id.slice(0, 8)} completed!`);
      }
    },
  });

  const toggle = (id: string) => {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 30 ? [...prev, id] : prev));
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)]">Bulk Apply Engine</h1>
              <Badge tone="purple">Max 30 / Batch</Badge>
            </div>
            <p className="mt-1 text-xs text-[var(--muted-fg)]">
              Auto-fills verified resume & profile fields one by one, isolates external errors, and prompts you only where needed
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-medium text-[var(--fg-secondary)]">
              Selected: <strong>{selected.length}</strong> / 30
            </span>
            <Button disabled={selected.length === 0 || launchMut.isPending} onClick={handleStartBatch} size="sm">
              <Layers className="h-3.5 w-3.5" /> {launchMut.isPending ? "Processing..." : "Start Bulk Batch"}
            </Button>
          </div>
        </div>

        {msg && (
          <div className="rounded-lg border border-purple-200 bg-[var(--primary-soft)] px-4 py-2.5 text-xs font-medium text-[var(--primary)]">
            {msg}
          </div>
        )}

        {/* Interactive One-by-One Guided Runner */}
        {activeRunner && (
          <Card className="border-2 border-[var(--primary)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Badge tone="purple">Agent Step-by-Step Fillup</Badge>
                  <span className="text-xs text-[var(--muted-fg)]">
                    Mode: <strong className="text-[var(--fg)]">{(activeRunner.item.application_mode || "external").toUpperCase()}</strong>
                  </span>
                </div>
                <h2 className="mt-1 text-base font-bold text-[var(--fg)]">
                  {activeRunner.item.job_title} · <span className="font-normal text-[var(--muted-fg)]">{activeRunner.item.company}</span>
                </h2>
                <p className="mt-0.5 text-xs text-[var(--muted-fg)]">
                  {activeRunner.item.error_message || "Agent mapped your resume & profile fields below. Confirm on the target portal to complete."}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => setEditModalOpen(true)}>
                  <Edit3 className="h-3.5 w-3.5" /> Edit & Save Details Once
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setActiveRunner(null)}>
                  Close Runner
                </Button>
              </div>
            </div>

            {prepared?.missing_required && prepared.missing_required.length > 0 && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs dark:border-amber-700/50 dark:bg-amber-500/10">
                <p className="font-semibold text-amber-800 dark:text-amber-300">
                  Required details missing: {prepared.missing_required.join(", ")}
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {prepared.missing_required.includes("Full Name") && (
                    <input
                      placeholder="Enter Full Name"
                      value={nameInput}
                      onChange={(e) => setNameInput(e.target.value)}
                      className="h-8 rounded-md border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs"
                    />
                  )}
                  {prepared.missing_required.includes("Phone") && (
                    <input
                      placeholder="Enter Phone Number"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      className="h-8 rounded-md border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs"
                    />
                  )}
                  <Button size="sm" onClick={() => saveMissingMut.mutate()}>
                    Save & Auto-Fill
                  </Button>
                </div>
              </div>
            )}

            {prepared && (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {prepared.mapped_fields.map((f) => (
                  <div key={f.key} className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{f.label}</span>
                      <Badge tone={f.needs_review ? "warning" : "success"}>
                        {f.needs_review ? "Missing" : "Auto-Filled"}
                      </Badge>
                    </div>
                    <p className="mt-1 truncate text-[var(--muted-fg)]">
                      {Array.isArray(f.value) ? f.value.join(", ") || "—" : String(f.value ?? "—")}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3">
              {activeRunner.item.original_url && (
                <a href={activeRunner.item.original_url} target="_blank" rel="noreferrer">
                  <Button
                    size="sm"
                    onClick={() =>
                      completeItemMut.mutate({
                        batchId: activeRunner.batchId,
                        itemId: activeRunner.item.id,
                        status: "submitted",
                        note: "Opened verified portal & marked submitted by user",
                      })
                    }
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> Open Portal & Mark Submitted
                  </Button>
                </a>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  completeItemMut.mutate({
                    batchId: activeRunner.batchId,
                    itemId: activeRunner.item.id,
                    status: "submitted",
                    note: "Confirmed submitted by user",
                  })
                }
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Mark Submitted & Next
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  completeItemMut.mutate({
                    batchId: activeRunner.batchId,
                    itemId: activeRunner.item.id,
                    status: "skipped",
                    note: "Skipped by user during one-by-one review",
                  })
                }
              >
                <SkipForward className="h-3.5 w-3.5" /> Skip & Next
              </Button>
            </div>
          </Card>
        )}

        {/* Edit Once Pop-up Modal */}
        {editModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Card className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto p-6 text-start shadow-xl">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                <div>
                  <h3 className="text-base font-bold text-[var(--fg)]">Review & Edit Details Once</h3>
                  <p className="text-xs text-[var(--muted-fg)]">
                    Saved changes are automatically reused across this batch and all future applications.
                  </p>
                </div>
                <button onClick={() => setEditModalOpen(false)} className="rounded-lg p-1 hover:bg-[var(--muted)]">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[var(--muted-fg)]">Full Name</label>
                  <input value={formState.full_name} onChange={(e) => setFormState({ ...formState, full_name: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--muted-fg)]">Phone</label>
                  <input value={formState.phone} onChange={(e) => setFormState({ ...formState, phone: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--muted-fg)]">Location</label>
                  <input placeholder="e.g. Pune, India" value={formState.location} onChange={(e) => setFormState({ ...formState, location: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--muted-fg)]">College / University</label>
                  <input placeholder="e.g. IIT Bombay / Pune University" value={formState.college} onChange={(e) => setFormState({ ...formState, college: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--muted-fg)]">Degree</label>
                  <input placeholder="e.g. B.Tech" value={formState.degree} onChange={(e) => setFormState({ ...formState, degree: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--muted-fg)]">Branch / Major</label>
                  <input placeholder="e.g. Computer Science" value={formState.branch} onChange={(e) => setFormState({ ...formState, branch: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--muted-fg)]">Graduation Year</label>
                  <input type="number" placeholder="e.g. 2026" value={formState.graduation_year} onChange={(e) => setFormState({ ...formState, graduation_year: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--muted-fg)]">CGPA</label>
                  <input type="number" step="0.01" placeholder="e.g. 8.7" value={formState.cgpa} onChange={(e) => setFormState({ ...formState, cgpa: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--muted-fg)]">LinkedIn URL</label>
                  <input placeholder="https://linkedin.com/in/..." value={formState.linkedin_url} onChange={(e) => setFormState({ ...formState, linkedin_url: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--muted-fg)]">GitHub URL</label>
                  <input placeholder="https://github.com/..." value={formState.github_url} onChange={(e) => setFormState({ ...formState, github_url: e.target.value })} className="mt-1 h-9 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 text-sm" />
                </div>
              </div>
              <div className="mt-5 flex justify-end gap-2 border-t border-[var(--border)] pt-4">
                <Button variant="outline" size="sm" onClick={() => setEditModalOpen(false)}>Cancel</Button>
                <Button size="sm" disabled={saveAllDetailsMut.isPending} onClick={() => saveAllDetailsMut.mutate()}>
                  {saveAllDetailsMut.isPending ? "Saving..." : "Save & Apply to All"}
                </Button>
              </div>
            </Card>
          </div>
        )}

        {/* Quick Queue Selector */}
        {eligibleJobs.length > 0 && (
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--fg)]">Eligible Unapplied Jobs ({eligibleJobs.length})</h2>
              <button
                onClick={() => setSelected(selected.length === Math.min(eligibleJobs.length, 30) ? [] : eligibleJobs.slice(0, 30).map((j) => j.id))}
                className="text-xs font-medium text-[var(--primary)] hover:underline"
              >
                {selected.length === Math.min(eligibleJobs.length, 30) ? "Clear Selection" : "Select All (up to 30)"}
              </button>
            </div>
            <div className="grid max-h-52 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
              {eligibleJobs.map((j) => (
                <label
                  key={j.id}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-lg border p-2.5 text-xs transition-colors ${
                    selected.includes(j.id) ? "border-[var(--primary)] bg-[var(--primary-soft)]" : "border-[var(--border)] hover:bg-[var(--muted)]"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selected.includes(j.id)}
                    onChange={() => toggle(j.id)}
                    className="h-3.5 w-3.5 accent-[var(--primary)]"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-[var(--fg)]">{j.title}</p>
                    <p className="truncate text-[11px] text-[var(--muted-fg)]">
                      {j.company} · {j.employment_type.replace("_", " ")} ·{" "}
                      {formatCompensation(j.employment_type, j.salary_min, j.salary_max, j.salary_currency).label} ·{" "}
                      {Math.round(j.match_score)}%
                    </p>
                  </div>
                </label>
              ))}
            </div>
          </Card>
        )}

        {/* Batches List */}
        {batches?.length ? (
          <div className="space-y-4">
            {batches.map((b) => {
              const done = b.submitted_count + b.awaiting_action_count + b.failed_count + b.skipped_count;
              const pct = b.total_count > 0 ? Math.round((done / b.total_count) * 100) : 0;
              const firstAwaiting = b.items.find((i) => i.status === "awaiting_user_action");
              return (
                <Card key={b.id} className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--fg)]">Batch #{b.id.slice(0, 8)}</span>
                      <Badge tone={b.status === "completed" ? "success" : b.status === "paused" ? "warning" : "purple"}>
                        {b.status.toUpperCase()}
                      </Badge>
                      <span className="text-xs text-[var(--muted-fg)]">{new Date(b.created_at).toLocaleString()}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {firstAwaiting && (
                        <Button size="sm" onClick={() => openRunnerForItem(b.id, firstAwaiting)}>
                          <Zap className="h-3.5 w-3.5" /> Fill One-by-One ({b.awaiting_action_count})
                        </Button>
                      )}
                      <Button variant="outline" size="sm" onClick={() => actionMut.mutate({ id: b.id, action: "pause" })}>
                        <Pause className="h-3.5 w-3.5" /> Pause
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => actionMut.mutate({ id: b.id, action: "resume" })}>
                        <Play className="h-3.5 w-3.5" /> Resume
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => actionMut.mutate({ id: b.id, action: "retry-failed" })}>
                        <RotateCcw className="h-3.5 w-3.5" /> Retry Failed
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => actionMut.mutate({ id: b.id, action: "cancel" })} className="text-red-600">
                        <XCircle className="h-3.5 w-3.5" /> Cancel
                      </Button>
                    </div>
                  </div>

                  {/* Overall Progress Bar */}
                  <div className="mt-4">
                    <div className="mb-1 flex justify-between text-xs text-[var(--muted-fg)]">
                      <span>Overall Progress</span>
                      <span>{done} / {b.total_count} ({pct}%)</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--muted)]">
                      <div className="h-full rounded-full bg-[var(--primary)] transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  {/* KPI Breakdown */}
                  <div className="mt-4 grid grid-cols-2 gap-2.5 text-center sm:grid-cols-6">
                    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5"><p className="text-[11px] text-[var(--muted-fg)]">Selected</p><p className="text-base font-bold">{b.total_count}</p></div>
                    <div className="rounded-lg bg-emerald-500/10 p-2.5"><p className="text-[11px] text-emerald-700 dark:text-emerald-400">Submitted</p><p className="text-base font-bold">{b.submitted_count}</p></div>
                    <div className="rounded-lg bg-[var(--primary-soft)] p-2.5"><p className="text-[11px] text-[var(--primary)]">Awaiting Action</p><p className="text-base font-bold">{b.awaiting_action_count}</p></div>
                    <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5"><p className="text-[11px] text-[var(--muted-fg)]">Processing</p><p className="text-base font-bold">{b.processing_count}</p></div>
                    <div className="rounded-lg bg-red-500/10 p-2.5"><p className="text-[11px] text-red-600 dark:text-red-400">Failed</p><p className="text-base font-bold">{b.failed_count}</p></div>
                    <div className="rounded-lg bg-amber-500/10 p-2.5"><p className="text-[11px] text-amber-700 dark:text-amber-400">Skipped</p><p className="text-base font-bold">{b.skipped_count}</p></div>
                  </div>

                  {/* Per-Item Queue */}
                  {b.items?.length > 0 && (
                    <div className="mt-4 divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
                      {b.items.map((it, idx) => (
                        <div key={it.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-xs">
                          <div className="min-w-0 flex-1">
                            <span className="mr-2 font-mono text-[11px] text-[var(--muted-fg)]">#{idx + 1}</span>
                            <span className="font-medium text-[var(--fg)]">
                              {it.job_title || `Job ${it.job_id.slice(0, 8)}`}
                              {it.company ? <span className="font-normal text-[var(--muted-fg)]"> · {it.company}</span> : null}
                            </span>
                            {it.error_message && (
                              <p className="mt-0.5 pl-6 text-[11px] text-[var(--muted-fg)]">{it.error_message}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {it.status === "awaiting_user_action" && (
                              <Button variant="outline" size="sm" onClick={() => openRunnerForItem(b.id, it)}>
                                Review & Fill
                              </Button>
                            )}
                            <Badge
                              tone={
                                it.status === "submitted"
                                  ? "success"
                                  : it.status === "failed"
                                  ? "danger"
                                  : it.status === "skipped"
                                  ? "warning"
                                  : "purple"
                              }
                            >
                              {it.status === "awaiting_user_action" ? "Ready for Your Submit" : it.status.replace(/_/g, " ")}
                            </Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<Layers className="h-5 w-5" />}
            title="No bulk application batches yet"
            description="Select up to 30 eligible opportunities above or from Discover Jobs to process them asynchronously."
            action={
              <Link href="/jobs">
                <Button variant="outline" size="sm">Browse Discover Jobs</Button>
              </Link>
            }
          />
        )}
      </div>
    </AppShell>
  );
}
