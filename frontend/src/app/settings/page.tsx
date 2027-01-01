"use client";

import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppShell } from "@/components/app-shell";
import { useToast } from "@/components/providers";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api";
import { ExternalLink, KeyRound, ShieldCheck, X } from "lucide-react";

interface JobSourceStatus {
  id?: string;
  key: string;
  name: string;
  base_url?: string | null;
  category?: string;
  status: string;
  discovery: string;
  apply_mode: string;
  access_needed?: string | null;
}

const TOP_15_KEYS = [
  "linkedin_jobs",
  "internshala",
  "indeed_india",
  "naukri",
  "wellfound",
  "cutshort",
  "unstop",
  "aicte_internship",
  "foundit",
  "freshersworld",
  "instahyre",
  "hirist",
  "remoteok_public",
  "weworkremotely",
  "yc_jobs",
];

export default function SettingsPage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: () =>
      apiFetch<{
        email: string;
        personal: { full_name?: string; phone?: string; location?: string };
        domains: { slug: string; name: string; is_primary: boolean }[];
        preferences: { excluded_industries?: string[] };
      }>("/profile"),
  });
  const { data: sources } = useQuery({
    queryKey: ["job-sources"],
    queryFn: () => apiFetch<JobSourceStatus[]>("/jobs/sources"),
  });

  const [fullName, setFullName] = useState("");
  const [location, setLocation] = useState("");
  const [primaryDomain, setPrimaryDomain] = useState("cs_it");
  const [excludedIndustries, setExcludedIndustries] = useState("");
  const [sourceCat, setSourceCat] = useState("all");
  const [connectSource, setConnectSource] = useState<JobSourceStatus | null>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (profile) {
      setFullName(profile.personal?.full_name || "");
      setLocation(profile.personal?.location || "");
      const prim = profile.domains?.find((d) => d.is_primary);
      if (prim) setPrimaryDomain(prim.slug);
      setExcludedIndustries((profile.preferences?.excluded_industries || []).join(", "));
    }
  }, [profile]);

  const saveMut = useMutation({
    mutationFn: async () => {
      await apiFetch("/profile", {
        method: "PUT",
        body: JSON.stringify({ full_name: fullName, location, is_validated: true }),
      });
      await apiFetch("/profile/domains", {
        method: "PUT",
        body: JSON.stringify([{ slug: primaryDomain, is_primary: true }]),
      });
      await apiFetch("/profile/preferences", {
        method: "PUT",
        body: JSON.stringify({
          excluded_industries: excludedIndustries
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["profile"] });
      qc.invalidateQueries({ queryKey: ["jobs-feed"] });
      setMsg("Profile, domain & preferences saved. Job feed refreshed.");
      toast({ title: "Preferences saved", description: "Your job feed has been refreshed.", tone: "success" });
    },
    onError: (err: Error) => {
      setMsg(err.message);
      toast({ title: "Save failed", description: err.message, tone: "error" });
    },
  });

  const exportData = async () => {
    const data = await apiFetch<Record<string, unknown>>("/profile/export");
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "applygenz-profile-export.json";
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "Profile data exported", description: "Downloaded applygenz-profile-export.json", tone: "success" });
  };

  return (
    <AppShell>
      <div className="max-w-2xl space-y-6">
        <h1 className="text-2xl font-bold">Profile & Settings</h1>
        {msg && <div className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-600">{msg}</div>}
        <div className="space-y-4 rounded-xl border border-[var(--border)] p-6">
          <div>
            <label className="block text-sm font-medium">Email</label>
            <input disabled value={profile?.email || ""} className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--muted)]/50 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium">Full Name</label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium">Location</label>
            <input value={location} onChange={(e) => setLocation(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium">Primary Career Domain</label>
            <select
              value={primaryDomain}
              onChange={(e) => setPrimaryDomain(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm"
            >
              <option value="cs_it">Information Technology / Computer Science</option>
              <option value="mechanical">Mechanical Engineering</option>
              <option value="civil">Civil Engineering</option>
              <option value="electrical_electronics">Electrical & Electronics Engineering</option>
              <option value="business_management">Business & Management</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium">Excluded Industries (comma-separated)</label>
            <input
              placeholder="e.g. Gambling, Tobacco"
              value={excludedIndustries}
              onChange={(e) => setExcludedIndustries(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-3 pt-2">
            <button onClick={() => saveMut.mutate()} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700">
              Save, Validate & Refresh Feed
            </button>
            <button onClick={exportData} className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium hover:bg-[var(--muted)]">
              Export My Data (JSON)
            </button>
          </div>
        </div>

        <Card className="p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--fg)]">Universal Job Source Registry ({sources?.length ?? 0} Sources)</h2>
              <p className="mt-1 text-xs text-[var(--muted-fg)]">
                Live ACTIVE feeds sync automatically. Next are the <strong>Top 15 most visited portals</strong> (first <strong>10</strong> are essential for Indian jobs &amp; internships).
              </p>
            </div>
            <select
              value={sourceCat}
              onChange={(e) => setSourceCat(e.target.value)}
              className="h-8 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs"
            >
              <option value="all">All Categories</option>
              <option value="remote_platform">Remote Platforms</option>
              <option value="indian_portal">Indian Portals</option>
              <option value="internship_student">Internships & Students</option>
              <option value="it_startup">IT & Startups</option>
              <option value="company_career">Company Career Pages</option>
              <option value="community">Communities</option>
            </select>
          </div>
          <div className="mt-4 max-h-96 divide-y divide-[var(--border)] overflow-y-auto pr-1">
            {(sources || [])
              .filter((s) => sourceCat === "all" || s.category === sourceCat)
              .slice()
              .sort((a, b) => {
                const aActive = a.status === "fetching_jobs" || a.status === "connected" ? 0 : 1;
                const bActive = b.status === "fetching_jobs" || b.status === "connected" ? 0 : 1;
                if (aActive !== bActive) return aActive - bActive;
                const aIdx = TOP_15_KEYS.indexOf(a.key);
                const bIdx = TOP_15_KEYS.indexOf(b.key);
                const aRank = aIdx === -1 ? 999 : aIdx;
                const bRank = bIdx === -1 ? 999 : bIdx;
                if (aRank !== bRank) return aRank - bRank;
                return a.name.localeCompare(b.name);
              })
              .map((s) => {
                const topIdx = TOP_15_KEYS.indexOf(s.key);
                return (
                  <div key={s.key} className="flex flex-wrap items-center justify-between gap-2 py-3 text-xs">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-semibold text-[var(--fg)]">
                          {s.base_url ? (
                            <a href={s.base_url} target="_blank" rel="noreferrer" className="hover:text-[var(--primary)] hover:underline">
                              {s.name}
                            </a>
                          ) : (
                            s.name
                          )}
                        </p>
                        {topIdx >= 0 && topIdx < 10 && <Badge tone="purple">TOP 10 PRIORITY</Badge>}
                        {topIdx >= 10 && topIdx < 15 && <Badge tone="neutral">TOP 15</Badge>}
                      </div>
                      <p className="text-[var(--muted-fg)]">
                        {s.discovery} · Apply Mode: {s.apply_mode}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={s.status === "fetching_jobs" || s.status === "connected" ? "success" : "neutral"}>
                        {s.status === "fetching_jobs" || s.status === "connected" ? "ACTIVE" : "EXTERNAL"}
                      </Badge>
                      <Button variant="outline" size="sm" onClick={() => setConnectSource(s)}>
                        How to Use
                      </Button>
                    </div>
                  </div>
                );
              })}
          </div>
        </Card>

        {connectSource && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <Card className="max-h-[90dvh] w-full max-w-lg overflow-y-auto p-6 text-start shadow-xl">
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[var(--primary)]" />
                  <h3 className="text-base font-bold text-[var(--fg)]">How to Apply on {connectSource.name}</h3>
                </div>
                <button
                  onClick={() => setConnectSource(null)}
                  aria-label="Close source instructions"
                  className="rounded-lg p-1.5 hover:bg-[var(--muted)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-4 space-y-3 text-xs leading-relaxed text-[var(--fg-secondary)]">
                <p>
                  <strong>Status:</strong> {connectSource.status === "fetching_jobs" || connectSource.status === "connected" ? "Active & Syncing" : "External Portal (Assisted Handoff)"}
                </p>
                <ol className="list-decimal space-y-1.5 ps-4">
                  <li>Keep your resume uploaded and profile validated in <strong>Resume Manager</strong>.</li>
                  <li>Click <strong>Open {connectSource.name}</strong> below to browse or complete your application on their official site.</li>
                  <li>If you&apos;ve loaded the optional <strong>ApplyGenZ Extension</strong> in Chrome (<code className="rounded bg-[var(--muted)] px-1">chrome://extensions</code>), click it to auto-fill form fields; otherwise copy your mapped details from <strong>Auto Apply</strong>.</li>
                </ol>
                <div className="flex items-center gap-2 pt-2 text-[11px] text-[var(--muted-fg)]">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>Your third-party passwords are never requested or stored.</span>
                </div>
              </div>
              <div className="mt-5 flex justify-end gap-2 border-t border-[var(--border)] pt-4">
                {connectSource.base_url && (
                  <a href={connectSource.base_url} target="_blank" rel="noreferrer">
                    <Button variant="outline" size="sm">
                      Open {connectSource.name} <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                  </a>
                )}
                <Button size="sm" onClick={() => setConnectSource(null)}>Got It</Button>
              </div>
            </Card>
          </div>
        )}
      </div>
    </AppShell>
  );
}
