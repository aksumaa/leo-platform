"use client";

import Link from "next/link";
import { useApp } from "@/components/providers/app-provider";
import { formatRelative } from "@/lib/format";
import type { Note } from "@/lib/types";

export function NoteCard({ note }: { note: Note }) {
  const { libraries, locale, t } = useApp();
  const library = libraries.find((item) => item.id === note.libraryId);

  return (
    <Link href={`/thoughts/${note.id}`} className="panel block p-4 transition hover:-translate-y-0.5 hover:border-accent">
      <div className="flex items-start justify-between gap-3">
        <h3 className="font-medium max-md:min-w-0">{note.title || t.app.untitled}</h3>
        <span className="text-xs text-muted">{t.types[note.type]}</span>
      </div>
      <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted">{note.content}</p>
      <p className="mt-3 text-xs text-muted">
        {library?.title ?? t.app.library} · {formatRelative(note.updatedAt, locale)}
      </p>
    </Link>
  );
}
