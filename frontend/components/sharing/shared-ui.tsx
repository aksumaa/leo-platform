"use client";

import { Bookmark, Heart } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { toast } from "@/components/ui/toast";
import { countLabel, formatRelative } from "@/lib/format";
import { sharingFetch, type Reactions, type SharedLibrary, type SharedNote } from "@/lib/sharing";
import { fill } from "@/lib/voice";

export function LoadError({ onRetry }: { onRetry: () => void }) {
  const { t } = useApp();
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-accent-soft px-4 py-3 text-sm">
      <p className="min-w-0 flex-1">{t.sharing.loadFailed}</p>
      <Button variant="secondary" onClick={onRetry}>
        {t.app.retry}
      </Button>
    </div>
  );
}

export function Unavailable() {
  const { t } = useApp();
  return (
    <EmptyState
      title={t.sharing.unavailable}
      body={t.sharing.unavailableBody}
      action={
        <Link href="/libraries" className="rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-accent-ink">
          {t.sharing.backToLibraries}
        </Link>
      }
    />
  );
}

export function ReactionButtons({
  kind,
  id,
  value,
  onChange,
}: {
  kind: "libraries" | "thoughts";
  id: string;
  value: Reactions;
  onChange?: (next: Reactions) => void;
}) {
  const { t } = useApp();
  const [current, setCurrent] = useState(value);
  const [busy, setBusy] = useState(false);

  async function toggle(action: "like" | "save", on: boolean) {
    setBusy(true);
    try {
      const next = await sharingFetch<Reactions>(`/api/${kind}/${id}/${action}`, on ? "PUT" : "DELETE");
      setCurrent(next);
      onChange?.(next);
    } catch {
      toast(t.sharing.actionFailed, { tone: "danger" });
    } finally {
      setBusy(false);
    }
  }

  const base = "inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition disabled:opacity-50";
  const tone = (on: boolean) => (on ? "border-accent bg-accent-soft text-accent" : "border-line text-ink hover:bg-accent-soft");

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={busy}
        aria-pressed={current.liked}
        aria-label={`${current.liked ? t.sharing.unlike : t.sharing.like}, ${fill(t.sharing.likes, { count: current.like_count })}`}
        onClick={() => void toggle("like", !current.liked)}
        className={`${base} ${tone(current.liked)}`}
      >
        <Heart size={16} aria-hidden="true" fill={current.liked ? "currentColor" : "none"} />
        <span>{t.sharing.like}</span>
        <span data-testid="like-count">{current.like_count}</span>
      </button>
      <button
        type="button"
        disabled={busy}
        aria-pressed={current.saved}
        onClick={() => void toggle("save", !current.saved)}
        className={`${base} ${tone(current.saved)}`}
      >
        <Bookmark size={16} aria-hidden="true" fill={current.saved ? "currentColor" : "none"} />
        {current.saved ? t.sharing.unsave : t.sharing.save}
      </button>
    </div>
  );
}

export function reactionsOf(item: Partial<Reactions>): Reactions {
  return { like_count: item.like_count ?? 0, liked: item.liked ?? false, saved: item.saved ?? false };
}

export function SharedLibraryCard({ library, onChange }: { library: SharedLibrary; onChange?: (next: Reactions) => void }) {
  const { t, locale } = useApp();
  return (
    <article className="panel grid min-w-0 content-between gap-4 p-4 sm:p-5">
      <Link href={`/libraries/${library.id}`} className="grid min-w-0 gap-2">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 font-medium break-words">{library.name}</h3>
          <span className="mt-1.5 h-3 w-3 shrink-0 rounded-full" style={{ background: library.color }} />
        </div>
        {library.description ? <p className="line-clamp-2 text-sm leading-6 break-words text-muted">{library.description}</p> : null}
        <p className="text-xs text-muted">
          {library.owner_name ? `${fill(t.sharing.byOwner, { name: library.owner_name })} · ` : ""}
          {library.note_count} {countLabel(library.note_count, locale, "thoughts")}
          {library.role !== "reader" ? ` · ${t.sharing[library.role]}` : ""}
        </p>
      </Link>
      <ReactionButtons kind="libraries" id={library.id} value={reactionsOf(library)} onChange={onChange} />
    </article>
  );
}

export function SharedNoteCard({ note, onChange }: { note: SharedNote; onChange?: (next: Reactions) => void }) {
  const { t, locale } = useApp();
  return (
    <article className="panel grid min-w-0 content-between gap-3 p-4">
      <Link href={`/thoughts/${note.id}`} className="grid min-w-0 gap-2">
        <h3 className="font-medium break-words">{note.title || t.app.untitled}</h3>
        <p className="line-clamp-3 text-sm leading-6 break-words text-muted">{note.content}</p>
        <p className="text-xs text-muted">
          {note.author_name ? `${fill(t.sharing.byOwner, { name: note.author_name })} · ` : ""}
          {formatRelative(note.updated_at, locale)}
        </p>
      </Link>
      <ReactionButtons kind="thoughts" id={note.id} value={reactionsOf(note)} onChange={onChange} />
    </article>
  );
}
