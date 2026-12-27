"use client";

import { motion, useInView } from "framer-motion";
import { AudioLines, FileText, Maximize2, Play, Sparkles, Tag, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Section, SectionIntro } from "@/components/landing/section";
import { useStill, useWide } from "@/components/landing/use-wide";
import { useApp } from "@/components/providers/app-provider";
import { fill, languageLabel } from "@/lib/voice";

type WindowId = "startup" | "thoughts" | "university" | "work";

const windows: { id: WindowId; color: string }[] = [
  { id: "startup", color: "#8a5a12" },
  { id: "thoughts", color: "#1e4d8c" },
  { id: "university", color: "#3f5c4a" },
  { id: "work", color: "#6d28d9" },
];

export function KeepShowcase() {
  const { t } = useApp();
  const k = t.landing.keep;
  const still = useStill();
  const mobile = useWide("(max-width: 767px)");
  const list = useRef<HTMLDivElement>(null);
  const seen = useInView(list, { once: true, amount: 0.15 });
  const [open, setOpen] = useState<WindowId | null>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const active = windows.find((item) => item.id === open);

  return (
    <Section id="keep" split={false}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionIntro title={k.title} body={k.body} />
        <span className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium text-muted">{k.example}</span>
      </div>
      <div
        ref={list}
        data-keep-list=""
        className="-mx-5 flex snap-x snap-mandatory scroll-px-5 gap-4 overflow-x-auto px-5 pt-2 pb-6 lg:mx-0 lg:grid lg:grid-cols-2 lg:gap-6 lg:overflow-visible lg:p-0"
      >
        {windows.map((item, index) => (
          <motion.div
            key={item.id}
            data-rise=""
            data-keep={item.id}
            data-light-rise=""
            className="relative w-[86%] max-w-md shrink-0 snap-start lg:w-auto lg:max-w-none"
            initial={{ opacity: 0, y: 32, rotate: index % 2 ? 2 : -2 }}
            animate={still || seen ? { opacity: 1, y: 0, rotate: 0 } : undefined}
            transition={{ duration: still ? 0 : mobile ? 0.25 : 0.65, delay: still || mobile ? 0 : index * 0.12, ease: [0.22, 1, 0.36, 1] }}
          >
            <AppWindow id={item.id} color={item.color} />
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={`${k.open}: ${k[item.id]}`}
              onClick={(event) => {
                opener.current = event.currentTarget;
                setOpen(item.id);
              }}
              className="absolute inset-0 cursor-zoom-in rounded-[22px] hover:ring-2 hover:ring-accent/50"
            >
              <span className="absolute top-3 right-3 grid size-7 place-items-center rounded-full bg-accent-soft text-accent">
                <Maximize2 size={13} aria-hidden="true" />
              </span>
            </button>
          </motion.div>
        ))}
      </div>
      {active ? (
        <Enlarged
          id={active.id}
          color={active.color}
          onClose={() => {
            setOpen(null);
            opener.current?.focus();
          }}
        />
      ) : null}
    </Section>
  );
}

