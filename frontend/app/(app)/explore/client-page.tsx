"use client";

import { useEffect, useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { LoadError, SharedLibraryCard } from "@/components/sharing/shared-ui";
import { useShared } from "@/components/sharing/use-shared";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { sharingFetch, type SharedLibrary } from "@/lib/sharing";

const PAGE_SIZE = 24;

function explorePath(query: string, page: number) {
  return `/api/explore?page=${page}&page_size=${PAGE_SIZE}${query ? `&q=${encodeURIComponent(query)}` : ""}`;
}

function Results({ query }: { query: string }) {
  const { t } = useApp();
  const s = t.sharing;
  const { data, state, retry } = useShared<SharedLibrary[]>(explorePath(query, 1));
  const [more, setMore] = useState<SharedLibrary[]>([]);
  const [page, setPage] = useState(1);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (state === "loading") {
    return (
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label={t.app.loading}>
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
        <Skeleton className="h-40" />
      </div>
    );
  }
  if (state !== "ready" || !data) return <LoadError onRetry={retry} />;
  if (data.length === 0) {
    return query ? (
      <EmptyState title={s.exploreNoResults} body={s.exploreNoResultsBody} />
    ) : (
      <EmptyState title={s.exploreEmpty} body={s.exploreEmptyBody} />
    );
  }

  const seen = new Set<string>();
  const items = [...data, ...more].filter((item) => !seen.has(item.id) && seen.add(item.id));

  async function loadMore() {
    setBusy(true);
    setFailed(false);
    try {
      const next = await sharingFetch<SharedLibrary[]>(explorePath(query, page + 1));
      setMore((current) => [...current, ...next]);
      setPage((value) => value + 1);
      if (next.length < PAGE_SIZE) setDone(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {items.map((library) => (
          <SharedLibraryCard key={library.id} library={library} />
        ))}
      </div>
      {failed ? <LoadError onRetry={() => void loadMore()} /> : null}
      {!done && data.length === PAGE_SIZE ? (
        <Button variant="secondary" className="mx-auto" disabled={busy} onClick={() => void loadMore()}>
          {s.loadMore}
        </Button>
      ) : null}
    </div>
  );
}

export default function ExplorePage() {
  const { t } = useApp();
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const handle = window.setTimeout(() => setQuery(input.trim()), 300);
    return () => window.clearTimeout(handle);
  }, [input]);

  return (
    <div className="grid min-w-0 gap-6">
      <header className="grid gap-2">
        <h1 className="display text-3xl sm:text-4xl">{t.sharing.explore}</h1>
        <p className="text-muted">{t.sharing.exploreIntro}</p>
      </header>
      <Input
        type="search"
        value={input}
        maxLength={200}
        aria-label={t.sharing.exploreSearch}
        placeholder={t.sharing.exploreSearch}
        onChange={(event) => setInput(event.target.value)}
      />
      <Results key={query} query={query} />
    </div>
  );
}
