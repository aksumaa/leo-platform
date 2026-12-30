import { ApiError, apiFetch, isRequestTimeout } from "@/lib/client";
import type { Dictionary } from "@/locales/en";

export type SpeechLanguage = "auto" | "en" | "ru" | "uz";

export interface TranscriptionConfig {
  configured: boolean;
  max_bytes: number;
  formats: string[];
  languages: string[];
  audio_storage_enabled: boolean;
}

export interface TranscriptionResult {
  transcript: string;
  language: string | null;
  duration: number | null;
}

export type VoiceErrorKind = keyof Dictionary["voice"]["errors"];

export const DEFAULT_MAX_AUDIO_BYTES = 4 * 1024 * 1024;
export const MAX_VOICE_NOTE_CHARS = 100_000;

const EXTENSIONS: Record<string, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  m4a: "audio/mp4",
  mp4: "audio/mp4",
  webm: "audio/webm",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  opus: "audio/ogg",
};

const MIME_TYPES: Record<string, string> = {
  "audio/mpeg": "audio/mpeg",
  "audio/mp3": "audio/mpeg",
  "audio/mpeg3": "audio/mpeg",
  "audio/x-mpeg-3": "audio/mpeg",
  "audio/wav": "audio/wav",
  "audio/x-wav": "audio/wav",
  "audio/wave": "audio/wav",
  "audio/vnd.wave": "audio/wav",
  "audio/mp4": "audio/mp4",
  "audio/m4a": "audio/mp4",
  "audio/x-m4a": "audio/mp4",
  "audio/webm": "audio/webm",
  "video/webm": "audio/webm",
  "audio/ogg": "audio/ogg",
  "audio/opus": "audio/ogg",
  "application/ogg": "audio/ogg",
};

const EXTENSION_FOR: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/mp4": "m4a",
  "audio/webm": "webm",
  "audio/ogg": "ogg",
};

export const AUDIO_ACCEPT = [
  ".mp3",
  ".wav",
  ".m4a",
  ".webm",
  ".ogg",
  "audio/mpeg",
  "audio/wav",
  "audio/x-wav",
  "audio/mp4",
  "audio/x-m4a",
  "audio/webm",
  "audio/ogg",
].join(",");

export function audioType(file: { name: string; type: string }): string | null {
  const declared = file.type.split(";")[0].trim().toLowerCase();
  if (MIME_TYPES[declared]) return MIME_TYPES[declared];
  if (declared && declared !== "application/octet-stream" && declared !== "binary/octet-stream") return null;
  const extension = file.name.includes(".") ? file.name.split(".").pop()!.toLowerCase() : "";
  return EXTENSIONS[extension] ?? null;
}

export function validateAudio(file: File, maxBytes: number): VoiceErrorKind | null {
  if (!audioType(file)) return "unsupportedFormat";
  if (file.size === 0) return "emptyFile";
  if (file.size > maxBytes) return "fileTooLarge";
  return null;
}

export function normalizeAudio(blob: Blob, name: string): File {
  const type = audioType({ name, type: blob.type }) ?? blob.type;
  return new File([blob], name, { type });
}

export function recordingFile(blob: Blob, base = "voice-note"): File {
  const type = audioType({ name: "", type: blob.type }) ?? "audio/webm";
  return new File([blob], `${base}.${EXTENSION_FOR[type]}`, { type });
}

export function pickRecordingType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return undefined;
  return ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"].find((type) =>
    MediaRecorder.isTypeSupported(type),
  );
}

export function microphoneError(error: unknown): VoiceErrorKind {
  const name = error instanceof DOMException || error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") return "micDenied";
  return "micUnavailable";
}

export function fetchTranscriptionConfig(): Promise<TranscriptionConfig> {
  return apiFetch<TranscriptionConfig>("/api/transcriptions/config", { timeoutHandling: "local", timeoutMs: 30_000 });
}

/** Sends audio to the speech-to-text provider. Call only from an explicit user action. */
export function transcribeAudio(
  file: File,
  language: SpeechLanguage,
  options: { onUploadProgress?: (progress: number) => void; signal?: AbortSignal } = {},
): Promise<TranscriptionResult> {
  const form = new FormData();
  form.append("file", file);
  form.append("language", language);
  form.append("consent", "true");
  return apiFetch<TranscriptionResult>("/api/transcriptions", {
    method: "POST",
    body: form,
    timeoutHandling: "local",
    timeoutMs: 150_000,
    signal: options.signal,
    onUploadProgress: options.onUploadProgress,
  });
}

const CODES: Record<string, VoiceErrorKind> = {
  not_configured: "notConfigured",
  empty_audio: "emptyFile",
  file_too_large: "fileTooLarge",
  unsupported_format: "unsupportedFormat",
  rate_limited: "rateLimited",
  daily_limit: "dailyLimit",
  provider_timeout: "providerTimeout",
  provider_unavailable: "transcriptionFailed",
  provider_error: "transcriptionFailed",
  audio_rejected: "audioRejected",
  empty_result: "emptyResult",
  storage_unavailable: "storageFailed",
  storage_failed: "storageFailed",
  storage_limit: "storageLimit",
  save_failed: "saveFailed",
  empty_note: "emptyNote",
  note_too_long: "noteTooLong",
  invalid_library: "invalidLibrary",
};

export function voiceError(error: unknown, fallback: VoiceErrorKind): VoiceErrorKind {
  if (isRequestTimeout(error)) return "network";
  if (!(error instanceof ApiError)) return "network";
  if (error.status === 401) return "sessionExpired";
  if (error.code && CODES[error.code]) return CODES[error.code];
  if (error.status === 413) return "fileTooLarge";
  if (error.status === 429) return "rateLimited";
  if (error.status === 415) return "unsupportedFormat";
  if (error.status === 404 && fallback === "saveFailed") return "invalidLibrary";
  if (error.status === 502 || error.status === 504) return fallback === "saveFailed" ? "saveFailed" : "network";
  return fallback;
}

export function formatMegabytes(bytes: number): string {
  const value = bytes / (1024 * 1024);
  return `${value >= 10 || Number.isInteger(value) ? Math.round(value) : value.toFixed(1)} MB`;
}

export function formatDuration(ms: number): string {
  const total = Math.floor(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));
}

export function languageLabel(code: string, t: Dictionary): string {
  const base = code.split("-")[0];
  if (base === "en" || base === "ru" || base === "uz") return t.voice.languages[base];
  return code.toUpperCase();
}
