"use client";

import { Flag } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useApp } from "@/components/providers/app-provider";
import { LoadError, ReactionButtons, SharedNoteCard, Unavailable, reactionsOf } from "@/components/sharing/shared-ui";
import { useShared } from "@/components/sharing/use-shared";
import { Button } from "@/components/ui/button";
import { confirmAction } from "@/components/ui/confirm";
import { Notice } from "@/components/ui/empty-state";
import { Field, Input, Textarea } from "@/components/ui/field";
import { PageSkeleton } from "@/components/ui/skeleton";
import { sharingFetch, type LibraryContents, type Reactions, type SharedNote } from "@/lib/sharing";
import { fill } from "@/lib/voice";

export function SharedLibraryView({ id }: { id: string }) {
  const { t, createNote } = useApp();
  const s = t.sharing;
  const router = useRouter();
  const { data, state, reload, retry } = useShared<LibraryContents>(`/api/libraries/${id}/contents`);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (state === "loading") return <PageSkeleton label={t.app.loading} />;
  if (state === "unavailable") return <Unavailable />;
  if (state === "error" || !data) return <LoadError onRetry={retry} />;

  const { library, thoughts, documents } = data;
  const member = library.role === "viewer" || library.role === "editor";

  async function submit(event: FormEvent, action: () => Promise<void>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await action();
    } catch {
      setError(s.actionFailed);
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    const ok = await confirmAction({ title: s.leave, body: s.leaveConfirm, confirmLabel: s.leave, cancelLabel: t.app.cancel });
    if (!ok) return;
    try {
      await sharingFetch(`/api/libraries/${library.id}/leave`, "POST");
      router.push("/libraries");
    } catch {
      setError(s.actionFailed);
    }
  }

  return (
    <div className="grid min-w-0 gap-6">
      <header className="grid min-w-0 gap-3">
        <h1 className="display text-3xl break-words sm:text-4xl">{library.name}</h1>
        {library.description ? <p className="max-w-2xl break-words text-muted">{library.description}</p> : null}
        <p className="text-sm text-muted">
          {library.owner_name ? `${fill(s.byOwner, { name: library.owner_name })} · ` : ""}
          {s[library.visibility]} · {s[library.role]}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <ReactionButtons kind="libraries" id={library.id} value={reactionsOf(library)} />
          {library.visibility === "public" && library.role !== "owner" ? (
            <Button variant="ghost" onClick={() => setReporting((value) => !value)}>
              <Flag size={16} aria-hidden="true" />
              {s.report}
            </Button>
          ) : null}
          {member ? (
            <Button variant="ghost" onClick={() => void leave()}>
              {s.leave}
            </Button>
          ) : null}
        </div>
      </header>

      {message ? <Notice>{message}</Notice> : null}
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}

      {reporting ? (
        <form
          className="panel grid gap-3 p-4 sm:p-5"
          onSubmit={(event) =>
            void submit(event, async () => {
              if (!reason.trim()) return;
              await sharingFetch(`/api/libraries/${library.id}/report`, "POST", { reason: reason.trim() });
              setReason("");
              setReporting(false);
              setMessage(s.reportSent);
            })
          }
        >
          <h2 className="font-medium">{s.reportTitle}</h2>
          <Field label={s.reportReason}>
            <Textarea value={reason} maxLength={1000} required onChange={(event) => setReason(event.target.value)} />
          </Field>
          <div className="grid gap-2 sm:flex">
            <Button type="submit" disabled={busy}>
              {s.reportSend}
            </Button>
            <Button variant="ghost" onClick={() => setReporting(false)}>
              {t.app.cancel}
            </Button>
          </div>
        </form>
      ) : null}

      {library.role === "editor" ? (
        <form
          className="panel grid gap-3 p-4 sm:p-5"
          onSubmit={(event) =>
            void submit(event, async () => {
              if (!content.trim()) return;
              await createNote({ title: title.trim() || undefined, content: content.trim(), libraryId: library.id, type: "note" });
              setTitle("");
              setContent("");
              setMessage(t.app.saved);
              reload();
            })
          }
        >
          <h2 className="font-medium">{s.addNote}</h2>
          <Field label={s.noteTitle}>
            <Input value={title} maxLength={300} onChange={(event) => setTitle(event.target.value)} />
          </Field>
          <Field label={s.noteBody}>
            <Textarea value={content} required onChange={(event) => setContent(event.target.value)} />
          </Field>
          <Button type="submit" className="mobile-save-button w-full sm:w-fit" disabled={busy}>
            {busy ? t.app.saving : s.addNote}
          </Button>
        </form>
      ) : null}

      <section className="grid gap-3">
        <h2 className="font-medium">{s.notes}</h2>
        {thoughts.length === 0 ? (
          <p className="panel p-4 text-sm text-muted">{s.noNotes}</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {thoughts.map((note) => (
              <SharedNoteCard key={note.id} note={note} />
            ))}
          </div>
        )}
      </section>

      <section className="panel grid gap-3 p-4 sm:p-5">
        <h2 className="font-medium">{s.files}</h2>
        {documents.length === 0 ? <p className="text-sm text-muted">{s.noFiles}</p> : null}
        {documents.map((file) => (
          <Link key={file.id} href={`/documents/${file.id}`} className="min-w-0 rounded-2xl border border-line p-3 text-sm hover:border-accent">
            <p className="font-medium break-words">{file.title}</p>
            <p className="break-words text-muted">
              {file.file_type} · {Math.max(1, Math.round(file.file_size / 1024))} KB
            </p>
          </Link>
        ))}
      </section>
    </div>
  );
}

