"use client";

import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { NoteEditor } from "@/components/notes/note-editor";
import { useApp } from "@/components/providers/app-provider";
import { SharedNoteView } from "@/components/sharing/shared-library";
import { Button } from "@/components/ui/button";
import { LoadingState } from "@/components/ui/empty-state";

export default function NoteDetailPage() {
  const params = useParams<{ id: string }>();
  const { notes, t, updateNote, rememberView, hasMoreNotes, loadNote } = useApp();
  const note = notes.find((item) => item.id === params.id);
  const [checked, setChecked] = useState<string | null>(null);
  const loadRef = useRef(loadNote);
  useEffect(() => {
    loadRef.current = loadNote;
  });
  const missing = !note && hasMoreNotes && checked !== params.id;

  useEffect(() => {
    if (!missing) return;
    // The note may be older than the pages loaded so far.
    void loadRef.current(params.id).catch(() => undefined).finally(() => setChecked(params.id));
  }, [missing, params.id]);

  useEffect(() => {
    if (!note) return;
    void rememberView({ href: `/thoughts/${note.id}`, title: note.title, kind: note.type });
  }, [note, rememberView]);

  if (missing) return <LoadingState label={t.app.loading} />;

  if (!note) {
    return <SharedNoteView key={params.id} id={params.id} />;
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