function Enlarged({ id, color, onClose }: { id: WindowId; color: string; onClose: () => void }) {
  const { t } = useApp();
  const k = t.landing.keep;
  const still = useStill();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialog.current;
    if (node && !node.open) node.showModal();
    const previous = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = previous;
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label={k[id]}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
      className="mobile-dialog m-auto max-h-[92svh] w-[min(94vw,52rem)] overflow-visible bg-transparent p-0 text-ink backdrop:bg-[#12081f]/60 backdrop:backdrop-blur-sm"
    >
      <motion.div
        initial={still ? false : { opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
        data-light-rise=""
        className="mobile-dialog-body relative max-h-[92svh] overflow-y-auto rounded-[22px]"
      >
        <AppWindow id={id} color={color} large />
        <button
          type="button"
          autoFocus
          aria-label={k.close}
          onClick={() => dialog.current?.close()}
          className="absolute top-3 right-3 grid size-8 place-items-center rounded-full bg-accent-soft text-accent"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </motion.div>
    </dialog>
  );
}

function AppWindow({ id, color, large = false }: { id: WindowId; color: string; large?: boolean }) {
  const { t } = useApp();
  const k = t.landing.keep;
  const title = k[id];

  return (
    <article className="panel flex h-full flex-col overflow-hidden">
      <header className="flex items-center gap-2.5 border-b border-line bg-surface py-3 pr-14 pl-4">
        <span className="grid size-7 shrink-0 place-items-center rounded-xl text-xs text-white" style={{ background: color }} aria-hidden="true">
          {title.slice(0, 1)}
        </span>
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h3 className={`min-w-0 font-medium text-ink ${large ? "text-lg" : "truncate text-sm"}`}>{title}</h3>
          {large ? <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">{k.example}</span> : null}
        </div>
      </header>
      <div className={`flex-1 bg-bg ${large ? "p-4 sm:p-6" : "p-3 sm:p-4"}`}>
        {id === "startup" ? <StartupWindow large={large} /> : null}
        {id === "thoughts" ? <ThoughtsWindow large={large} /> : null}
        {id === "university" ? <UniversityWindow large={large} /> : null}
        {id === "work" ? <WorkWindow large={large} /> : null}
      </div>
    </article>
  );
}

function DemoNote({
  title,
  body,
  kind,
  meta,
  large,
  grow = false,
  children,
}: {
  grow?: boolean;
  title: string;
  body: string;
  kind: string;
  meta?: string;
  large: boolean;
  children?: ReactNode;
}) {
  return (
    <div className={`rounded-2xl border border-line bg-surface shadow-[var(--shadow-soft)] ${large ? "p-4" : "p-3"} ${grow ? "flex-1" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <p className={`min-w-0 font-medium text-ink ${large ? "text-base" : "text-sm"}`}>{title}</p>
        <span className="shrink-0 text-[11px] text-muted">{kind}</span>
      </div>
      <p className={`mt-1 text-muted ${large ? "text-sm leading-6" : "text-xs leading-5"}`}>{body}</p>
      {children}
      {meta ? <p className="mt-2 text-[11px] text-muted">{meta}</p> : null}
    </div>
  );
}

function TagChip({ label }: { label: string }) {
  return (
    <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent">
      <Tag size={10} aria-hidden="true" />
      {label}
    </span>
  );
}

function StartupWindow({ large }: { large: boolean }) {
  const { t } = useApp();
  const k = t.landing.keep;
  const ideas = [
    [k.idea1, k.idea1Body, k.statusNew],
    [k.idea2, k.idea2Body, k.statusTesting],
    [k.idea3, k.idea3Body, k.statusBuilding],
  ];
  return (
    <div className={`grid gap-2.5 ${large ? "sm:grid-cols-3" : ""}`}>
      {ideas.map(([title, body, status]) => (
        <DemoNote key={title} title={title} body={body} kind={t.types.idea} large={large}>
          <TagChip label={status} />
        </DemoNote>
      ))}
    </div>
  );
}

function ThoughtsWindow({ large }: { large: boolean }) {
  const { t, locale } = useApp();
  const k = t.landing.keep;
  const entries = [
    { date: k.date1, title: k.thought1, body: k.thought1Body, voice: true },
    { date: k.date2, title: k.thought2, body: k.thought2Body, voice: false },
    { date: k.date3, title: k.thought3, body: k.thought3Body, voice: false },
  ];
  return (
    <ol className="relative grid gap-2.5 border-l border-line pl-4">
      {entries.map((entry) => (
        <li key={entry.date} className="relative">
          <span className="absolute top-1 -left-[21.5px] size-2.5 rounded-full border-2 border-bg bg-accent" aria-hidden="true" />
          <p className="mb-1 text-[11px] font-medium text-muted">{entry.date}</p>
          <DemoNote title={entry.title} body={entry.body} kind={entry.voice ? t.types.voice : t.types.thought} large={large}>
            {entry.voice ? (
              <div className="mt-2 rounded-xl border border-line bg-bg px-2.5 py-2">
                <div className="flex items-center gap-2">
                  <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-accent-ink" aria-hidden="true">
                    <Play size={10} fill="currentColor" />
                  </span>
                  <span className="h-1 flex-1 overflow-hidden rounded-full bg-accent-soft" aria-hidden="true">
                    <span className="block h-full w-1/3 rounded-full bg-accent" />
                  </span>
                  <span className="text-[10px] text-muted">0:12</span>
                </div>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 text-[10px] text-muted">
                  <AudioLines size={11} className="text-accent" aria-hidden="true" />
                  {t.voice.savedAudio} · {fill(t.voice.detected, { language: languageLabel(locale, t) })}
                </p>
              </div>
            ) : null}
          </DemoNote>
        </li>
      ))}
    </ol>
  );
}

function UniversityWindow({ large }: { large: boolean }) {
  const { t } = useApp();
  const k = t.landing.keep;
  const lessons = [
    [k.subject1, k.lesson1, k.lesson1Body],
    [k.subject2, k.lesson2, k.lesson2Body],
  ];
  return (
    <div className="grid gap-2.5">
      <div className={`grid gap-2.5 ${large ? "sm:grid-cols-2" : "grid-cols-1 sm:grid-cols-2"}`}>
        {lessons.map(([subject, title, body]) => (
          <div key={subject} className="flex min-w-0 flex-col">
            <p className="mb-1 text-[11px] font-medium text-muted">{subject}</p>
            <DemoNote title={title} body={body} kind={large ? t.types.note : ""} large={large} grow />
          </div>
        ))}
      </div>
      <div className="grid gap-2 rounded-2xl border border-line bg-surface p-3">
        <p className="flex items-center gap-1.5 text-[11px] font-medium text-accent">
          <Sparkles size={12} aria-hidden="true" />
          {t.app.assistantTitle}
        </p>
        <p className={`max-w-[90%] justify-self-end rounded-2xl bg-accent-soft px-3 py-2 text-ink ${large ? "text-sm" : "text-xs"}`}>{k.question}</p>
        <p className={`max-w-[90%] justify-self-start rounded-2xl border border-line px-3 py-2 text-ink ${large ? "text-sm" : "text-xs"}`}>{k.answer}</p>
        <div className="max-w-[90%] justify-self-start rounded-2xl border border-line px-3 py-1.5">
          <p className="text-[10px] text-muted">{k.source}</p>
          <p className="text-xs font-medium text-ink">
            {k.lesson1} · {k.subject1}
          </p>
        </div>
      </div>
    </div>
  );
}

function WorkWindow({ large }: { large: boolean }) {
  const { t } = useApp();
  const k = t.landing.keep;
  return (
    <div className="grid gap-2.5">
      <DemoNote title={k.task1} body={k.task1Body} kind={t.types.note} meta={`${k.work} · ${k.date1}`} large={large} />
      <DemoNote title={k.task2} body={k.task2Body} kind={t.types.note} meta={`${k.work} · ${k.date2}`} large={large} />
      <DemoNote title={k.task3} body={k.task3Body} kind={t.types.document} large={large}>
        <div className="mt-2 flex items-center gap-2 rounded-xl border border-line bg-bg px-2.5 py-2">
          <FileText size={16} className="shrink-0 text-accent" aria-hidden="true" />
          <span className="min-w-0">
            <span className="block truncate text-xs font-medium text-ink">{k.file}</span>
            <span className="block text-[10px] text-muted">PDF · 240 KB</span>
          </span>
        </div>
      </DemoNote>
    </div>
  );
}
