import Link from "next/link";
import { ArrowLeft, Briefcase, Sparkles } from "lucide-react";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[var(--surface)] px-4 py-16 text-center text-[var(--fg)]">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
        <Sparkles className="h-6 w-6" />
      </div>
      <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-[var(--primary)]">404 — Page not found</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-[var(--fg)]">We couldn&apos;t find that page</h1>
      <p className="mt-2 max-w-md text-sm text-[var(--muted-fg)]">
        The link may have moved or been removed. Head back to your dashboard or discover resume-matched jobs.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/dashboard"
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-[var(--primary)] px-4 text-sm font-medium text-[var(--primary-fg)] hover:bg-[var(--primary-hover)]"
        >
          <ArrowLeft className="h-4 w-4" /> Dashboard
        </Link>
        <Link
          href="/jobs"
          className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-4 text-sm font-medium text-[var(--fg)] hover:bg-[var(--muted)]"
        >
          <Briefcase className="h-4 w-4" /> Discover Jobs
        </Link>
      </div>
    </main>
  );
}
