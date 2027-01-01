"use client";

import React from "react";
import Link from "next/link";
import { Badge, Button, Card } from "@/components/ui/primitives";
import {
  ArrowRight,
  Bookmark,
  Building2,
  Calendar,
  ExternalLink,
  IndianRupee,
  MapPin,
  Sparkles,
  Zap,
} from "lucide-react";
import { ScoreRing } from "./score-ring";

/* ======== MODE METADATA ======== */
const MODE_META: Record<string, { label: string; tone: "success" | "purple" | "warning" }> = {
  direct: { label: "Direct Apply", tone: "success" },
  assisted: { label: "Assisted Apply", tone: "purple" },
  external: { label: "External Apply", tone: "warning" },
};

/* ======== UTIL: formatComp ======== */
export function formatCompensation(
  employmentType: string,
  min?: number | null,
  max?: number | null,
  currency = "INR",
  description = ""
): { label: string; isUnpaid: boolean } {
  const descLower = description.toLowerCase();
  if ((min === 0 && (max === 0 || max == null)) || descLower.includes("unpaid")) {
    return { label: "Unpaid", isUnpaid: true };
  }
  const prefix = employmentType === "internship" ? "Stipend" : "CTC";
  if (!min && !max) {
    return { label: `${prefix}: Not disclosed`, isUnpaid: false };
  }
  const fmt = (n: number) =>
    currency === "INR"
      ? n >= 100000
        ? `${(n / 100000).toFixed(1)}L`
        : n >= 1000
        ? `${Math.round(n / 1000)}k`
        : String(n)
      : n >= 1000
      ? `${Math.round(n / 1000)}k`
      : String(n);
  const sym = currency === "INR" ? "₹" : "$";
  const range = min && max ? `${sym}${fmt(min)}–${fmt(max)}` : `${sym}${fmt(min || max || 0)}`;
  return { label: `${prefix}: ${range}`, isUnpaid: false };
}

/* ======== JOB CARD COMPONENT ======== */
export function JobCard({
  job,
  selected,
  onToggleSelect,
  onApply,
  onSave,
}: {
  job: JobFeedItem;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  onApply?: (job: JobFeedItem) => void;
  onSave?: (id: string) => void;
}) {
  const mode = MODE_META[job.application_method] || MODE_META.assisted;
  const comp = formatCompensation(job.employment_type, job.salary_min, job.salary_max, job.salary_currency, job.explanation || "");
  const postedLabel = job.posted_at ? new Date(job.posted_at).toLocaleDateString() : "Recent";
  const isSaved = !!job.is_saved || false;

  return (
    <Card
      className="p-5 transition-[border-color,box-shadow] duration-150 hover:border-[var(--border-strong)] hover:shadow-[var(--shadow-md)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {onToggleSelect && (
              <input
                type="checkbox"
                checked={!!selected}
                onChange={() => onToggleSelect(job.id)}
                aria-label={`Select ${job.title}`}
                className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--primary)] cursor-pointer"
              />
            )}
            <Link
              href={`/jobs/${job.id}`}
              className="text-base font-semibold text-[var(--fg)] hover:text-[var(--primary)]"
            >
              {job.title}
            </Link>
            <Badge tone={mode.tone} className="text-xs font-semibold">
              {mode.label}
            </Badge>
          </div>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--muted-fg)]">
            <span className="inline-flex items-center gap-1 font-medium text-[var(--fg-secondary)]">
              <Building2 className="h-3.5 w-3.5" /> {job.company}
            </span>
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" /> {job.location} ({job.work_mode})
            </span>
            <Badge tone="neutral" className="capitalize">
              {job.employment_type.replace("_", " ")}
            </Badge>
            <Badge tone={comp.isUnpaid ? "warning" : "neutral"}>
              {comp.label}
            </Badge>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" /> {postedLabel}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 rounded-lg border border-purple-200 bg-[var(--primary-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--primary)] dark:border-purple-800/50">
          <Sparkles className="h-3.5 w-3.5" />
          <ScoreRing score={job.match_score} />
        </div>
      </div>

      {job.explanation && (
        <p className="mt-3 text-xs leading-relaxed text-[var(--muted-fg)]">{job.explanation}</p>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5">
        {job.matching_skills.slice(0, 6).map((s) => (
          <Badge key={s} tone="success">
            ✓ {s}
          </Badge>
        ))}
        {job.missing_skills.slice(0, 3).map((s) => (
          <Badge key={s} tone="neutral">
            + {s}
          </Badge>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
        <span className="text-[11px] text-[var(--muted-fg)]">Source: {job.source_name}</span>
        <div className="flex items-center gap-2">
          {onSave && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onSave(job.id)}
              className={isSaved ? "text-[var(--primary)]" : ""}
              aria-label={isSaved ? "Unsave job" : "Save job"}
            >
              {isSaved ? (
                <Bookmark className="h-3.5 w-3.5" />
              ) : (
                <Bookmark className="h-3.5 w-3.5 opacity-70" />
              )}
              {isSaved ? "Saved" : "Save"}
            </Button>
          )}
          <Link href={`/jobs/${job.id}`}>
            <Button variant="outline" size="sm">
              Details <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </Link>
          {onApply && (
            <Button size="sm" onClick={() => onApply(job)}>
              <Zap className="h-3.5 w-3.5" /> Apply
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

/* ======== JOB FEED ITEM INTERFACE ======== */
export interface JobFeedItem {
  id: string;
  title: string;
  company: string;
  location: string;
  work_mode: string;
  employment_type: string;
  salary_min?: number | null;
  salary_max?: number | null;
  salary_currency?: string;
  application_method: "direct" | "assisted" | "external";
  original_url: string;
  source_name: string;
  posted_at?: string | null;
  match_score: number;
  matching_skills: string[];
  missing_skills: string[];
  explanation?: string;
  is_saved: boolean;
}