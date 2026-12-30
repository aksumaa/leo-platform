"use client";

import { AudioLines, Mic, PenLine } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { AudioPlayer } from "@/components/notes/audio-player";
import { VoiceToText } from "@/components/notes/voice-to-text";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/empty-state";
import { RetryNotice } from "@/components/ui/timeout-notice";
import { inlineError } from "@/lib/client";
import { formatDate } from "@/lib/format";
import { isPrivateLibrary } from "@/lib/sharing";
import type { Note, NoteType } from "@/lib/types";
import { fill, languageLabel } from "@/lib/voice";

const TYPES: NoteType[] = ["note", "idea", "thought", "memory", "link", "document", "voice", "image"];

export function NoteEditor({ note, initialType, initialLibraryId }: { note?: Note; initialType?: NoteType; initialLibraryId?: string }) {
  const { t, locale, user, libraries, documents, createNote, updateNote, deleteNote, fileUrl, fileUploadsEnabled } = useApp();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState(note?.title ?? "");
  const [content, setContent] = useState(note?.content ?? "");
  const [libraryId, setLibraryId] = useState(
    note?.libraryId ?? libraries.find((item) => item.id === initialLibraryId)?.id ?? libraries.find((item) => isPrivateLibrary(item, user?.id))?.id ?? "",
  );
  const [type, setType] = useState<NoteType>(note?.type ?? initialType ?? "note");
  const [tags, setTags] = useState(note?.tags.join(", ") ?? "");
  const [url, setUrl] = useState(note?.url ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState(note?.fileName);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState(note?.mimeType);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [previewAttempt, setPreviewAttempt] = useState(0);
  const [voiceMode, setVoiceMode] = useState(!note && initialType === "voice");
  const [voiceOpened, setVoiceOpened] = useState(voiceMode);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const libraryOptions = useMemo(() => libraries, [libraries]);
  const attached = note?.documentId ? documents.find((item) => item.id === note.documentId) : undefined;
  const shownMime = mimeType ?? attached?.fileType;
  const shownName = fileName ?? attached?.fileName;
  const voiceSource = note?.sourceFilename;
  const hasSavedAudio = Boolean(note?.documentId && (!attached || attached.fileType.startsWith("audio/")));

  useEffect(() => {
    if (!note?.documentId) return;
    let active = true;
    let loaded: string | null = null;
    fileUrl(note.documentId)
      .then((urlValue) => {
        loaded = urlValue;
        if (active) {
          setPreviewUrl(urlValue);
          setPreviewFailed(false);
        } else URL.revokeObjectURL(urlValue);
      })
      .catch(() => {
        if (active) setPreviewFailed(true);
      });
    return () => {
      active = false;
      if (loaded) URL.revokeObjectURL(loaded);
    };
    // fileUrl is recreated with the provider value; load the file once per document.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note?.documentId, previewAttempt]);

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const payload = {
        title,
        content,
        libraryId,
        type,
        tags: tags.split(",").map((item) => item.trim()).filter(Boolean),
        url: url || undefined,
        file: file ?? undefined,
      };
      if (note) {
        await updateNote(note.id, payload);
        setMessage(t.app.saved);
        return;
      }
      const created = await createNote({ ...payload, content: content || title });
      router.push(`/thoughts/${created.id}`);
    } catch (err) {
      setMessage(inlineError(err, t.app.saveFailed));
    } finally {
      setSaving(false);
    }
  }

  function onFile(next: File) {
    if (next.size > 25 * 1024 * 1024) {
      setMessage(t.app.fileTooLarge);
      return;
    }
    setFile(next);
    setFileName(next.name);
    setMimeType(next.type);
    setPreviewUrl(URL.createObjectURL(next));
    if (next.type.startsWith("image/")) setType("image");
    else if (next.type.startsWith("audio/")) setType("voice");
    else setType("document");
  }

  const modeSwitch = note ? null : (
    <div role="group" aria-label={t.voice.mode} className="flex w-fit max-w-full gap-1 rounded-full border border-line bg-surface p-1">
      {[
        { voice: false, label: t.voice.write, Icon: PenLine },
        { voice: true, label: t.voice.open, Icon: Mic },
      ].map(({ voice, label, Icon }) => (
        <button
          key={label}
          type="button"
          aria-pressed={voiceMode === voice}
          onClick={() => {
            setVoiceMode(voice);
            if (voice) setVoiceOpened(true);
          }}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition duration-200 ${
            voiceMode === voice ? "bg-accent-soft text-accent" : "text-muted hover:text-ink"
          }`}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
          {label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <div className="flex items-center justify-between gap-3 max-md:contents">
        <h1 className="display text-3xl">{note ? t.app.edit : t.app.newNote}</h1>
        <div className={voiceMode ? "hidden" : "mobile-save-bar flex gap-2 max-md:order-last"}>
          {note ? (
            <Button
              variant="danger"
              onClick={() => {
                if (window.confirm(t.app.deleteConfirm)) {
                  void deleteNote(note.id).then(() => router.push("/thoughts"));
                }
              }}
            >
              {t.app.delete}
            </Button>
          ) : null}
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? t.app.saving : t.app.save}
          </Button>
        </div>
      </div>
      {modeSwitch}
      {voiceOpened ? (
        <div hidden={!voiceMode}>
          <VoiceToText active={voiceMode} initialLibraryId={initialLibraryId} />
        </div>
      ) : null}
      <div className={voiceMode ? "hidden" : "contents"}>
        {message ? <Notice>{message}</Notice> : null}
        <Field label={t.app.title}>
          <Input value={title} onChange={(event) => setTitle(event.target.value)} />
        </Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label={t.app.library}>
            <Select value={libraryId} onChange={(event) => setLibraryId(event.target.value)}>
              {note?.libraryId && !libraryOptions.some((item) => item.id === note.libraryId) ? (
                <option value={note.libraryId}>{t.sharing.sharedLibrary}</option>
              ) : null}
              {libraryOptions.map((library) => (
                <option key={library.id} value={library.id}>
                  {library.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t.app.type}>
            <Select value={type} onChange={(event) => setType(event.target.value as NoteType)}>
              {TYPES.map((item) => (
                <option key={item} value={item}>
                  {t.types[item]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label={t.app.content}>
          <Textarea value={content} onChange={(event) => setContent(event.target.value)} />
        </Field>
        {note && voiceSource ? (
          <div className="grid min-w-0 gap-2 rounded-2xl border border-line bg-surface p-3" data-testid="saved-voice">
            <p className="flex items-center gap-2 text-sm font-medium">
              <AudioLines className="h-4 w-4 text-accent" aria-hidden="true" />
              {hasSavedAudio ? t.voice.savedAudio : t.voice.originalAudio}
            </p>
            {hasSavedAudio ? (
              previewFailed ? (
                <RetryNotice
                  message={t.voice.audioLoadFailed}
                  retryLabel={t.app.retry}
                  onRetry={() => {
                    setPreviewFailed(false);
                    setPreviewAttempt((value) => value + 1);
                  }}
                />
              ) : previewUrl && !file ? (
                <AudioPlayer src={previewUrl} label={t.voice.savedAudio} />
              ) : null
            ) : (
              <p className="text-sm text-muted">{t.voice.audioNotStored}</p>
            )}
            <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
              <span className="break-all">{fill(t.voice.source, { name: voiceSource })}</span>
              {note.detectedLanguage ? (
                <span>{fill(t.voice.detected, { language: languageLabel(note.detectedLanguage, t) })}</span>
              ) : null}
              <span>{fill(t.voice.created, { date: formatDate(note.createdAt, locale) })}</span>
            </p>
          </div>
        ) : null}
        <Field label={t.app.tags}>
          <Input value={tags} onChange={(event) => setTags(event.target.value)} placeholder="ielts, writing" />
        </Field>
        {type === "link" ? (
          <Field label={t.app.linkUrl}>
            <Input value={url} onChange={(event) => setUrl(event.target.value)} />
          </Field>
        ) : null}
        {fileUploadsEnabled ? (
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={() => fileRef.current?.click()}>
              {t.app.attach}
            </Button>
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              onChange={(event) => {
                const next = event.target.files?.[0];
                if (next) onFile(next);
              }}
            />
          </div>
        ) : (
          <Notice>{t.app.uploadsComingSoon}</Notice>
        )}
        {voiceSource && !file && (hasSavedAudio || !note?.documentId) ? null : (
          <>
            {previewUrl && shownMime?.startsWith("image/") ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previewUrl} alt={shownName || title} className="max-h-80 rounded-2xl border border-line max-md:max-w-full" />
            ) : null}
            {previewUrl && shownMime?.startsWith("audio/") ? <audio controls src={previewUrl} /> : null}
            {shownName ? <p className="text-sm text-muted">{shownName}</p> : null}
          </>
        )}
      </div>
    </div>
  );
}
