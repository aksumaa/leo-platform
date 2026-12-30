"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { LoadMoreNotes } from "@/components/notes/load-more-notes";
import { ShelfChips } from "@/components/layout/mobile-shelves";
import { NoteCard } from "@/components/notes/note-card";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Select } from "@/components/ui/field";
import type { NoteType } from "@/lib/types";

const TYPES: Array<NoteType | "all"> = ["all", "note", "idea", "thought", "memory", "link", "document", "voice", "image"];

export default function KnowledgePage() {
  const { t, notes, libraries } = useApp();
  const [query, setQuery] = useState("");
  const [type, setType] = useState<NoteType | "all">("all");
  const [libraryId, setLibraryId] = useState("all");
  const [favorites, setFavorites] = useState(false);

  const filtered = useMemo(() => {
    return notes.filter((note) => {
      const haystack = `${note.title} ${note.content} ${note.tags.join(" ")}`.toLowerCase();
      if (query && !haystack.includes(query.toLowerCase())) return false;
      if (type !== "all" && note.type !== type) return false;
      if (libraryId !== "all" && note.libraryId !== libraryId) return false;
      if (favorites && !note.favorite) return false;
      return true;
    });
  }, [notes, query, type, libraryId, favorites]);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="display text-4xl text-navy">{t.nav.knowledge}</h1>
        <Link href="/thoughts/new">
          <Button>{t.app.newNote}</Button>
        </Link>
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t.app.search}
          className="rounded-2xl border border-line bg-surface px-3 py-2.5 text-sm outline-none"
        />
        <Select value={type} onChange={(event) => setType(event.target.value as NoteType | "all")}>
          {TYPES.map((item) => (
            <option key={item} value={item}>
              {item === "all" ? t.app.all : t.types[item]}
            </option>
          ))}
        </Select>
        <ShelfChips value={libraryId} onChange={setLibraryId} />
        <div className="contents max-lg:hidden">
        <Select value={libraryId} onChange={(event) => setLibraryId(event.target.value)}>
          <option value="all">{t.app.all}</option>
          {libraries.map((library) => (
            <option key={library.id} value={library.id}>
              {library.title}
            </option>
          ))}
        </Select>
        </div>
        <Button variant={favorites ? "primary" : "secondary"} onClick={() => setFavorites((value) => !value)}>
          {t.app.favorites}
        </Button>
      </div>
      {filtered.length === 0 ? (
        <EmptyState
          title={notes.length === 0 ? t.app.emptyNotes : t.app.emptySearch}
          body={notes.length === 0 ? t.app.emptyNotesBody : t.app.emptySearch}
          action={
            <Link href="/thoughts/new">
              <Button>{t.app.newNote}</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map((note) => (
            <NoteCard key={note.id} note={note} />
          ))}
        </div>
      )}
      <LoadMoreNotes />
    </div>
  );
}
