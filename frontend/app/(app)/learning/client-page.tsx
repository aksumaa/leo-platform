"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { EmptyState, Notice } from "@/components/ui/empty-state";
import { apiFetch } from "@/lib/client";
import {
  DEFAULT_MAX_AUDIO_BYTES,
  fill,
  formatMegabytes,
  microphoneError,
  pickRecordingType,
  recordingFile,
  transcribeAudio,
  voiceError,
} from "@/lib/voice";

interface BrowserSpeech {
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  start: () => void;
}

export default function LearningPage() {
  const { t, vocab, goals, addVocab, reviewVocab, toggleGoal, createGoal } = useApp();
  const [word, setWord] = useState("");
  const [translation, setTranslation] = useState("");
  const [example, setExample] = useState("");
  const [goal, setGoal] = useState("");
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [quizIndex, setQuizIndex] = useState(0);
  const [answer, setAnswer] = useState("");
  const [quizResult, setQuizResult] = useState<string | null>(null);
  const [writing, setWriting] = useState("");
  const [reading, setReading] = useState("");
  const [speaking, setSpeaking] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const mediaRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [recording, setRecording] = useState(false);
  const [speakingClip, setSpeakingClip] = useState<File | null>(null);
  const [transcribing, setTranscribing] = useState(false);
  const due = vocab.filter((item) => item.difficulty !== "known");
  const known = vocab.filter((item) => item.difficulty === "review" || item.difficulty === "known").length;
  const card = vocab[cardIndex % Math.max(vocab.length, 1)];
  const quizWord = vocab[quizIndex % Math.max(vocab.length, 1)];

  const progress = useMemo(() => (vocab.length ? Math.round((known / vocab.length) * 100) : 0), [known, vocab.length]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!word.trim()) return;
    await addVocab({
      word: word.trim(),
      translation: translation.trim(),
      example: example.trim(),
      topic: "ielts",
    });
    setWord("");
    setTranslation("");
    setExample("");
  }

  async function savePractice(category: string, title: string, content: string) {
    if (!content.trim()) return;
    await apiFetch("/api/learning-items", {
      method: "POST",
      body: JSON.stringify({ title, content: content.trim(), category, progress: 40 }),
    });
    setNotice(t.app.saved);
  }

  async function explain(target: string) {
    const conversation = await apiFetch<{ messages: Array<{ content: string; kind?: string }> }>("/api/assistant/ask", {
      method: "POST",
      body: JSON.stringify({ message: `Explain this saved word from my vocabulary: ${target}` }),
    });
    const last = conversation.messages.at(-1);
    setNotice(last?.content ?? t.app.assistantUnavailable);
  }

  useEffect(
    () => () => {
      const recorder = mediaRef.current;
      if (!recorder) return;
      recorder.onstop = null;
      if (recorder.state !== "inactive") recorder.stop();
      recorder.stream.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  async function transcribeSpeaking() {
    if (!speakingClip || transcribing) return;
    setTranscribing(true);
    setNotice(null);
    try {
      const result = await transcribeAudio(speakingClip, "en");
      setSpeaking(result.transcript);
      setSpeakingClip(null);
    } catch (err) {
      const kind = voiceError(err, "transcriptionFailed");
      setNotice(fill(t.voice.errors[kind], { size: formatMegabytes(DEFAULT_MAX_AUDIO_BYTES) }));
    } finally {
      setTranscribing(false);
    }
  }

  async function toggleRecord() {
    if (recording) {
      mediaRef.current?.stop();
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setNotice(t.app.voiceUnsupported);
      return;
    }
    let stream: MediaStream;
    let recorder: MediaRecorder;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      setNotice(t.voice.errors[microphoneError(err)]);
      return;
    }
    try {
      const mimeType = pickRecordingType();
      recorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 48_000 });
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      setNotice(t.app.voiceUnsupported);
      return;
    }
    setSpeakingClip(null);
    chunksRef.current = [];
    recorder.ondataavailable = (event) => chunksRef.current.push(event.data);
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
      if (blob.size === 0) {
        setNotice(t.voice.errors.emptyRecording);
        return;
      }
      setSpeakingClip(recordingFile(blob, "speaking"));
    };
    const speechWindow = window as Window & {
      SpeechRecognition?: new () => BrowserSpeech;
      webkitSpeechRecognition?: new () => BrowserSpeech;
    };
    const Speech = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (Speech) {
      const recognition = new Speech();
      recognition.lang = "en-US";
      recognition.onresult = (event) => {
        const text = Array.from(event.results)
          .map((result) => result[0]?.transcript ?? "")
          .join(" ");
        if (text) setSpeaking(text);
      };
      recognition.start();
    }
    mediaRef.current = recorder;
    recorder.start();
    setRecording(true);
  }

  return (
    <div className="grid gap-8">
      <div>
        <h1 className="display text-4xl text-navy">{t.nav.learningSpace}</h1>
        <p className="mt-2 text-muted">{t.app.ielts}</p>
      </div>
      {vocab.length === 0 && goals.length === 0 ? (
        <EmptyState title={t.app.emptyLearning} body={t.app.emptyLearningBody} />
      ) : null}
      {notice ? <Notice>{notice}</Notice> : null}

      <section className="grid gap-4 md:grid-cols-3">
        <Stat label={t.app.vocabulary} value={String(vocab.length)} />
        <Stat label={t.app.progress} value={`${progress}%`} />
        <Stat label={t.app.goals} value={String(goals.filter((item) => !item.done).length)} />
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="panel p-5">
          <h2 className="font-medium">{t.app.vocabulary}</h2>
          <form className="mt-4 grid gap-3" onSubmit={(event) => void onSubmit(event)}>
            <Field label={t.app.word}>
              <Input value={word} onChange={(event) => setWord(event.target.value)} />
            </Field>
            <Field label={t.app.translation}>
              <Input value={translation} onChange={(event) => setTranslation(event.target.value)} />
            </Field>
            <Field label={t.app.example}>
              <Input value={example} onChange={(event) => setExample(event.target.value)} />
            </Field>
            <Button type="submit">{t.app.addWord}</Button>
          </form>
          <div className="mt-5 grid gap-3">
            {vocab.map((item) => (
              <div key={item.id} className="rounded-2xl border border-line p-4">
                <div className="flex items-start justify-between gap-3 max-md:flex-col">
                  <div className="max-md:min-w-0">
                    <p className="font-medium">{item.word}</p>
                    <p className="text-sm text-muted">{item.translation}</p>
                    <p className="mt-2 text-sm">{item.example}</p>
                  </div>
                  <div className="flex gap-2 max-md:flex-wrap">
                    <Button variant="ghost" onClick={() => void explain(item.word)}>
                      {t.app.explainWord}
                    </Button>
                    <Button variant="secondary" onClick={() => void reviewVocab(item.id)}>
                      {t.app.review}
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="grid gap-4">
          <div className="panel p-5">
            <h2 className="font-medium">{t.app.flashcards}</h2>
            {card ? (
              <button type="button" className="mt-4 w-full rounded-2xl border border-line p-6 text-left" onClick={() => setFlipped((value) => !value)}>
                <p className="display text-3xl">{flipped ? card.translation || card.example : card.word}</p>
                <p className="mt-2 text-sm text-muted">{t.app.flipCard}</p>
              </button>
            ) : (
              <p className="mt-3 text-sm text-muted">{t.app.emptyLearningBody}</p>
            )}
            <div className="mt-3 flex gap-2 max-md:flex-wrap">
              <Button variant="secondary" onClick={() => { setCardIndex((value) => value + 1); setFlipped(false); }}>
                {t.app.open}
              </Button>
              {card ? <Button onClick={() => void reviewVocab(card.id)}>{t.app.review}</Button> : null}
            </div>
          </div>
          <div className="panel grid gap-3 p-5">
            <h2 className="font-medium">{t.app.quizTitle}</h2>
            {quizWord ? (
              <>
                <p className="text-sm">{quizWord.word}</p>
                <Input value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder={t.app.translation} />
                <Button
                  onClick={() => {
                    const expected = (quizWord.translation || quizWord.word).trim().toLowerCase();
                    setQuizResult(answer.trim().toLowerCase() === expected ? t.app.saved : quizWord.translation || quizWord.example);
                    setQuizIndex((value) => value + 1);
                    setAnswer("");
                  }}
                >
                  {t.app.checkAnswer}
                </Button>
                {quizResult ? <Notice>{quizResult}</Notice> : null}
              </>
            ) : (
              <p className="text-sm text-muted">{t.app.emptyLearningBody}</p>
            )}
          </div>
          <div className="panel grid gap-3 p-5">
            <h2 className="font-medium">{t.app.speaking}</h2>
            <Button variant="secondary" onClick={() => void toggleRecord()}>
              {recording ? t.app.voiceStop : t.app.speakingPractice}
            </Button>
            {speakingClip ? (
              <div className="grid gap-2">
                <p className="text-sm text-muted">{t.voice.speakingReady}</p>
                <p className="text-xs text-muted">{t.voice.consent}</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => void transcribeSpeaking()} disabled={transcribing}>
                    {transcribing ? t.voice.transcribing : t.voice.transcribe}
                  </Button>
                  <Button variant="ghost" onClick={() => setSpeakingClip(null)} disabled={transcribing}>
                    {t.voice.discard}
                  </Button>
                </div>
              </div>
            ) : null}
            <Textarea value={speaking} onChange={(event) => setSpeaking(event.target.value)} />
            <Button onClick={() => void savePractice("speaking", "Speaking practice", speaking)}>{t.app.savePractice}</Button>
          </div>
          <div className="panel grid gap-3 p-5">
            <h2 className="font-medium">{t.app.writingPractice}</h2>
            <Textarea value={writing} onChange={(event) => setWriting(event.target.value)} />
            <Button onClick={() => void savePractice("writing", "Writing practice", writing)}>{t.app.savePractice}</Button>
          </div>
          <div className="panel grid gap-3 p-5">
            <h2 className="font-medium">{t.app.readingPractice}</h2>
            <Textarea value={reading} onChange={(event) => setReading(event.target.value)} />
            <Button onClick={() => void savePractice("reading", "Reading practice", reading)}>{t.app.savePractice}</Button>
          </div>
          <div className="panel p-5">
            <h2 className="font-medium">{t.app.goals}</h2>
            <form
              className="mt-3 flex gap-2 max-md:flex-col"
              onSubmit={(event) => {
                event.preventDefault();
                if (!goal.trim()) return;
                void createGoal(goal.trim()).then(() => setGoal(""));
              }}
            >
              <Input value={goal} onChange={(event) => setGoal(event.target.value)} placeholder={t.app.goalPlaceholder} />
              <Button type="submit">{t.app.addGoal}</Button>
            </form>
            <div className="mt-3 grid gap-3">
              {goals.map((item) => (
                <label key={item.id} className="flex items-center gap-3 text-sm">
                  <input type="checkbox" checked={item.done} onChange={() => void toggleGoal(item.id)} />
                  {item.title}
                </label>
              ))}
            </div>
          </div>
          <Notice>{due.length} · {t.app.review}</Notice>
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="panel p-5">
      <p className="text-sm text-muted">{label}</p>
      <p className="display mt-2 text-3xl">{value}</p>
    </div>
  );
}
