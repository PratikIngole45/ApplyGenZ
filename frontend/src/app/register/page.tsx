"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, setTokens } from "@/lib/api";
import { Eye, EyeOff } from "lucide-react";

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await apiFetch<{ access_token: string; refresh_token: string }>("/auth/register", {
        method: "POST",
        body: JSON.stringify({ full_name: fullName, email, password }),
      });
      setTokens(res.access_token, res.refresh_token);
      router.push("/resumes");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 shadow-[var(--shadow-md)]">
        {/* Brand mark */}
        <div className="text-center mb-5">
          <Link href="/" className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[var(--fg)]">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--primary)] text-xs font-bold text-white">AG</span>
            ApplyGenZ
          </Link>
        </div>

        <h1 className="text-2xl font-bold text-[var(--fg)] mb-3">Create your ApplyGenZ account</h1>
        <p className="mb-6 text-sm text-[var(--muted-fg)]">Start by uploading your resume</p>

        {error && (
          <div className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-500 dark:text-red-400" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-[var(--fg-secondary)] mb-1.5">
              Full name
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={loading}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)]/50 px-3 py-2.5 text-sm transition-colors focus:border-[var(--primary)] focus:outline-none focus:ring-[var(--shadow-sm)]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--fg-secondary)] mb-1.5">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading}
              className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)]/50 px-3 py-2.5 text-sm transition-colors focus:border-[var(--primary)] focus:outline-none focus:ring-[var(--shadow-sm)]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--fg-secondary)] mb-1.5">
              Password (8+ characters)
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={loading}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)]/50 px-3 py-2.5 text-sm transition-colors focus:border-[var(--primary)] focus:outline-none focus:ring-[var(--shadow-sm)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted-fg)] hover:text-[var(--fg)] transition"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            disabled={loading}
            className="w-full rounded-lg bg-[var(--primary)] px-4 py-2.5 text-sm font-semibold text-[var(--primary-fg)] transition-all hover:bg-[var(--primary-hover)] disabled:opacity-50"
          >
            {loading ? "Creating account..." : "Get Started"}
          </button>
        </form>

        <p className="mt-5 text-center text-sm text-[var(--muted-fg)]">
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-[var(--primary)] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
