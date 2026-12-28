import Link from "next/link";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[var(--bg)] px-6 py-16 text-[var(--fg)]">
      <div className="mx-auto max-w-3xl space-y-6">
        <Link href="/" className="text-xs font-medium text-[var(--primary)] hover:underline">
          ← Back to ApplyGenZ
        </Link>
        <h1 className="text-3xl font-bold tracking-tight">Privacy Policy</h1>
        <p className="text-sm leading-relaxed text-[var(--muted-fg)]">
          ApplyGenZ processes your resume, contact details, and career preferences strictly to classify your domain,
          filter relevant job opportunities, and prepare user-authorized applications—aligned with India&apos;s Digital Personal Data Protection (DPDP) Act.
        </p>
        <div className="space-y-4 text-sm leading-relaxed text-[var(--fg-secondary)]">
          <section>
            <h2 className="font-semibold text-[var(--fg)]">1. Data We Collect</h2>
            <p className="mt-1">Account email, password hash, uploaded PDF/DOCX resumes, extracted profile fields you validate, and application tracking records.</p>
          </section>
          <section>
            <h2 className="font-semibold text-[var(--fg)]">2. No Third-Party Password Storage</h2>
            <p className="mt-1">ApplyGenZ never asks for or stores your external job portal passwords, and never bypasses CAPTCHAs or OTP gates.</p>
          </section>
          <section>
            <h2 className="font-semibold text-[var(--fg)]">3. Your Rights (Export &amp; Erasure)</h2>
            <p className="mt-1">You can export all your data in JSON format or delete your account and stored resumes at any time from Profile &amp; Settings.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
