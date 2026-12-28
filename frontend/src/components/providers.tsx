"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

const ThemeContext = createContext<{ dark: boolean; toggle: () => void }>({
  dark: false,
  toggle: () => {},
});

export function useTheme() {
  return useContext(ThemeContext);
}

export type ToastTone = "success" | "error" | "info" | "warning";

interface ToastItem {
  id: number;
  title: string;
  description?: string;
  tone: ToastTone;
}

const ToastContext = createContext<{
  toast: (opts: { title: string; description?: string; tone?: ToastTone }) => void;
}>({
  toast: () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  const [dark, setDark] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    const saved = localStorage.getItem("applygenz_theme");
    if (saved === "dark") {
      setDark(true);
      document.documentElement.classList.add("dark");
    }
  }, []);

  const toggle = () => {
    setDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      localStorage.setItem("applygenz_theme", next ? "dark" : "light");
      return next;
    });
  };

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    ({ title, description, tone = "info" }: { title: string; description?: string; tone?: ToastTone }) => {
      const id = Date.now() + Math.floor(Math.random() * 1000);
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3800);
    },
    []
  );

  const toneStyles: Record<ToastTone, { border: string; icon: React.ReactNode }> = {
    success: {
      border: "border-emerald-200 dark:border-emerald-500/30",
      icon: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />,
    },
    error: {
      border: "border-red-200 dark:border-red-500/30",
      icon: <AlertCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />,
    },
    warning: {
      border: "border-amber-200 dark:border-amber-500/30",
      icon: <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />,
    },
    info: {
      border: "border-purple-200 dark:border-purple-500/30",
      icon: <Info className="h-4 w-4 shrink-0 text-[var(--primary)]" />,
    },
  };

  return (
    <ThemeContext.Provider value={{ dark, toggle }}>
      <ToastContext.Provider value={{ toast }}>
        <QueryClientProvider client={queryClient}>
          {children}
          {toasts.length > 0 && (
            <div
              aria-live="polite"
              className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 sm:bottom-6 sm:right-6"
            >
              {toasts.map((item) => {
                const style = toneStyles[item.tone];
                return (
                  <div
                    key={item.id}
                    role="status"
                    className={`pointer-events-auto flex items-start gap-3 rounded-xl border bg-[var(--card)] p-3.5 shadow-lg transition-all ${style.border}`}
                  >
                    <div className="mt-0.5">{style.icon}</div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-[var(--fg)]">{item.title}</p>
                      {item.description && (
                        <p className="mt-0.5 text-xs text-[var(--muted-fg)]">{item.description}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => dismiss(item.id)}
                      aria-label="Dismiss notification"
                      className="cursor-pointer rounded-md p-1 text-[var(--muted-fg)] hover:bg-[var(--muted)] hover:text-[var(--fg)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </QueryClientProvider>
      </ToastContext.Provider>
    </ThemeContext.Provider>
  );
}
