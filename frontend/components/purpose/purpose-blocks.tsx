"use client";

import { Camera, Mic, PenLine, Sparkles, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { useApp } from "@/components/providers/app-provider";
import { LoadError } from "@/components/sharing/shared-ui";
import { useShared } from "@/components/sharing/use-shared";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/field";
import { countLabel, formatDate } from "@/lib/format";
import { isPrivateLibrary, visibilityOf, type SharedLibrary } from "@/lib/sharing";
import type { Library } from "@/lib/types";
import { fill } from "@/lib/voice";

const MEMORIES = "memories";
const STUDY_GROUP = "Study group";
const captureButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-line bg-surface px-3 py-2 text-sm font-medium transition hover:border-accent disabled:opacity-50";

export function memoriesLibrary(libraries: Library[]): Library | undefined {
  return libraries.find((library) => library.title.trim().toLowerCase() === MEMORIES);
}

export function studyLibraries(libraries: Library[]): Library[] {
  const memories = memoriesLibrary(libraries);
  const candidates = libraries.filter((library) => library.kind !== "inbox" && library.id !== memories?.id);
  const learning = candidates.filter((library) => library.kind === "learning" || library.title.trim().toLowerCase() === STUDY_GROUP.toLowerCase());
  return learning.length > 0 ? learning : candidates;
}

export function MemoriesBlock() {
  const { t, locale, user, notes, libraries, documents, createNote, fileUploadsEnabled } = useApp();
  const p = t.purpose;
  const library = memoriesLibrary(libraries);
  const target = library && isPrivateLibrary(library, user?.id) ? library : undefined;
  const photoRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const timeline = notes
    .filter((note) => note.type === "memory" || (library !== undefined && note.libraryId === library.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6);

  function attachmentLabel(documentId?: string) {
    const type = documents.find((item) => item.id === documentId)?.fileType ?? "";
    if (type.startsWith("image/")) return ` · ${p.photo}`;
    if (type.startsWith("audio/")) return ` · ${p.voice}`;
    return "";
  }

  async function capture(action: () => Promise<unknown>, done: string) {
    setSaving(true);
    setStatus(null);
    setError(null);
    try {
      await action();
      setStatus(done);
    } catch {
      setError(t.app.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  function saveText(event: FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    if (!content) return;
    void capture(async () => {
      await createNote({ content, title: content.slice(0, 48), type: "memory", libraryId: target?.id });
      setDraft("");
    }, t.app.saved);
  }

  function savePhoto(file: File) {
    if (!file.type.startsWith("image/")) {
      setError(p.photoOnly);
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError(t.app.fileTooLarge);
      return;
    }
    const caption = draft.trim();
    void capture(async () => {
      await createNote({ content: caption, title: caption.slice(0, 48) || file.name, type: "memory", libraryId: target?.id, file });
      setDraft("");
    }, p.photoSaved);
  }

  const voiceHref = target ? `/thoughts/new?type=voice&library=${target.id}` : "/thoughts/new?type=voice";

  return (
    <section className="panel grid min-w-0 gap-5 p-4 sm:p-5" aria-labelledby="memories-block" data-testid="memories-block">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="memories-block" className="text-lg font-medium">
          {p.memoriesBlock}
        </h2>
        <Link href={library ? `/libraries/${library.id}` : "/memories"} className="text-sm text-accent">
          {p.seeAll}
        </Link>
      </div>

      <form className="grid gap-3" onSubmit={saveText} aria-label={p.quickCapture}>
        <h3 className="text-sm font-medium text-muted">{p.quickCapture}</h3>
        <Input value={draft} aria-label={p.text} placeholder={p.memoryPlaceholder} onChange={(event) => setDraft(event.target.value)} />
        <div className="grid grid-cols-3 gap-2">
          <button type="submit" disabled={saving || !draft.trim()} aria-label={p.saveMemory} className={captureButton}>
            <PenLine size={16} aria-hidden="true" />
            {p.text}
          </button>
          <Link href={voiceHref} className={captureButton}>
            <Mic size={16} aria-hidden="true" />
            {p.voice}
          </Link>
          <button
            type="button"
            disabled={saving || !fileUploadsEnabled}
            title={fileUploadsEnabled ? undefined : t.app.uploadsComingSoon}
            onClick={() => photoRef.current?.click()}
            className={captureButton}
          >
            <Camera size={16} aria-hidden="true" />
            {p.photo}
          </button>
          <input
            ref={photoRef}
            type="file"
            accept="image/*"
            className="hidden"
            data-testid="memory-photo"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) savePhoto(file);
            }}
          />
        </div>
        {saving ? <p className="text-sm text-muted">{t.app.saving}</p> : null}
        {status ? <Notice>{status}</Notice> : null}
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </form>

      <div className="grid gap-3">
        <h3 className="text-sm font-medium text-muted">{p.timeline}</h3>
        {timeline.length === 0 ? (
          <p className="text-sm text-muted">{p.timelineEmpty}</p>
        ) : (
          <ol className="grid gap-3 border-l-2 border-accent-soft pl-4" data-testid="memory-timeline">
            {timeline.map((note) => (
              <li key={note.id} className="relative min-w-0">
                <span className="absolute top-1.5 -left-[23px] h-3 w-3 rounded-full border-2 border-surface bg-accent" aria-hidden="true" />
                <Link href={`/thoughts/${note.id}`} className="grid gap-1 rounded-2xl hover:text-accent">
                  <time dateTime={note.createdAt} className="text-xs text-muted">
                    {formatDate(note.createdAt, locale)}
                    {attachmentLabel(note.documentId)}
                  </time>
                  <span className="font-medium break-words">{note.title || t.app.untitled}</span>
                  {note.content && note.content !== note.title ? (
                    <span className="line-clamp-2 text-sm leading-6 break-words text-muted">{note.content}</span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

export function StudyBlock() {
  const { t, locale, notes, libraries, createLibrary } = useApp();
  const p = t.purpose;
  const router = useRouter();
  const shared = useShared<SharedLibrary[]>("/api/shared/libraries");
  const [question, setQuestion] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const own = studyLibraries(libraries);
  const target = own.find((library) => library.title.trim().toLowerCase() === STUDY_GROUP.toLowerCase()) ?? own[0];
  const joined = shared.data ?? [];

  async function createStudy() {
    setCreating(true);
    setError(null);
    try {
      await createLibrary({ title: STUDY_GROUP, description: "", color: "#6d28d9", icon: "book", kind: "learning" });
    } catch {
      setError(t.app.saveFailed);
    } finally {
      setCreating(false);
    }
  }

  function ask(event: FormEvent) {
    event.preventDefault();
    const value = question.trim();
    router.push(value ? `/assistant?q=${encodeURIComponent(value)}` : "/assistant");
  }

  const isPrivate = target ? ["private", "unlisted"].includes(visibilityOf(target.visibility)) : true;

  return (
    <section className="panel grid min-w-0 gap-5 p-4 sm:p-5" aria-labelledby="study-block" data-testid="study-block">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="study-block" className="text-lg font-medium">
          {p.studyBlock}
        </h2>
        <Link href="/libraries" className="text-sm text-accent">
          {p.seeAll}
        </Link>
      </div>

      <div className="grid gap-3">
        <h3 className="text-sm font-medium text-muted">{p.studyLibraries}</h3>
        {own.length === 0 && joined.length === 0 ? (
          <div className="grid gap-3">
            <p className="text-sm text-muted">{p.studyEmpty}</p>
            <Button className="w-full sm:w-fit" disabled={creating} onClick={() => void createStudy()}>
              {p.createStudy}
            </Button>
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {own.slice(0, 4).map((library) => {
              const count = notes.filter((note) => note.libraryId === library.id).length;
              return (
                <Link key={library.id} href={`/libraries/${library.id}`} className="min-w-0 rounded-2xl border border-line p-3 hover:border-accent">
                  <p className="font-medium break-words">{library.title}</p>
                  <p className="text-xs text-muted">
                    {count} {countLabel(count, locale, "thoughts")} · {t.sharing[visibilityOf(library.visibility)]}
                  </p>
                </Link>
              );
            })}
            {joined.slice(0, 4).map((library) => (
              <Link key={library.id} href={`/libraries/${library.id}`} className="min-w-0 rounded-2xl border border-line p-3 hover:border-accent">
                <p className="font-medium break-words">{library.name}</p>
                <p className="text-xs text-muted">
                  {library.note_count} {countLabel(library.note_count, locale, "thoughts")} · {t.sharing.sharedWithMe}
                </p>
              </Link>
            ))}
          </div>
        )}
        {shared.state === "error" ? <LoadError onRetry={shared.retry} /> : null}
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>

      <div className="grid gap-3 rounded-2xl bg-accent-soft p-4">
        <h3 className="flex items-center gap-2 font-medium">
          <UserPlus size={16} aria-hidden="true" />
          {p.inviteFriends}
        </h3>
        <p className="text-sm leading-6 break-words text-muted">
          {target ? fill(isPrivate ? p.inviteBody : p.inviteSharedBody, { name: target.title }) : p.inviteNone}
        </p>
        {target ? (
          <Link
            href={`/libraries/${target.id}?share=1`}
            className="inline-flex w-full items-center justify-center rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-accent-ink sm:w-fit"
          >
            {p.inviteFriends}
          </Link>
        ) : own.length === 0 && joined.length > 0 ? (
          <Button className="w-full sm:w-fit" disabled={creating} onClick={() => void createStudy()}>
            {p.createStudy}
          </Button>
        ) : null}
      </div>

      <form className="grid gap-3" onSubmit={ask}>
        <h3 className="flex items-center gap-2 font-medium">
          <Sparkles size={16} aria-hidden="true" />
          {p.assistant}
        </h3>
        <p className="text-sm text-muted">{p.assistantBody}</p>
        <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
          <Input value={question} maxLength={4000} aria-label={p.askPlaceholder} placeholder={p.askPlaceholder} onChange={(event) => setQuestion(event.target.value)} />
          <Button type="submit">{p.ask}</Button>
        </div>
      </form>
    </section>
  );
}
