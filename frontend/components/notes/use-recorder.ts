"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { microphoneError, pickRecordingType, recordingFile, type VoiceErrorKind } from "@/lib/voice";

export type RecorderState = "idle" | "requesting" | "recording" | "paused";

const MIN_RECORDING_MS = 400;
const BITRATE = 48_000;

interface Session {
  recorder: MediaRecorder;
  stream: MediaStream;
  context: AudioContext | null;
  chunks: Blob[];
  bytes: number;
  cancelled: boolean;
  limited: boolean;
  elapsed: number;
  resumedAt: number | null;
}

function elapsedOf(session: Session): number {
  return session.elapsed + (session.resumedAt === null ? 0 : performance.now() - session.resumedAt);
}

function release(session: Session) {
  session.stream.getTracks().forEach((track) => track.stop());
  if (session.context && session.context.state !== "closed") void session.context.close().catch(() => undefined);
}

export function useRecorder({
  maxBytes,
  onFinish,
  onError,
}: {
  maxBytes: number;
  onFinish: (file: File, limited: boolean) => void;
  onError: (kind: VoiceErrorKind) => void;
}) {
  const [state, setState] = useState<RecorderState>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const requestRef = useRef(0);
  const callbacks = useRef({ maxBytes, onFinish, onError });

  useEffect(() => {
    callbacks.current = { maxBytes, onFinish, onError };
  });

  const teardown = useCallback(() => {
    requestRef.current += 1;
    const session = sessionRef.current;
    sessionRef.current = null;
    if (!session) return;
    session.cancelled = true;
    if (session.recorder.state !== "inactive") session.recorder.stop();
    release(session);
  }, []);

  useEffect(
    () => () => {
      teardown();
      setState("idle");
      setAnalyser(null);
    },
    [teardown],
  );

  useEffect(() => {
    if (state !== "recording") return;
    const timer = window.setInterval(() => {
      const session = sessionRef.current;
      if (session) setElapsed(elapsedOf(session));
    }, 200);
    return () => window.clearInterval(timer);
  }, [state]);

  const start = useCallback(async () => {
    if (sessionRef.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      callbacks.current.onError("micUnavailable");
      return;
    }
    const request = ++requestRef.current;
    setState("requesting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      if (request !== requestRef.current) return;
      setState("idle");
      callbacks.current.onError(microphoneError(error));
      return;
    }
    if (request !== requestRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    let recorder: MediaRecorder;
    try {
      const mimeType = pickRecordingType();
      recorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: BITRATE });
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      setState("idle");
      callbacks.current.onError("micUnavailable");
      return;
    }

    let context: AudioContext | null = null;
    try {
      const Context = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Context) {
        context = new Context();
        const node = context.createAnalyser();
        node.fftSize = 256;
        node.smoothingTimeConstant = 0.75;
        context.createMediaStreamSource(stream).connect(node);
        void context.resume().catch(() => undefined);
        setAnalyser(node);
      }
    } catch {
      // The waveform is decorative; recording works without it.
    }

    const session: Session = {
      recorder,
      stream,
      context,
      chunks: [],
      bytes: 0,
      cancelled: false,
      limited: false,
      elapsed: 0,
      resumedAt: performance.now(),
    };
    sessionRef.current = session;

    recorder.ondataavailable = (event) => {
      if (!event.data.size) return;
      session.chunks.push(event.data);
      session.bytes += event.data.size;
      // Leave room for the final chunk.
      if (!session.limited && session.bytes > callbacks.current.maxBytes * 0.9 && recorder.state !== "inactive") {
        session.limited = true;
        recorder.stop();
      }
    };
    recorder.onstop = () => {
      release(session);
      if (session.cancelled) return;
      sessionRef.current = null;
      const duration = elapsedOf(session);
      setState("idle");
      setAnalyser(null);
      const type = recorder.mimeType || session.chunks[0]?.type || "audio/webm";
      const blob = new Blob(session.chunks, { type });
      if (blob.size === 0 || duration < MIN_RECORDING_MS) {
        callbacks.current.onError("emptyRecording");
        return;
      }
      if (blob.size > callbacks.current.maxBytes) {
        callbacks.current.onError("fileTooLarge");
        return;
      }
      callbacks.current.onFinish(recordingFile(blob), session.limited);
    };
    recorder.onerror = () => {
      if (session.cancelled) return;
      session.cancelled = true;
      sessionRef.current = null;
      release(session);
      setState("idle");
      setAnalyser(null);
      callbacks.current.onError("micUnavailable");
    };
    stream.getAudioTracks().forEach((track) => {
      track.onended = () => {
        if (recorder.state !== "inactive") recorder.stop();
      };
    });

    try {
      recorder.start(500);
    } catch {
      teardown();
      setState("idle");
      setAnalyser(null);
      callbacks.current.onError("micUnavailable");
      return;
    }
    setElapsed(0);
    setState("recording");
  }, [teardown]);

  const pause = useCallback(() => {
    const session = sessionRef.current;
    if (!session || session.recorder.state !== "recording") return;
    session.recorder.pause();
    session.elapsed = elapsedOf(session);
    session.resumedAt = null;
    setElapsed(session.elapsed);
    setState("paused");
  }, []);

  const resume = useCallback(() => {
    const session = sessionRef.current;
    if (!session || session.recorder.state !== "paused") return;
    session.recorder.resume();
    session.resumedAt = performance.now();
    setState("recording");
  }, []);

  const stop = useCallback(() => {
    const session = sessionRef.current;
    if (!session || session.recorder.state === "inactive") return;
    session.elapsed = elapsedOf(session);
    session.resumedAt = null;
    session.recorder.stop();
  }, []);

  const cancel = useCallback(() => {
    teardown();
    setState("idle");
    setAnalyser(null);
    setElapsed(0);
  }, [teardown]);

  return { state, elapsed, analyser, start, pause, resume, stop, cancel };
}
