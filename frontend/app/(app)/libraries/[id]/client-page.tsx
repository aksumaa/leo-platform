"use client";

import { UsageHint } from "@/components/coins/usage";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { LoadMoreNotes } from "@/components/notes/load-more-notes";
import { NoteCard } from "@/components/notes/note-card";
import { useApp } from "@/components/providers/app-provider";
import { inlineError } from "@/lib/client";
import { MemberContributions, SharedLibraryView } from "@/components/sharing/shared-library";
import { SharingPanel } from "@/components/sharing/sharing-panel";
import { Button } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/empty-state";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { visibilityOf } from "@/lib/sharing";

export default function LibraryDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const {
    t,
    libraries,
    notes,
    documents,
    collections,
    openLibrary,
    updateLibrary,
    deleteLibrary,
    createCollection,
    loadCollections,
    moveNote,
    uploadDocument,
    fileUploadsEnabled,
    rememberView,
  } = useApp();
  const library = libraries.find((item) => item.id === params.id);
  const libraryId = library?.id;
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [collectionName, setCollectionName] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const searchParams = useSearchParams();
  const [sharingOpen, setSharingOpen] = useState(searchParams.get("share") === "1");

  useEffect(() => {
    if (!libraryId) return;
    void openLibrary(libraryId);
    void loadCollections(libraryId);
    if (library) void rememberView({ href: `/libraries/${library.id}`, title: library.title, kind: "library" });
    // Fetch once per library. Context callbacks are recreated on each provider render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [libraryId]);

  if (!library) {
    return <SharedLibraryView key={params.id} id={params.id} />;
  }

  const libraryNotes = notes.filter((note) => note.libraryId === library.id);
  const libraryDocuments = documents.filter((item) => item.libraryId === library.id);
  const libraryCollections = collections.filter((item) => item.libraryId === library.id);

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="display text-4xl">{library.title}</h1>
          <p className="mt-2 max-w-2xl text-muted">{library.description}</p>
          <p className="mt-2 text-sm text-muted">
            {t.sharing[visibilityOf(library.visibility)]} — {library.kind === "inbox" ? t.sharing.inboxPrivate : t.sharing[`${visibilityOf(library.visibility)}Hint`]}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {library.kind !== "inbox" ? (
            <Button variant="secondary" onClick={() => setSharingOpen((value) => !value)}>
              {sharingOpen ? t.sharing.closeSharing : t.sharing.openSharing}
            </Button>
          ) : null}
          <Button
            variant={library.favorite ? "primary" : "secondary"}
            onClick={() => void updateLibrary(library.id, { favorite: !library.favorite })}
          >
            {library.favorite ? t.app.favorited : t.app.favorites}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setTitle(library.title);
              setDescription(library.description);
              setEditing((value) => !value);
            }}
          >
            {t.app.edit}
          </Button>
          {library.kind !== "inbox" ? (
            <Button
              variant="danger"
              onClick={() => {
                if (window.confirm(t.app.deleteConfirm)) {
                  void deleteLibrary(library.id).then(() => router.push("/libraries"));
                }
              }}
            >
              {t.app.delete}
            </Button>
          ) : null}
          <Link href={`/thoughts/new?library=${library.id}`}>
            <Button>{t.app.newNote}</Button>
          </Link>
        </div>
      </div>
      {message ? <Notice>{message}</Notice> : null}
      {sharingOpen && library.kind !== "inbox" ? <SharingPanel library={library} /> : null}
      {editing ? (
        <form
          className="panel grid gap-4 p-5"
          onSubmit={(event) => {
            event.preventDefault();
            void updateLibrary(library.id, { title, description }).then(() => setEditing(false));
          }}
        >
          <Field label={t.app.libraryName}>
            <Input value={title} onChange={(event) => setTitle(event.target.value)} />
          </Field>
          <Field label={t.app.libraryDescription}>
            <Textarea value={description} onChange={(event) => setDescription(event.target.value)} />
          </Field>
          <Button type="submit" className="mobile-save-button">{t.app.save}</Button>
        </form>
      ) : null}

      <section className="panel grid gap-3 p-5">
        <h2 className="font-medium">{t.app.collections}</h2>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!collectionName.trim()) return;
            void createCollection(library.id, collectionName.trim()).then(() => setCollectionName(""));
          }}
        >
          <Input value={collectionName} onChange={(event) => setCollectionName(event.target.value)} placeholder={t.app.collectionName} />
          <Button type="submit">{t.app.create}</Button>
        </form>
        {libraryCollections.length === 0 ? (
          <p className="text-sm text-muted">{t.app.emptyCollections}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {libraryCollections.map((collection) => (
              <span key={collection.id} className="rounded-full border border-line px-3 py-1 text-sm">
                {collection.name}
              </span>
            ))}
          </div>
        )}
      </section>

      <section className="panel grid gap-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-medium">{t.app.documents}</h2>
          {fileUploadsEnabled ? (
            <label className="cursor-pointer text-sm max-md:inline-flex max-md:min-h-11 max-md:items-center max-md:rounded-full max-md:bg-accent-soft max-md:px-4">
              {t.app.attach}
              <input
                type="file"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  void uploadDocument(file, library.id)
                    .then(() => setMessage(t.app.saved))
                    .catch((err: unknown) => setMessage(inlineError(err, t.app.saveFailed)));
                }}
              />
            </label>
          ) : (
            <p className="text-sm text-muted">{t.app.uploadsComingSoon}</p>
          )}
        </div>
        {fileUploadsEnabled ? <UsageHint feature="storage" /> : null}
        {libraryDocuments.length === 0 ? (
          <p className="text-sm text-muted">{t.app.emptyDocuments}</p>
        ) : (
          libraryDocuments.map((document) => (
            <div key={document.id} className="rounded-2xl border border-line p-3 text-sm">
              <p className="font-medium">{document.title}</p>
              <p className="text-muted">
                {document.fileType} · {Math.round(document.fileSize / 1024)} KB
              </p>
              {document.extractedText ? <p className="mt-2 line-clamp-3 text-muted">{document.extractedText}</p> : null}
            </div>
          ))
        )}
      </section>

      {libraryNotes.length === 0 ? (
        <EmptyState title={t.app.emptyNotes} body={t.app.emptyNotesBody} />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {libraryNotes.map((note) => (
            <div key={note.id} className="grid gap-2">
              <NoteCard note={note} />
              <Field label={t.app.moveTo}>
                <Select
                  value={note.libraryId}
                  onChange={(event) => {
                    void moveNote(note.id, event.target.value).then(() => setMessage(t.app.saved));
                  }}
                >
                  {libraries.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          ))}
        </div>
      )}
      {library.visibility === "selected" || library.visibility === "public" ? <MemberContributions libraryId={library.id} /> : null}
      <LoadMoreNotes />
    </div>
  );
}
