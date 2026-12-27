"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Notice } from "@/components/ui/empty-state";
import { apiFetch } from "@/lib/client";
import type { Note, NoteType } from "@/lib/types";

const TYPES: NoteType[] = ["note", "idea", "thought", "memory", "link", "document", "voice", "image"];

export function NoteEditor({ note, initialType }: { note?: Note; initialType?: NoteType }) {
  const { t, libraries, createNote, updateNote, deleteNote, fileUrl, fileUploadsEnabled } = useApp();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [title, setTitle] = useState(note?.title ?? "");
  const [content, setContent] = useState(note?.content ?? "");
  const [libraryId, setLibraryId] = useState(note?.libraryId ?? libraries[0]?.id ?? "");
  const [type, setType] = useState<NoteType>(note?.type ?? initialType ?? "note");
  const [tags, setTags] = useState(note?.tags.join(", ") ?? "");
  const [url, setUrl] = useState(note?.url ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [fileName, setFileName] = useState(note?.fileName);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState(note?.mimeType);
  const [recording, setRecording] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const libraryOptions = useMemo(() => libraries, [libraries]);

  useEffect(() => {
    if (!note?.documentId) return;
    let active = true;
    void fileUrl(note.documentId).then((urlValue) => {
      if (active) setPreviewUrl(urlValue);
    });
    return () => {
      active = false;
    };
    // fileUrl is recreated with the provider value; load the file once per document.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note?.documentId]);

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
      setMessage(err instanceof Error ? err.message : t.app.saveFailed);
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

  async function toggleRecord() {
    if (recording) {
      mediaRef.current?.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setMessage(t.app.voiceUnsupported);
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    chunksRef.current = [];
    recorder.ondataavailable = (event) => chunksRef.current.push(event.data);
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: "audio/webm" });
      onFile(new File([blob], "voice-note.webm", { type: "audio/webm" }));
      stream.getTracks().forEach((track) => track.stop());
    };
    mediaRef.current = recorder;
    recorder.start();
    setRecording(true);
  }

  return (
    <div className="mx-auto grid max-w-3xl gap-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="display text-3xl">{note ? t.app.edit : t.app.newNote}</h1>
        <div className="flex gap-2">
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
      {message ? <Notice>{message}</Notice> : null}
      <Field label={t.app.title}>
        <Input value={title} onChange={(event) => setTitle(event.target.value)} />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={t.app.library}>
          <Select value={libraryId} onChange={(event) => setLibraryId(event.target.value)}>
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
          <Button type="button" variant="secondary" onClick={() => void toggleRecord()}>
            {recording ? t.app.voiceStop : t.app.voiceRecord}
          </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            const Speech = (window as Window & { SpeechRecognition?: new () => { lang: string; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; start: () => void }; webkitSpeechRecognition?: new () => { lang: string; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; start: () => void } }).SpeechRecognition
              || (window as Window & { webkitSpeechRecognition?: new () => { lang: string; start: () => void; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null } }).webkitSpeechRecognition;
            if (Speech) {
              const recognition = new Speech();
              recognition.lang = "en-US";
              recognition.onresult = (event) => {
                const text = Array.from(event.results).map((result) => result[0]?.transcript ?? "").join(" ").trim();
                if (!text) return;
                setContent((current) => current || text);
                setMessage(t.app.browserTranscript);
              };
              recognition.start();
              return;
            }
            if (!file) {
              setMessage(t.app.transcribeUnavailable);
              return;
            }
            if (!fileUploadsEnabled) {
              setMessage(t.app.uploadsComingSoon);
              return;
            }
            const form = new FormData();
            form.append("file", file);
            void apiFetch<{ transcript: string }>("/api/transcriptions", { method: "POST", body: form })
              .then((result) => {
                setContent((current) => current || result.transcript);
                setMessage(t.app.saved);
              })
              .catch((err: unknown) => setMessage(err instanceof Error ? err.message : t.app.transcribeUnavailable));
          }}
        >
          {t.app.transcribe}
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
      {previewUrl && mimeType?.startsWith("image/") ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={previewUrl} alt={fileName || title} className="max-h-80 rounded-2xl border border-line" />
      ) : null}
      {previewUrl && mimeType?.startsWith("audio/") ? <audio controls src={previewUrl} /> : null}
      {fileName ? <p className="text-sm text-muted">{fileName}</p> : null}
    </div>
  );
}
