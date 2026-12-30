"use client";

import { UsageHint } from "@/components/coins/usage";
import { motion, useReducedMotion } from "framer-motion";
import { AudioLines, Loader2, Mic, Pause, Play, RotateCcw, Square, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AudioPlayer } from "@/components/notes/audio-player";
import { useRecorder } from "@/components/notes/use-recorder";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { confirmAction } from "@/components/ui/confirm";
import { Notice } from "@/components/ui/empty-state";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import {
  AUDIO_ACCEPT,
  DEFAULT_MAX_AUDIO_BYTES,
  MAX_VOICE_NOTE_CHARS,
  fetchTranscriptionConfig,
  fill,
  formatDuration,
  formatMegabytes,
  languageLabel,
  normalizeAudio,
  transcribeAudio,
  validateAudio,
  voiceError,
  type SpeechLanguage,
  type TranscriptionConfig,
  type VoiceErrorKind,
} from "@/lib/voice";

const NOTES = "notes";
const NEW_LIBRARY = "new";
const BARS = 28;

type RetryTarget = "config" | "record" | "upload" | "transcribe" | "save";

interface VoiceFailure {
  kind: VoiceErrorKind;
  retry: RetryTarget;
}

interface Clip {
  file: File;
  url: string;
  recorded: boolean;
}

