import Link from "next/link";

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[var(--bg)] px-6 py-16 text-[var(--fg)]">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link href="/" className="text-xs font-medium text-[var(--primary)] hover:underline">
          ← Back to ApplyGenZ
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">Terms of Service</h1>
        <div className="space-y-4 text-sm leading-relaxed text-[var(--fg-secondary)]">
          <section>
            <h2 className="font-semibold text-[var(--fg)]">1. Candidate Accuracy</h2>
            <p className="mt-1">You are responsible for reviewing and validating AI-extracted resume details before submitting applications.</p>
          </section>
          <section>
            <h2 className="font-semibold text-[var(--fg)]">2. Authorized Integrations Only</h2>
            <p className="mt-1">Direct automated submission is performed only on platforms with authorized APIs. External and assisted jobs require your final confirmation on the target portal.</p>
          </section>
          <section>
            <h2 className="font-semibold text-[var(--fg)]">3. Acceptable Use</h2>
            <p className="mt-1">ApplyGenZ must not be used to submit fabricated credentials or bypass third-party platform security controls.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
