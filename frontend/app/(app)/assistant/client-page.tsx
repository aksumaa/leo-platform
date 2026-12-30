"use client";

import { UsageHint } from "@/components/coins/usage";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/field";
import { ApiError, apiFetch, type RetryAction, inlineError } from "@/lib/client";

interface Source {
  type: string;
  id: string;
  title: string;
  snippet: string;
  href: string;
}

interface Message {
  id: string;
  role: string;
  content: string;
  kind?: string;
  sources?: Source[];
}

interface Conversation {
  id: string;
  title: string;
  messages: Message[];
}

export default function AssistantPage() {
  const { t, libraries } = useApp();
  const searchParams = useSearchParams();
  const [input, setInput] = useState(searchParams.get("q") ?? "");
  const [libraryId, setLibraryId] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [configured, setConfigured] = useState<boolean | null>(null);

  const active = conversations.find((item) => item.id === activeId) ?? conversations[0];

  async function load(onRetry?: RetryAction) {
    const rows = await apiFetch<Conversation[]>("/api/conversations", { onRetry });
    setConversations(rows);
    if (!activeId && rows[0]) setActiveId(rows[0].id);
  }

  useEffect(() => {
    const handle = window.setTimeout(() => {
      void load().catch((err: unknown) => setNotice(inlineError(err, t.app.saveFailed)));
      void apiFetch<{ generation_configured: boolean }>("/api/assistant/status", { timeoutHandling: "silent" })
        .then((status) => setConfigured(status.generation_configured))
        .catch(() => setConfigured(false));
    }, 0);
    return () => window.clearTimeout(handle);
    // Load conversation history once when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function send(text: string) {
    const value = text.trim();
    if (!value || busy) return;
    setNotice(null);
    setBusy(true);
    try {
      const conversation = await apiFetch<Conversation>("/api/assistant/ask", {
        method: "POST",
        body: JSON.stringify({
          message: value,
          conversation_id: active?.id ?? null,
          library_id: libraryId || null,
        }),
      });
      setInput("");
      await load(() => void load().catch(() => undefined));
      setActiveId(conversation.id);
      const last = conversation.messages.at(-1);
      if (last?.kind === "retrieved") setNotice(t.app.assistantUnavailable);
    } catch (err) {
      if (err instanceof ApiError && err.code === "daily_limit") setNotice(t.app.assistantDailyLimit);
      else setNotice(inlineError(err, t.app.saveFailed));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-5 lg:grid-cols-[240px_1fr]">
      <aside className="panel grid gap-2 p-4 max-lg:order-last">
        <h2 className="text-sm font-medium">{t.app.history}</h2>
        {conversations.length === 0 ? <p className="text-sm text-muted">{t.app.assistantPlaceholder}</p> : null}
        {conversations.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`rounded-2xl px-3 py-2 text-left text-sm ${active?.id === item.id ? "bg-accent-soft" : "hover:bg-accent-soft"}`}
            onClick={() => setActiveId(item.id)}
          >
            {item.title}
          </button>
        ))}
      </aside>
      <div className="grid gap-4">
        <div>
          <h1 className="display text-4xl text-navy">{t.app.assistantTitle}</h1>
          <p className="mt-2 text-muted">{configured ? t.app.generated : t.app.assistantUnavailable}</p>
          {configured ? <UsageHint feature="assistant" /> : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {[t.app.summarize, t.app.connections, t.app.explain, t.app.quiz].map((prompt) => (
            <Button key={prompt} variant="secondary" onClick={() => void send(prompt)}>
              {prompt}
            </Button>
          ))}
        </div>
        <Select value={libraryId} onChange={(event) => setLibraryId(event.target.value)} aria-label={t.app.context}>
          <option value="">{t.app.all}</option>
          {libraries.map((library) => (
            <option key={library.id} value={library.id}>
              {library.title}
            </option>
          ))}
        </Select>
        {notice ? <Notice>{notice}</Notice> : null}
        <div className="panel grid min-h-80 gap-3 p-5">
          {(active?.messages ?? []).length === 0 ? (
            <p className="text-sm text-muted">{t.app.assistantPlaceholder}</p>
          ) : (
            active?.messages.map((message) => (
              <div key={message.id} className={`grid gap-2 ${message.role === "user" ? "justify-items-end" : ""}`}>
                <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${message.role === "user" ? "bg-accent-soft" : "border border-line"}`}>
                  {message.role === "assistant" ? (
                    <p className="mb-2 text-xs uppercase tracking-wide text-muted">
                      {message.kind === "generated" ? t.app.generated : t.app.retrieved}
                    </p>
                  ) : null}
                  <p>{message.content}</p>
                </div>
                {message.sources?.length ? (
                  <div className="grid max-w-[85%] gap-2">
                    {message.sources.map((source) => (
                      <Link key={`${source.type}-${source.id}`} href={source.href} className="rounded-2xl border border-line px-3 py-2 text-sm">
                        <span className="text-xs text-muted">{source.type}</span>
                        <p className="font-medium">{source.title}</p>
                        <p className="text-muted">{source.snippet}</p>
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </div>
        <form
          className="mobile-save-bar flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void send(input);
          }}
        >
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={t.app.assistantPlaceholder}
            className="min-w-0 flex-1 rounded-full border border-line bg-surface px-4 py-3 text-sm text-ink outline-none"
          />
          <Button type="submit" disabled={busy}>
            {busy ? t.app.saving : t.app.assistantSend}
          </Button>
        </form>
      </div>
    </div>
  );
}
