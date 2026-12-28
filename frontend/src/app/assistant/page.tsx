"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Bot, ExternalLink, Send, Sparkles } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/api";

interface SuggestedJob {
  id: string;
  title: string;
  company: string;
  work_mode: string;
  employment_type: string;
  match_score: number;
}

const SUGGESTED_PROMPTS = [
  "Find remote Python internships matching my resume",
  "Find AI/ML jobs matching my skills",
  "Show full-time software developer roles",
];

export default function AssistantPage() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<{ role: "user" | "assistant"; text: string; jobs?: SuggestedJob[] }[]>([]);

  const { data: profile } = useQuery({
    queryKey: ["profile"],
    queryFn: () =>
      apiFetch<{
        domains: { name: string; is_primary: boolean }[];
        skills: { name: string }[];
      }>("/profile"),
  });

  const chatMut = useMutation({
    mutationFn: (message: string) =>
      apiFetch<{ reply: string; suggested_jobs: SuggestedJob[] }>("/assistant/chat", {
        method: "POST",
        body: JSON.stringify({ message }),
      }),
    onSuccess: (res) => {
      setMessages((prev) => [...prev, { role: "assistant", text: res.reply, jobs: res.suggested_jobs }]);
    },
  });

  const sendMessage = (text: string) => {
    if (!text.trim()) return;
    setMessages((prev) => [...prev, { role: "user", text: text.trim() }]);
    setInput("");
    chatMut.mutate(text.trim());
  };

  const primaryDomain = profile?.domains?.find((d) => d.is_primary)?.name || "Resume not classified";

  return (
    <AppShell>
      <div className="mx-auto flex h-[calc(100vh-5.5rem)] max-w-4xl flex-col space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[var(--fg)]">AI Career Assistant</h1>
            <p className="text-xs text-[var(--muted-fg)]">Stage-1 relevance-aware job discovery, skill gap analysis & interview prep</p>
          </div>
          <Badge tone="purple">
            <Sparkles className="h-3.5 w-3.5" /> Context: {primaryDomain}
          </Badge>
        </div>

        <Card className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto p-5">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
                  <Bot className="h-5 w-5" />
                </div>
                <p className="mt-3 text-sm font-semibold text-[var(--fg)]">Ask anything about your career matches</p>
                <p className="mt-1 text-xs text-[var(--muted-fg)]">
                  Active skills: {(profile?.skills || []).slice(0, 5).map((s) => s.name).join(", ") || "Upload a resume first"}
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-2">
                  {SUGGESTED_PROMPTS.map((p) => (
                    <button
                      key={p}
                      onClick={() => sendMessage(p)}
                      className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs text-[var(--fg-secondary)] hover:border-[var(--primary)] hover:text-[var(--primary)]"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m, i) => (
                <div key={i} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
                  <div
                    className={`max-w-xl rounded-xl px-4 py-2.5 text-sm ${
                      m.role === "user"
                        ? "bg-[var(--primary)] text-white"
                        : "border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]"
                    }`}
                  >
                    {m.text}
                  </div>
                  {m.jobs && m.jobs.length > 0 && (
                    <div className="mt-2 grid w-full max-w-xl gap-2">
                      {m.jobs.map((j) => (
                        <Link
                          key={j.id}
                          href={`/jobs/${j.id}`}
                          className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs hover:border-[var(--primary)]"
                        >
                          <div>
                            <p className="font-semibold text-[var(--fg)]">{j.title}</p>
                            <p className="text-[var(--muted-fg)]">{j.company} · {j.work_mode}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge tone="purple">{Math.round(j.match_score)}%</Badge>
                            <ExternalLink className="h-3.5 w-3.5 text-[var(--muted-fg)]" />
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex gap-2 border-t border-[var(--border)] bg-[var(--surface)] p-3"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about matching jobs, missing skills, or interview prep..."
              className="h-10 flex-1 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3.5 text-sm focus:border-[var(--primary)] focus:outline-none"
            />
            <Button type="submit" disabled={chatMut.isPending} size="lg">
              <Send className="h-4 w-4" /> Send
            </Button>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
