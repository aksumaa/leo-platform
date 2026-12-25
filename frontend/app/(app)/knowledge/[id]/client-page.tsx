"use client";

import { useParams } from "next/navigation";
import { useEffect } from "react";
import { NoteEditor } from "@/components/notes/note-editor";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function NoteDetailPage() {
  const params = useParams<{ id: string }>();
  const { notes, t, updateNote, rememberView } = useApp();
  const note = notes.find((item) => item.id === params.id);

  useEffect(() => {
    if (!note) return;
    void rememberView({ href: `/thoughts/${note.id}`, title: note.title, kind: note.type });
  }, [note, rememberView]);

  if (!note) {
    return <EmptyState title={t.app.emptyNotes} body={t.app.emptySearch} />;
  }

  return (
    <div className="grid gap-4">
      <div className="flex justify-end">
        <Button
          variant={note.favorite ? "primary" : "secondary"}
          onClick={() => void updateNote(note.id, { favorite: !note.favorite })}
        >
          {note.favorite ? t.app.favorited : t.app.favorites}
        </Button>
      </div>
      <NoteEditor key={note.id} note={note} />
    </div>
  );
}
