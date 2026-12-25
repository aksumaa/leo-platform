"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";

const tabs = ["Thoughts", "Libraries", "Learning", "Assistant", "Books", "Search"] as const;

export function HeroPreview() {
  const reduce = useReducedMotion();
  const [tab, setTab] = useState<(typeof tabs)[number]>("Thoughts");

  return (
    <motion.div
      className="relative min-w-0"
      initial={reduce ? false : { opacity: 0, y: 28, rotateX: 8 }}
      animate={reduce ? undefined : { opacity: 1, y: 0, rotateX: 0 }}
      transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
      style={{ perspective: 1200 }}
    >
      <div className="glow absolute -inset-8 rounded-[40px] bg-[radial-gradient(circle_at_center,color-mix(in srgb, var(--accent) 28%, transparent),transparent_62%)]" />
      <div className="relative overflow-hidden rounded-[28px] border border-line bg-white p-4 shadow-[var(--shadow)] md:p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="wordmark text-sm">LEO</p>
            <p className="text-xs text-muted">Personal workspace</p>
          </div>
          <div className="rounded-full bg-accent-soft px-3 py-1 text-xs text-accent">Live preview</div>
        </div>
        <div className="mb-4 flex flex-wrap gap-1.5">
          {tabs.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTab(item)}
              className={`shrink-0 rounded-full px-2.5 py-1.5 text-xs transition ${tab === item ? "bg-accent text-white" : "bg-accent-soft text-muted hover:brightness-95"}`}
            >
              {item}
            </button>
          ))}
        </div>
        <div className="grid gap-3">
          {tab === "Thoughts" ? (
            <>
              <PreviewRow title="A quieter way to study" meta="Thought · just now" />
              <PreviewRow title="Voice note from the morning walk" meta="Voice · 2h ago" />
              <PreviewRow title="Remember the library idea" meta="Idea · yesterday" />
            </>
          ) : null}
          {tab === "Libraries" ? (
            <div className="grid grid-cols-2 gap-3">
              <PreviewCard title="Personal Thoughts" meta="12 materials" />
              <PreviewCard title="IELTS" meta="8 materials" />
              <PreviewCard title="Book notes" meta="5 materials" />
              <PreviewCard title="Inbox" meta="3 materials" />
            </div>
          ) : null}
          {tab === "Learning" ? (
            <>
              <PreviewRow title="Vocabulary reviewed" meta="18 / 24 words" />
              <div className="h-2 overflow-hidden rounded-full bg-accent-soft">
                <div className="h-full w-3/4 rounded-full bg-accent" />
              </div>
              <PreviewRow title="Speaking goal" meta="Record one answer today" />
            </>
          ) : null}
          {tab === "Assistant" ? (
            <>
              <PreviewRow title="Ask about your notes" meta="AI stays honest until connected" />
              <PreviewRow title="Suggested prompt" meta="Summarize this week’s thoughts" />
            </>
          ) : null}
          {tab === "Books" ? (
            <>
              <PreviewRow title="Study journal" meta="Chapter 2 · 40% drafted" />
              <PreviewRow title="Attached thought" meta="A quieter way to study" />
            </>
          ) : null}
          {tab === "Search" ? (
            <>
              <div className="rounded-2xl border border-line bg-white/80 px-4 py-3 text-sm text-muted">Search thoughts, books, documents...</div>
              <PreviewRow title="Study journal" meta="Book" />
              <PreviewRow title="precise" meta="Vocabulary" />
            </>
          ) : null}
        </div>
      </div>
      <div className="float-slow absolute -left-5 -top-3 hidden rounded-2xl bg-white px-3 py-2 text-xs shadow-[var(--shadow)] md:block">
        Quick capture
      </div>
      <div className="float-slow absolute -right-3 -bottom-4 hidden rounded-2xl bg-white px-3 py-2 text-xs shadow-[var(--shadow)] md:block">
        Book Studio
      </div>
    </motion.div>
  );
}

function PreviewRow({ title, meta }: { title: string; meta: string }) {
  return (
    <div className="rounded-2xl border border-line bg-bg px-4 py-3">
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-1 text-xs text-muted">{meta}</p>
    </div>
  );
}

function PreviewCard({ title, meta }: { title: string; meta: string }) {
  return (
    <div className="rounded-2xl border border-line bg-bg p-4">
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-2 text-xs text-muted">{meta}</p>
    </div>
  );
}