function SoundWave({ analyser, active }: { analyser: AnalyserNode | null; active: boolean }) {
  const reduce = useReducedMotion();
  const barsRef = useRef<Array<HTMLSpanElement | null>>([]);

  useEffect(() => {
    const bars = barsRef.current;
    const reset = () => bars.forEach((bar) => bar && (bar.style.transform = "scaleY(0.12)"));
    if (!active) {
      reset();
      return;
    }
    const data = new Uint8Array(analyser?.frequencyBinCount ?? 0);
    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      frame = requestAnimationFrame(draw);
      if (now - last < (reduce ? 400 : 50)) return;
      last = now;
      analyser?.getByteFrequencyData(data);
      bars.forEach((bar, index) => {
        if (!bar) return;
        // Mirror the spectrum around the centre so the wave reads as one shape.
        const offset = Math.abs(index - (BARS - 1) / 2) / (BARS / 2);
        const level = analyser
          ? data[Math.min(data.length - 1, Math.floor(offset * 40) + 1)] / 255
          : 0.3 + 0.2 * Math.sin(now / 200 + index);
        bar.style.transform = `scaleY(${Math.max(0.12, Math.min(1, level * 1.4))})`;
      });
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [analyser, active, reduce]);

  return (
    <div aria-hidden="true" className="flex h-16 w-full max-w-md items-center justify-center gap-1">
      {Array.from({ length: BARS }, (_, index) => (
        <span
          key={index}
          ref={(node) => {
            barsRef.current[index] = node;
          }}
          className="h-full w-1.5 flex-1 rounded-full bg-accent transition-transform duration-100 ease-out"
          style={{ transform: "scaleY(0.12)" }}
        />
      ))}
    </div>
  );
}

function Progress({ value, label }: { value: number; label: string }) {
  const percent = Math.round(value * 100);
  return (
    <div className="grid gap-2">
      <p className="flex items-center gap-2 text-sm text-muted" role="status">
        <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        {label}
      </p>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-1.5 overflow-hidden rounded-full bg-accent-soft"
      >
        <div className="h-full rounded-full bg-accent transition-[width] duration-200" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

export function VoiceToText({ active = true, initialLibraryId }: { active?: boolean; initialLibraryId?: string }) {
  const { t, libraries, createVoiceNote } = useApp();
  const v = t.voice;
  const router = useRouter();
  const reduce = useReducedMotion();
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);

  const [config, setConfig] = useState<TranscriptionConfig | null>(null);
  const [configAttempt, setConfigAttempt] = useState(0);
  const [clip, setClip] = useState<Clip | null>(null);
  const [language, setLanguage] = useState<SpeechLanguage>("auto");
  const [phase, setPhase] = useState<"idle" | "transcribing" | "saving">("idle");
  const [progress, setProgress] = useState(0);
  const [failure, setFailure] = useState<VoiceFailure | null>(null);
  const [limited, setLimited] = useState(false);

  const [original, setOriginal] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [detected, setDetected] = useState<string | null>(null);
  const [destination, setDestination] = useState(
    libraries.find((item) => item.id === initialLibraryId && item.kind !== "inbox")?.id ?? NOTES,
  );
  const [newLibrary, setNewLibrary] = useState("");
  const [keepAudio, setKeepAudio] = useState(true);

  const maxBytes = config?.max_bytes ?? DEFAULT_MAX_AUDIO_BYTES;
  const sizeLabel = formatMegabytes(maxBytes);
  const storageEnabled = config?.audio_storage_enabled ?? false;
  const reviewing = original !== null;

  const fail = useCallback(
    (kind: VoiceErrorKind, retry: RetryTarget) => {
      setFailure({ kind, retry });
      toast(fill(v.errors[kind], { size: sizeLabel }), { tone: "danger" });
    },
    [v, sizeLabel],
  );

  useEffect(() => {
    let active = true;
    fetchTranscriptionConfig()
      .then((next) => {
        if (active) setConfig(next);
      })
      .catch((error: unknown) => {
        if (active) setFailure({ kind: voiceError(error, "configFailed"), retry: "config" });
      });
    return () => {
      active = false;
    };
  }, [configAttempt]);

  useEffect(() => {
    if (!clip) return;
    return () => URL.revokeObjectURL(clip.url);
  }, [clip]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const accept = useCallback((file: File, recorded: boolean) => {
    setFailure(null);
    setClip({ file, url: URL.createObjectURL(file), recorded });
    setOriginal(null);
    setText("");
    setTitle("");
    setDetected(null);
  }, []);

  const recorder = useRecorder({
    maxBytes,
    onFinish: (file, hitLimit) => {
      accept(file, true);
      setLimited(hitLimit);
    },
    onError: (kind) => fail(kind, "record"),
  });

  const recording = recorder.state === "recording" || recorder.state === "paused";
  const { cancel: cancelRecording } = recorder;

  useEffect(() => {
    if (!active) cancelRecording();
  }, [active, cancelRecording]);

  function chooseFile() {
    inputRef.current?.click();
  }

  function onFile(file: File) {
    const problem = validateAudio(file, maxBytes);
    if (problem) {
      fail(problem, "upload");
      return;
    }
    setLimited(false);
    accept(normalizeAudio(file, file.name), false);
  }

  function startRecording() {
    setFailure(null);
    setLimited(false);
    void recorder.start();
  }

  function reset() {
    abortRef.current?.abort();
    recorder.cancel();
    setClip(null);
    setOriginal(null);
    setText("");
    setTitle("");
    setDetected(null);
    setFailure(null);
    setLimited(false);
    setKeepAudio(true);
    setNewLibrary("");
    setDestination(NOTES);
  }

  async function transcribe() {
    if (!clip || busyRef.current) return;
    if (reviewing && text !== original) {
      const replace = await confirmAction({
        title: v.replaceTitle,
        body: v.replaceBody,
        confirmLabel: v.retryTranscription,
        cancelLabel: t.app.cancel,
      });
      if (!replace || busyRef.current) return;
    }
    busyRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setFailure(null);
    setProgress(0);
    setPhase("transcribing");
    try {
      const result = await transcribeAudio(clip.file, language, {
        onUploadProgress: setProgress,
        signal: controller.signal,
      });
      const transcript = result.transcript?.trim() ?? "";
      if (!transcript) {
        fail("emptyResult", "transcribe");
        return;
      }
      setOriginal(transcript);
      setText(transcript);
      setDetected(result.language ?? null);
      setTitle((current) => {
        if (current) return current;
        if (!clip.recorded) return clip.file.name.replace(/\.[^.]+$/, "").slice(0, 300);
        return transcript.split(/\s+/).slice(0, 6).join(" ").slice(0, 80);
      });
      toast(v.transcribed);
    } catch (error) {
      if (!controller.signal.aborted) fail(voiceError(error, "transcriptionFailed"), "transcribe");
    } finally {
      busyRef.current = false;
      abortRef.current = null;
      setPhase("idle");
    }
  }

  async function save(withAudio = keepAudio) {
    if (!clip || busyRef.current) return;
    const content = text.trim();
    if (!content) return fail("emptyNote", "save");
    if (content.length > MAX_VOICE_NOTE_CHARS) return fail("noteTooLong", "save");
    const libraryName = newLibrary.trim();
    if (destination === NEW_LIBRARY && !libraryName) return fail("invalidLibrary", "save");
    const libraryId =
      destination === NOTES
        ? libraries.find((item) => item.kind === "inbox")?.id
        : destination === NEW_LIBRARY
          ? undefined
          : destination;
    const audio = storageEnabled && withAudio ? clip.file : undefined;

    busyRef.current = true;
    setFailure(null);
    setProgress(0);
    setPhase("saving");
    try {
      const note = await createVoiceNote(
        {
          title: title.trim(),
          content,
          libraryId,
          newLibraryName: destination === NEW_LIBRARY ? libraryName : undefined,
          detectedLanguage: detected,
          sourceFilename: clip.file.name,
          audio,
        },
        audio ? setProgress : undefined,
      );
      toast(note.documentId ? v.savedWithAudio : v.savedTextOnly);
      reset();
      router.push(`/thoughts/${note.id}`);
    } catch (error) {
      fail(voiceError(error, "saveFailed"), "save");
    } finally {
      busyRef.current = false;
      setPhase("idle");
    }
  }

  function retry(target: RetryTarget) {
    setFailure(null);
    if (target === "config") setConfigAttempt((value) => value + 1);
    else if (target === "record") startRecording();
    else if (target === "upload") chooseFile();
    else if (target === "transcribe") void transcribe();
    else void save();
  }

  const enter = reduce
    ? {}
    : { initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.2 } };

  const languageSelect = (
    <Field label={v.language}>
      <Select
        value={language}
        disabled={phase !== "idle"}
        onChange={(event) => setLanguage(event.target.value as SpeechLanguage)}
      >
        {(["auto", "uz", "ru", "en"] as const).map((code) => (
          <option key={code} value={code}>
            {v.languages[code]}
          </option>
        ))}
      </Select>
    </Field>
  );

  const percent = Math.round(progress * 100);
  const progressLabel = progress < 1 ? fill(v.uploading, { percent }) : phase === "saving" ? v.saving : v.transcribing;

  return (
    <section className="panel grid gap-5 p-4 sm:p-6" aria-label={v.open} data-testid="voice-to-text">
      <input
        ref={inputRef}
        type="file"
        accept={AUDIO_ACCEPT}
        className="hidden"
        aria-label={v.upload}
        data-testid="voice-file-input"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onFile(file);
        }}
      />

      <UsageHint feature="transcription" />

      {failure ? (
        <div
          role="alert"
          className="grid gap-3 rounded-2xl border border-danger/40 bg-surface px-4 py-3 text-sm leading-6 text-ink"
        >
          <p>{fill(v.errors[failure.kind], { size: sizeLabel })}</p>
          <div className="flex flex-wrap items-center gap-2">
            {failure.kind === "sessionExpired" ? (
              <a
                href="/login"
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-accent-ink"
              >
                {v.signIn}
              </a>
            ) : null}
            <Button variant="secondary" onClick={() => retry(failure.retry)} disabled={phase !== "idle"}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {failure.retry === "upload" ? v.chooseAnother : t.app.retry}
            </Button>
            {failure.kind === "storageFailed" || failure.kind === "storageLimit" ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setKeepAudio(false);
                  void save(false);
                }}
              >
                {v.saveWithoutAudio}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {!config ? (
        failure?.retry === "config" ? null : (
          <p className="flex items-center gap-2 text-sm text-muted" role="status">
            <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            {v.loading}
          </p>
        )
      ) : null}

      {config && !config.configured ? <Notice>{v.errors.notConfigured}</Notice> : null}

      {config && !clip && !recording ? (
        <motion.div key="idle" {...enter} className="grid justify-items-center gap-4 py-6 text-center">
          <button
            type="button"
            onClick={startRecording}
            disabled={recorder.state === "requesting"}
            aria-label={v.record}
            className="grid h-20 w-20 place-items-center rounded-full bg-accent text-accent-ink shadow-[0_10px_24px_rgba(109,40,217,0.22)] transition hover:scale-105 active:scale-95 disabled:opacity-60 motion-reduce:transition-none"
          >
            {recorder.state === "requesting" ? (
              <Loader2 className="h-8 w-8 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <Mic className="h-8 w-8" aria-hidden="true" />
            )}
          </button>
          <div className="grid gap-1">
            <h2 className="display text-2xl text-navy">{v.heading}</h2>
            <p className="mx-auto max-w-md text-sm leading-6 text-muted" role={recorder.state === "requesting" ? "status" : undefined}>
              {recorder.state === "requesting" ? v.requesting : v.intro}
            </p>
          </div>
          {recorder.state === "requesting" ? (
            <Button variant="ghost" onClick={recorder.cancel}>
              {v.cancel}
            </Button>
          ) : (
            <>
              <Button variant="secondary" onClick={chooseFile}>
                <Upload className="h-4 w-4" aria-hidden="true" />
                {v.upload}
              </Button>
              <p className="text-xs text-muted">{fill(v.formats, { size: sizeLabel })}</p>
            </>
          )}
        </motion.div>
      ) : null}

      {recording ? (
        <motion.div key="recording" {...enter} className="grid justify-items-center gap-4 py-4 text-center">
          <p className="flex items-center gap-2 text-sm font-medium" role="status">
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 rounded-full ${recorder.state === "recording" ? "animate-pulse bg-danger motion-reduce:animate-none" : "bg-muted"}`}
            />
            {recorder.state === "recording" ? v.recording : v.paused}
          </p>
          <p className="display text-4xl tabular-nums text-navy" role="timer">
            {formatDuration(recorder.elapsed)}
          </p>
          <SoundWave analyser={recorder.analyser} active={recorder.state === "recording"} />
          <div className="flex flex-wrap justify-center gap-2">
            {recorder.state === "recording" ? (
              <Button variant="secondary" onClick={recorder.pause}>
                <Pause className="h-4 w-4" aria-hidden="true" />
                {v.pause}
              </Button>
            ) : (
              <Button variant="secondary" onClick={recorder.resume}>
                <Play className="h-4 w-4" aria-hidden="true" />
                {v.resume}
              </Button>
            )}
            <Button onClick={recorder.stop}>
              <Square className="h-4 w-4" aria-hidden="true" />
              {v.stop}
            </Button>
            <Button variant="ghost" onClick={recorder.cancel}>
              <X className="h-4 w-4" aria-hidden="true" />
              {v.cancel}
            </Button>
          </div>
        </motion.div>
      ) : null}

      {clip ? (
        <motion.div key={reviewing ? "review" : "ready"} {...enter} className="grid min-w-0 gap-5">
          <h2 className="display text-2xl text-navy">{reviewing ? v.review : v.ready}</h2>
          {limited && !reviewing ? <Notice>{v.limitReached}</Notice> : null}

          <div className="grid min-w-0 gap-2 rounded-2xl border border-line bg-bg p-3">
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <AudioLines className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span className="font-medium">{v.originalAudio}</span>
              <span className="min-w-0 truncate text-muted">{clip.file.name}</span>
            </div>
            <AudioPlayer src={clip.url} label={v.originalAudio} />
            <p className="text-xs leading-5 text-muted">{v.temporaryAudio}</p>
          </div>

          {phase === "transcribing" ? <Progress value={progress} label={progressLabel} /> : null}

          {!reviewing ? (
            <>
              {languageSelect}
              <p className="text-sm leading-6 text-muted">{v.consent}</p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => void transcribe()} disabled={phase !== "idle"}>
                  {phase === "transcribing" ? v.transcribing : v.transcribe}
                </Button>
                <Button variant="ghost" onClick={reset} disabled={phase !== "idle"}>
                  {v.discard}
                </Button>
              </div>
            </>
          ) : (
            <>
              <Field label={v.noteTitle}>
                <Input value={title} maxLength={300} onChange={(event) => setTitle(event.target.value)} />
              </Field>
              <div className="grid gap-2">
                <Field label={v.transcript}>
                  <Textarea
                    value={text}
                    rows={10}
                    disabled={phase === "transcribing"}
                    onChange={(event) => setText(event.target.value)}
                  />
                </Field>
                {detected ? (
                  <p className="text-xs text-muted">{fill(v.detected, { language: languageLabel(detected, t) })}</p>
                ) : null}
              </div>
              <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto]">
                {languageSelect}
                <Button variant="secondary" onClick={() => void transcribe()} disabled={phase !== "idle"}>
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  {v.retryTranscription}
                </Button>
              </div>

              <div className="grid gap-4 border-t border-line pt-5">
                <Field label={v.saveTo}>
                  <Select value={destination} onChange={(event) => setDestination(event.target.value)}>
                    <option value={NOTES}>{v.notes}</option>
                    {libraries
                      .filter((library) => library.kind !== "inbox")
                      .map((library) => (
                        <option key={library.id} value={library.id}>
                          {library.title}
                        </option>
                      ))}
                    <option value={NEW_LIBRARY}>+ {v.newLibrary}</option>
                  </Select>
                </Field>
                {destination === NEW_LIBRARY ? (
                  <Field label={t.app.libraryName}>
                    <Input value={newLibrary} maxLength={200} onChange={(event) => setNewLibrary(event.target.value)} />
                  </Field>
                ) : null}
                {storageEnabled ? (
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[var(--accent)]"
                      checked={keepAudio}
                      onChange={(event) => setKeepAudio(event.target.checked)}
                    />
                    {v.keepAudio}
                  </label>
                ) : (
                  <p className="text-sm leading-6 text-muted">{v.storageOff}</p>
                )}
                {phase === "saving" ? (
                  storageEnabled && keepAudio ? (
                    <Progress value={progress} label={progressLabel} />
                  ) : (
                    <p className="flex items-center gap-2 text-sm text-muted" role="status">
                      <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                      {v.saving}
                    </p>
                  )
                ) : null}
                <div className="mobile-save-bar flex flex-wrap gap-2">
                  <Button onClick={() => void save()} disabled={phase !== "idle" || !text.trim()}>
                    {phase === "saving" ? v.saving : v.save}
                  </Button>
                  <Button variant="ghost" onClick={reset} disabled={phase !== "idle"}>
                    {v.cancel}
                  </Button>
                </div>
              </div>
            </>
          )}
        </motion.div>
      ) : null}
    </section>
  );
}
