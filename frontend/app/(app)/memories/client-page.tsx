"use client";

import Link from "next/link";
import { LoadMoreNotes } from "@/components/notes/load-more-notes";
import { NoteCard } from "@/components/notes/note-card";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function MemoriesPage() {
  const { t, notes } = useApp();
  const memories = notes.filter((note) => note.type === "memory");

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="display text-4xl text-navy">{t.nav.memories}</h1>
        <Link href="/thoughts/new?type=memory">
          <Button>{t.app.newMemory}</Button>
        </Link>
      </div>
      {memories.length === 0 ? (
        <EmptyState
          title={t.app.emptyMemories}
          body={t.app.emptyMemoriesBody}
          action={
            <Link href="/thoughts/new?type=memory">
              <Button>{t.app.newMemory}</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {memories.map((note) => (
            <NoteCard key={note.id} note={note} />
          ))}
        </div>
      )}
      <LoadMoreNotes />
    </div>
  );
}
