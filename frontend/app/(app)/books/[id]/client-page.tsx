"use client";

import { formatDateTime } from "@/lib/format";
import { UsageHint } from "@/components/coins/usage";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/empty-state";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { apiBlob, apiFetch, inlineError } from "@/lib/client";

export default function BookDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { t, locale, books, notes, documents, createChapter, saveChapter, deleteChapter, reorderChapters, attachThought, attachDocument, deleteBook, updateBook, rememberView } = useApp();
  const book = books.find((item) => item.id === params.id);
  const [chapterTitle, setChapterTitle] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [thoughtId, setThoughtId] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [title, setTitle] = useState(book?.title ?? "");
  const [description, setDescription] = useState(book?.description ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const [studio, setStudio] = useState<string | null>(null);
  const [subchapter, setSubchapter] = useState("");
  const [versions, setVersions] = useState<Array<{ id: string; title: string; created_at: string }>>([]);

  const active = book?.chapters.find((chapter) => chapter.id === activeId) ?? book?.chapters[0];
  const draft = active ? (drafts[active.id] ?? active.content) : "";

  useEffect(() => {
    if (!book) return;
    void rememberView({ href: `/books/${book.id}`, title: book.title, kind: "book" });
    // Record the visit once per book.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book?.id]);

  useEffect(() => {
    if (!book || !active) return;
    const handle = window.setTimeout(() => {
      if (draft !== active.content) {
        void saveChapter(book.id, active.id, { content: draft }).then(() => setMessage(t.app.saved));
      }
    }, 700);
    return () => window.clearTimeout(handle);
  }, [draft, book, active, saveChapter, t.app.saved]);

  if (!book) return <EmptyState title={t.app.emptyBooks} body={t.app.emptyBooksBody} />;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <form
          className="grid min-w-0 flex-1 gap-3 max-md:basis-full"
          onSubmit={(event) => {
            event.preventDefault();
            void updateBook(book.id, { title, description }).then(() => setMessage(t.app.saved));
          }}
        >
          <Input value={title || book.title} onChange={(event) => setTitle(event.target.value)} aria-label={t.app.title} />
          <Input value={description || book.description} onChange={(event) => setDescription(event.target.value)} aria-label={t.app.libraryDescription} />
          <div className="mobile-save-bar flex items-center gap-3">
            <Button type="submit">{t.app.save}</Button>
            <p className="text-sm text-muted">
              {book.chapters.filter((chapter) => chapter.content.trim()).length}/{book.chapters.length || 0} {t.app.bookProgress}
            </p>
          </div>
        </form>
        <Button
          variant="danger"
          onClick={() => {
            if (window.confirm(t.app.deleteConfirm)) {
              void deleteBook(book.id).then(() => router.push("/books"));
            }
          }}
        >
          {t.app.delete}
        </Button>
      </div>
      {message ? <Notice>{message}</Notice> : null}

      <section className="panel grid gap-3 p-5">
        <h2 className="font-medium">{t.app.chapters}</h2>
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!chapterTitle.trim()) return;
            void createChapter(book.id, chapterTitle.trim()).then((chapter) => {
              setChapterTitle("");
              setActiveId(chapter.id);
              setDrafts((current) => ({ ...current, [chapter.id]: "" }));
            });
          }}
        >
          <Input value={chapterTitle} onChange={(event) => setChapterTitle(event.target.value)} placeholder={t.app.chapterTitle} />
          <Button type="submit">{t.app.create}</Button>
        </form>
        <div className="flex flex-wrap gap-2">
          {book.chapters.map((chapter, index) => (
            <div key={chapter.id} className="flex gap-1 max-md:max-w-full max-md:flex-wrap">
              <Button variant={active?.id === chapter.id ? "primary" : "secondary"} onClick={() => setActiveId(chapter.id)}>
                {chapter.title}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  const ids = book.chapters.map((item) => item.id);
                  if (index === 0) return;
                  [ids[index - 1], ids[index]] = [ids[index], ids[index - 1]];
                  void reorderChapters(book.id, ids);
                }}
              >
                ↑
              </Button>
              <Button variant="danger" onClick={() => void deleteChapter(book.id, chapter.id)}>
                {t.app.delete}
              </Button>
            </div>
          ))}
        </div>
        {active ? (
          <Field label={active.title}>
            <Textarea
              value={draft}
              onChange={(event) => setDrafts((current) => ({ ...current, [active.id]: event.target.value }))}
            />
          </Field>
        ) : (
          <p className="text-sm text-muted">{t.app.emptyChapters}</p>
        )}
      </section>

      <section className="panel grid gap-3 p-5">
        <h2 className="font-medium">{t.app.attachThought}</h2>
        <div className="flex flex-wrap gap-2">
          <Select value={thoughtId} onChange={(event) => setThoughtId(event.target.value)}>
            <option value="">{t.app.attachThought}</option>
            {notes.map((note) => (
              <option key={note.id} value={note.id}>
                {note.title}
              </option>
            ))}
          </Select>
          <Button
            onClick={() => {
              if (!thoughtId) return;
              void attachThought(book.id, thoughtId).then(() => setMessage(t.app.saved));
            }}
          >
            {t.app.attachThought}
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select value={documentId} onChange={(event) => setDocumentId(event.target.value)}>
            <option value="">{t.app.documents}</option>
            {documents.map((document) => (
              <option key={document.id} value={document.id}>
                {document.title}
              </option>
            ))}
          </Select>
          <Button
            variant="secondary"
            onClick={() => {
              if (!documentId) return;
              void attachDocument(book.id, documentId).then(() => setMessage(t.app.saved));
            }}
          >
            {t.app.attach}
          </Button>
        </div>
        <UsageHint feature="assistant" />
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              void apiFetch<{ summary: string; themes: Array<{ theme: string }>; ai_summary?: string }>(`/api/books/${book.id}/analyze`, { method: "POST" })
                .then((result) => setStudio([result.summary, result.themes.map((item) => item.theme).join(", "), result.ai_summary].filter(Boolean).join("\n")))
                .catch((err: unknown) => setMessage(inlineError(err, t.app.saveFailed)));
            }}
          >
            {t.app.analyzeBook}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              void apiFetch<{ chapters: Array<{ title: string; summary: string }>; ai_outline?: string }>(`/api/books/${book.id}/outline`, { method: "POST" })
                .then((result) => setStudio(result.ai_outline || result.chapters.map((chapter) => `${chapter.title}: ${chapter.summary}`).join("\n")))
                .catch((err: unknown) => setMessage(inlineError(err, t.app.saveFailed)));
            }}
          >
            {t.app.buildOutline}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              void apiFetch<{ title: string; content: string }>(`/api/books/${book.id}/draft`, {
                method: "POST",
                body: JSON.stringify({ instruction: active?.title || book.title }),
              })
                .then((result) => {
                  if (!active) return;
                  setDrafts((current) => ({ ...current, [active.id]: result.content }));
                  setStudio(result.content);
                })
                .catch((err: unknown) => setMessage(inlineError(err, t.app.saveFailed)));
            }}
          >
            {t.app.draftChapter}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              if (!active) return;
              void apiFetch<{ content: string }>(`/api/books/${book.id}/chapters/${active.id}/revise`, {
                method: "POST",
                body: JSON.stringify({ instruction: "Improve grammar and clarity without changing my voice." }),
              })
                .then((result) => {
                  setDrafts((current) => ({ ...current, [active.id]: result.content }));
                  setStudio(result.content);
                })
                .catch((err: unknown) => setMessage(inlineError(err, t.app.saveFailed)));
            }}
          >
            {t.app.reviseChapter}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              void apiBlob(`/api/books/${book.id}/export?format=pdf`).then((blob) => {
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = `${book.title}.pdf`;
                link.click();
              });
            }}
          >
            {t.app.exportPdf}
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              void apiBlob(`/api/books/${book.id}/export?format=docx`).then((blob) => {
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                link.download = `${book.title}.docx`;
                link.click();
              });
            }}
          >
            {t.app.exportDocx}
          </Button>
        </div>
        {studio ? <p className="whitespace-pre-wrap text-sm leading-6">{studio}</p> : null}
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!subchapter.trim() || !active) return;
            void apiFetch(`/api/books/${book.id}/chapters`, {
              method: "POST",
              body: JSON.stringify({ title: subchapter.trim(), parent_id: active.id }),
            }).then(() => {
              setSubchapter("");
              window.location.reload();
            });
          }}
        >
          <Input value={subchapter} onChange={(event) => setSubchapter(event.target.value)} placeholder={t.app.subchapter} />
          <Button type="submit">{t.app.create}</Button>
        </form>
        {active ? (
          <Button
            variant="ghost"
            onClick={() => {
              void apiFetch<{ items: Array<{ id: string; title: string; created_at: string }> }>(`/api/books/${book.id}/chapters/${active.id}/versions`)
                .then((result) => setVersions(result.items));
            }}
          >
            {t.app.versions}
          </Button>
        ) : null}
        {versions.map((version) => (
          <div key={version.id} className="flex items-center justify-between gap-3 text-sm">
            <span>{version.title} · {formatDateTime(version.created_at, locale)}</span>
            <Button
              variant="ghost"
              onClick={() => {
                if (!active) return;
                void apiFetch(`/api/books/${book.id}/chapters/${active.id}/versions/${version.id}/restore`, { method: "POST" }).then(() => window.location.reload());
              }}
            >
              {t.app.restore}
            </Button>
          </div>
        ))}
        {book.materials.length === 0 ? (
          <p className="text-sm text-muted">{t.app.emptyMaterials}</p>
        ) : (
          book.materials.map((material) => {
            const note = notes.find((item) => item.id === material.thoughtId);
            const document = documents.find((item) => item.id === material.documentId);
            return (
              <p key={material.id} className="text-sm">
                {note?.title ?? document?.title ?? material.documentId ?? material.thoughtId}
              </p>
            );
          })
        )}
      </section>
    </div>
  );
}