export function SharedNoteView({ id }: { id: string }) {
  const { t } = useApp();
  const s = t.sharing;
  const note = useShared<SharedNote>(`/api/thoughts/${id}`);
  const reactions = useShared<Reactions>(`/api/thoughts/${id}/reactions`);

  if (note.state === "loading") return <PageSkeleton label={t.app.loading} />;
  if (note.state === "unavailable") return <Unavailable />;
  if (note.state === "error" || !note.data) return <LoadError onRetry={note.retry} />;
  const item = note.data;
  const safeUrl = item.url && /^https?:\/\//i.test(item.url) ? item.url : null;

  return (
    <article className="mx-auto grid max-w-3xl min-w-0 gap-4">
      {item.library_id ? (
        <Link href={`/libraries/${item.library_id}`} className="w-fit text-sm text-accent">
          ← {s.openLibrary}
        </Link>
      ) : null}
      <h1 className="display text-3xl break-words">{item.title || t.app.untitled}</h1>
      {reactions.data ? <ReactionButtons kind="thoughts" id={item.id} value={reactions.data} /> : null}
      {reactions.state === "error" ? <LoadError onRetry={reactions.retry} /> : null}
      <div className="panel p-4 text-sm leading-7 break-words whitespace-pre-wrap sm:p-5">{item.content}</div>
      {safeUrl ? (
        <a href={safeUrl} target="_blank" rel="noopener noreferrer nofollow" className="text-sm break-all text-accent">
          {safeUrl}
        </a>
      ) : null}
      {item.tags.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {item.tags.map((tag) => (
            <span key={tag} className="rounded-full border border-line px-3 py-1 text-xs">
              {tag}
            </span>
          ))}
        </div>
      ) : null}
      {item.document_id ? (
        <Link href={`/documents/${item.document_id}`} className="w-fit rounded-full bg-accent-soft px-4 py-2.5 text-sm font-medium">
          {s.openFile}
        </Link>
      ) : null}
    </article>
  );
}

export function MemberContributions({ libraryId }: { libraryId: string }) {
  const { t, user } = useApp();
  const s = t.sharing;
  const { data, state, reload, retry } = useShared<LibraryContents>(`/api/libraries/${libraryId}/contents`);
  const [error, setError] = useState<string | null>(null);

  if (state === "error") return <LoadError onRetry={retry} />;
  if (!data) return null;
  const notes = data.thoughts.filter((note) => note.user_id !== user?.id);
  const files = data.documents.filter((file) => file.user_id !== user?.id);
  if (notes.length === 0 && files.length === 0) return null;

  async function remove(path: string) {
    const ok = await confirmAction({ title: t.app.delete, body: t.app.deleteConfirm, confirmLabel: t.app.delete, cancelLabel: t.app.cancel });
    if (!ok) return;
    setError(null);
    try {
      await sharingFetch(path, "DELETE");
      reload();
    } catch {
      setError(s.actionFailed);
    }
  }

  return (
    <section className="grid gap-3">
      <h2 className="font-medium">{s.memberNotes}</h2>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2">
        {notes.map((note) => (
          <div key={note.id} className="grid content-start gap-1">
            <SharedNoteCard note={note} />
            <Button variant="danger" className="w-fit" onClick={() => void remove(`/api/thoughts/${note.id}`)}>
              {t.app.delete}
            </Button>
          </div>
        ))}
      </div>
      {files.map((file) => (
        <div key={file.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line p-3 text-sm">
          <Link href={`/documents/${file.id}`} className="min-w-0 break-words">
            {file.title}
          </Link>
          <Button variant="danger" onClick={() => void remove(`/api/documents/${file.id}`)}>
            {t.app.delete}
          </Button>
        </div>
      ))}
    </section>
  );
}
