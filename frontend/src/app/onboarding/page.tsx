"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Upload, CheckCircle2 } from "lucide-react";
import { apiFetch } from "@/lib/api";

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [domainName, setDomainName] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);

  const handleUpload = async (file: File) => {
    setError("");
    setUploadedFile(file);
    const fd = new FormData();
    fd.append("file", file);
    fd.append("title", file.name);
    fd.append("set_as_primary", "true");
    try {
      const res = await apiFetch<{
        versions: {
          parsed_json?: {
            classification?: { primary_domain_name?: string };
            skills?: { name: string }[];
          };
        }[];
      }>("/resumes/upload", { method: "POST", body: fd });
      const parsed = res.versions[0]?.parsed_json;
      setDomainName(parsed?.classification?.primary_domain_name || "Computer Science / IT");
      setSkills((parsed?.skills || []).map((s) => s.name));
      setStep(2);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Upload failed");
    }
  };

  const confirmAndContinue = async () => {
    await apiFetch("/profile", { method: "PUT", body: JSON.stringify({ is_validated: true }) });
    router.push("/dashboard");
  };

  /* Helper: rounded-file input button styling */
  const uploadBtnClass = "cursor-pointer select-none rounded-xl border-2 border-dashed border-[var(--border)] bg-[var(--muted)]/40 p-12 hover:bg-[var(--muted)]/60 transition-colors";

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4 py-10">
      <div className="w-full max-w-xl rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 shadow-[var(--shadow-md)]">
        {/* Brand mark */}
        <div className="text-center mb-5">
          <Link href="/" className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[var(--fg)]">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--primary)] text-xs font-bold text-white">AG</span>
            ApplyGenZ
          </Link>
        </div>

        <h1 className="text-2xl font-bold text-[var(--fg)] mb-2">
          {step === 1 ? "Resume-First Onboarding" : "Validate your AI-detected profile"}
        </h1>
        <p className="mt-1 text-sm text-[var(--muted-fg)]">
          Step {step} of 2 — {step === 1 ? "Upload your primary resume" : "Validate your AI-detected profile"}
        </p>

        {error && (
          <div className="mt-3 rounded-lg bg-red-500/10 p-3 text-sm text-red-400 dark:text-red-400" role="alert">
            {error}
          </div>
        )}

        {/* Step 1: Upload */}
        {step === 1 ? (
          <div className="mt-8 p-6 rounded-xl border border-dashed border-[var(--border)] bg-[var(--muted)]/50 text-center">
            <Upload className="h-10 w-10 mx-auto mb-4 text-indigo-600" />
            <p className="mb-2 text-sm font-medium">Click to upload PDF or DOCX (max 10 MB)</p>
            <input
              type="file"
              accept=".pdf,.docx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  // File size check
                  if (f.size > 10 * 1024 * 1024) {
                    setError("File size must be under 10 MB");
                  } else {
                    handleUpload(f);
                  }
                }
              }}
            />
            <label className={uploadBtnClass} htmlFor="resume-file">
              <span>Select resume file</span>
            </label>
          </div>
        ) : (
          /* Step 2: Validate */
          <div className="mt-8">
            <div className="rounded-xl bg-indigo-500/10 p-4 mb-5">
              <p className="text-xs text-[var(--muted-fg)]">Detected primary domain</p>
              <p className="text-lg font-semibold text-indigo-600">{domainName}</p>
            </div>

            <div>
              <p className="text-sm font-medium">Extracted skills ({skills.length})</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {skills.map((s) => (
                  <span key={s} className="rounded-md bg-[var(--muted)] px-2.5 py-1 text-xs">
                    {s}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-3">
              {!domainName && (
                <p className="text-xs text-[var(--muted-fg)]">We couldn't detect a primary domain. Please verify your resume format.</p>
              )}

              <button
                onClick={confirmAndContinue}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 transition-colors"
                disabled={skills.length === 0}
              >
                <CheckCircle2 className="h-4 w-4" />
                {step === 2 ? "Confirm & Go to Dashboard" : "Confirm & Go to Feed"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}