"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/empty-state";
import { apiFetch, inlineError, isRequestTimeout } from "@/lib/client";

interface SearchHit {
  type: string;
  id: string;
  title: string;
  href: string;
}

export default function SearchPage() {
  const params = useSearchParams();
  const { t } = useApp();
  const initial = params.get("q") ?? "";
  const [query, setQuery] = useState(initial);
  const [mode, setMode] = useState("hybrid");
  const [items, setItems] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);

  async function runSearch(value: string) {
    const next = value.trim();
    if (!next) {
      setItems([]);
      return;
    }
    setLoading(true);
    setError(null);
    setTimedOut(false);
    try {
      const result = await apiFetch<{ items: SearchHit[] }>(`/api/search?q=${encodeURIComponent(next)}&mode=${mode}`);
      setItems(result.items);
    } catch (err) {
      setError(inlineError(err, t.app.saveFailed));
      setTimedOut(isRequestTimeout(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!initial) return;
    const handle = window.setTimeout(() => {
      void runSearch(initial);
    }, 0);
    return () => window.clearTimeout(handle);
    // Initial query comes from the URL once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  return (
    <div className="grid gap-6">
      <div>
        <h1 className="display text-4xl text-navy">{t.app.searchTitle}</h1>
        <p className="mt-2 text-muted">{t.app.searchBody}</p>
      </div>
      <form
        className="panel grid gap-3 p-4 md:grid-cols-[1fr_auto_auto]"
        onSubmit={(event) => {
          event.preventDefault();
          void runSearch(query);
        }}
      >
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.app.search}
          className="rounded-2xl border border-line bg-bg px-4 py-3 outline-none"
        />
        <select value={mode} onChange={(event) => setMode(event.target.value)} aria-label={t.app.searchMode} className="rounded-2xl border border-line bg-bg px-4 py-3">
          <option value="hybrid">{t.app.hybridSearch}</option>
          <option value="keyword">{t.app.keywordSearch}</option>
          <option value="semantic">{t.app.semanticSearch}</option>
        </select>
        <Button type="submit">{t.nav.search}</Button>
      </form>
      {loading ? <Notice>{t.app.loading}</Notice> : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {!loading && query && items.length === 0 && !error && !timedOut ? (
        <EmptyState title={t.app.searchEmpty} body={t.app.emptySearch} />
      ) : null}
      <div className="grid gap-3">
        {items.map((item) => (
          <Link key={`${item.type}-${item.id}`} href={item.href} className="panel flex items-center justify-between p-4 max-md:gap-3 max-md:[&>*:first-child]:min-w-0">
            <div>
              <p className="font-medium">{item.title}</p>
              <p className="text-sm text-muted">{item.type}</p>
            </div>
            <span className="text-sm text-accent">{t.app.open}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
