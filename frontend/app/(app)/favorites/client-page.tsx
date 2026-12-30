"use client";

import Link from "next/link";
import { LoadMoreNotes } from "@/components/notes/load-more-notes";
import { NoteCard } from "@/components/notes/note-card";
import { useApp } from "@/components/providers/app-provider";
import { EmptyState } from "@/components/ui/empty-state";

export default function FavoritesPage() {
  const { t, notes, libraries } = useApp();
  const favoriteNotes = notes.filter((note) => note.favorite);
  const favoriteLibraries = libraries.filter((library) => library.favorite);

  return (
    <div className="grid gap-6">
      <h1 className="display text-4xl text-navy">{t.nav.favorites}</h1>
      {favoriteNotes.length === 0 && favoriteLibraries.length === 0 ? (
        <EmptyState title={t.app.emptyFavorites} body={t.app.emptyFavoritesBody} />
      ) : (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            {favoriteNotes.map((note) => (
              <NoteCard key={note.id} note={note} />
            ))}
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {favoriteLibraries.map((library) => (
              <Link key={library.id} href={`/libraries/${library.id}`} className="panel p-4">
                {library.title}
              </Link>
            ))}
          </div>
        </>
      )}
      <LoadMoreNotes />
    </div>
  );
}
