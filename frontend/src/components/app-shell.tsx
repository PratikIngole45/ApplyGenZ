"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Bell,
  Bot,
  Briefcase,
  CheckSquare,
  FileText,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sun,
  Upload,
  X,
  Zap,
} from "lucide-react";
import { useTheme } from "@/components/providers";
import { apiFetch, clearTokens, getToken } from "@/lib/api";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/jobs", label: "Discover Jobs", icon: Briefcase },
  { href: "/jobs/recommended", label: "Recommended Jobs", icon: Sparkles },
  { href: "/auto-apply", label: "Auto Apply", icon: Zap },
  { href: "/bulk-apply", label: "Bulk Apply", icon: Layers },
  { href: "/applications", label: "My Applications", icon: CheckSquare },
  { href: "/resumes", label: "Resume Manager", icon: FileText },
  { href: "/assistant", label: "AI Career Assistant", icon: Bot },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/settings", label: "Profile & Settings", icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { dark, toggle } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [hasToken, setHasToken] = useState(false);
  const [headerQuery, setHeaderQuery] = useState("");
  const [showGuide, setShowGuide] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setCmdOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const tok = getToken();
    if (!tok) {
      router.replace("/login");
    } else {
      setHasToken(true);
      if (!localStorage.getItem("applygenz_autoapply_guide_seen")) {
        setShowGuide(true);
      }
    }
  }, [router]);

  const dismissGuide = () => {
    localStorage.setItem("applygenz_autoapply_guide_seen", "1");
    setShowGuide(false);
  };

  const { data: me } = useQuery({
    queryKey: ["auth-me"],
    queryFn: () => apiFetch<{ email: string; full_name?: string; role: string }>("/auth/me"),
    enabled: hasToken,
    retry: false,
  });

  const { data: profile } = useQuery({
    queryKey: ["profile-header"],
    queryFn: () => apiFetch<{ domains: { name: string; is_primary: boolean }[] }>("/profile"),
    enabled: hasToken,
    retry: false,
  });

  const { data: notifs } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => apiFetch<{ id: string; is_read: boolean }[]>("/notifications"),
    enabled: hasToken,
    retry: false,
  });

  const handleLogout = () => {
    clearTokens();
    router.push("/login");
  };

  const handleHeaderSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (headerQuery.trim()) {
      router.push(`/jobs?q=${encodeURIComponent(headerQuery.trim())}`);
    } else {
      router.push("/jobs");
    }
  };

  const initials = (me?.full_name || me?.email || "AG").slice(0, 2).toUpperCase();
  const activeItem = NAV_ITEMS.find((i) => pathname === i.href || (i.href !== "/jobs" && pathname.startsWith(i.href + "/")));
  const pageTitle = activeItem?.label || "ApplyGenZ";
  const primaryDomain = profile?.domains?.find((d) => d.is_primary)?.name;
  const unreadCount = (notifs || []).filter((n) => !n.is_read).length;

  return (
    <div className="min-h-screen bg-[var(--surface)] text-[var(--fg)]">
      {/* Static Desktop Sidebar + Mobile Drawer */}
      <aside
        className={`${
          mobileOpen ? "fixed inset-y-0 left-0 z-50 flex" : "hidden"
        } w-64 shrink-0 flex-col justify-between border-r border-[var(--border)] bg-[var(--bg)] p-3 md:fixed md:inset-y-0 md:left-0 md:z-40 md:flex`}
      >
        <div>
          <div className="mb-5 flex items-center justify-between px-2 pt-1">
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--primary)] text-xs font-bold text-white shadow-sm">
                AG
              </span>
              <span className="text-base font-bold tracking-tight text-[var(--fg)]">ApplyGenZ</span>
            </Link>
            <button
              onClick={() => setMobileOpen(false)}
              className="rounded-md p-1 text-[var(--muted-fg)] hover:bg-[var(--muted)] md:hidden"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <nav className="space-y-0.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || (item.href !== "/jobs" && pathname.startsWith(item.href + "/"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[var(--primary-soft)] text-[var(--primary)]"
                      : "text-[var(--muted-fg)] hover:bg-[var(--muted)] hover:text-[var(--fg)]"
                  }`}
                >
                  {active && <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-[var(--primary)]" />}
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-1.5 border-t border-[var(--border)] pt-3 pb-2">
          {me && (
            <Link href="/settings" className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-[var(--muted)]">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--primary-soft)] text-xs font-semibold text-[var(--primary)]">
                {initials}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-[var(--fg)]">{me.full_name || "Candidate"}</p>
                <p className="truncate text-[11px] text-[var(--muted-fg)]">{me.email}</p>
              </div>
            </Link>
          )}

          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area with Sticky Top Header */}
      <div className="flex min-h-screen flex-col md:pl-64">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-[var(--border)] bg-[var(--bg)]/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg p-1.5 text-[var(--muted-fg)] hover:bg-[var(--muted)] md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-semibold text-[var(--fg)]">{pageTitle}</span>
            {primaryDomain && (
              <span className="hidden rounded-md border border-purple-200 bg-[var(--primary-soft)] px-2 py-0.5 text-[11px] font-medium text-[var(--primary)] dark:border-purple-800/50 sm:inline-flex">
                {primaryDomain}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <form onSubmit={handleHeaderSearch} className="relative hidden sm:block">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--muted-fg)]" />
              <input
                value={headerQuery}
                onChange={(e) => setHeaderQuery(e.target.value)}
                placeholder="Search relevant jobs..."
                className="h-8 w-52 rounded-lg border border-[var(--border)] bg-[var(--surface)] pl-8 pr-3 text-xs focus:border-[var(--primary)] focus:outline-none lg:w-64"
              />
            </form>

            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              aria-label="Open command palette"
              className="hidden items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--muted-fg)] hover:bg-[var(--muted)] hover:text-[var(--fg)] md:inline-flex"
            >
              <span>Quick jump</span>
              <kbd className="rounded border border-[var(--border)] bg-[var(--card)] px-1.5 py-0.5 text-[10px] font-semibold">
                Ctrl K
              </kbd>
            </button>

            <Link
              href="/resumes"
              className="hidden items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1.5 text-xs font-medium text-[var(--fg)] hover:bg-[var(--muted)] lg:inline-flex"
            >
              <Upload className="h-3.5 w-3.5 text-[var(--primary)]" />
              Resume
            </Link>

            <Link
              href="/notifications"
              title="Notifications"
              className="relative rounded-lg border border-[var(--border)] bg-[var(--card)] p-1.5 text-[var(--muted-fg)] hover:bg-[var(--muted)] hover:text-[var(--fg)]"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--primary)] px-1 text-[10px] font-bold text-white">
                  {unreadCount}
                </span>
              )}
            </Link>

            <button
              onClick={toggle}
              title={dark ? "Switch to Light Mode" : "Switch to Dark Mode"}
              className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-1.5 text-[var(--muted-fg)] hover:bg-[var(--muted)] hover:text-[var(--fg)]"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {me && (
              <Link
                href="/settings"
                title={me.email}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--primary)] text-xs font-semibold text-white shadow-sm"
              >
                {initials}
              </Link>
            )}
          </div>
        </header>

        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--card)] p-6 text-start shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--primary)] text-xs font-bold text-white">
                  AG
                </span>
                <h2 className="text-base font-bold text-[var(--fg)]">How Auto-Apply Works</h2>
              </div>
              <button onClick={dismissGuide} aria-label="Close guide" className="rounded-lg p-1.5 hover:bg-[var(--muted)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-4 list-decimal space-y-2.5 ps-4 text-xs leading-relaxed text-[var(--fg-secondary)]">
              <li>
                <strong>Upload &amp; Validate Resume:</strong> Go to <strong>Resume Manager</strong> so ApplyGenZ extracts your skills and shows only jobs relevant to your domain.
              </li>
              <li>
                <strong>Auto-Apply &amp; Bulk Apply (Up to 30):</strong> Supported direct roles submit automatically. For external sites (LinkedIn, Internshala, Wellfound, company pages), ApplyGenZ prepares your details and opens the verified job link so you can apply manually.
              </li>
              <li>
                <strong>1-Click Form Fill:</strong> Review your mapped profile fields in <strong>Auto Apply</strong> / <strong>Bulk Apply</strong> (or load the optional Chrome extension from <code className="rounded bg-[var(--muted)] px-1">extension/</code>) before clicking Submit on external sites.
              </li>
            </ol>
            <div className="mt-5 flex justify-end gap-2 border-t border-[var(--border)] pt-4">
              <Link
                href="/resumes"
                onClick={dismissGuide}
                className="rounded-lg border border-[var(--border)] px-3.5 py-2 text-xs font-medium text-[var(--fg)] hover:bg-[var(--muted)]"
              >
                Upload Resume
              </Link>
              <button
                onClick={dismissGuide}
                className="rounded-lg bg-[var(--primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--primary-hover)]"
              >
                Got It, Let&apos;s Start
              </button>
            </div>
          </div>
        </div>
      )}

      {cmdOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-20"
          onClick={() => setCmdOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[80dvh] w-full max-w-md overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--card)] shadow-xl"
          >
            <div className="flex items-center gap-2 border-b border-[var(--border)] px-3.5 py-2.5">
              <Search className="h-4 w-4 text-[var(--muted-fg)]" />
              <input
                autoFocus
                value={cmdQuery}
                onChange={(e) => setCmdQuery(e.target.value)}
                placeholder="Jump to page..."
                className="w-full bg-transparent text-sm text-[var(--fg)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCmdOpen(false)}
                aria-label="Close command palette"
                className="rounded p-1 text-[var(--muted-fg)] hover:bg-[var(--muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto p-1.5">
              {NAV_ITEMS.filter((item) => item.label.toLowerCase().includes(cmdQuery.toLowerCase())).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.href}
                    type="button"
                    onClick={() => {
                      setCmdOpen(false);
                      setCmdQuery("");
                      router.push(item.href);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-start text-sm text-[var(--fg)] hover:bg-[var(--muted)]"
                  >
                    <Icon className="h-4 w-4 text-[var(--primary)]" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
