"use client";

import { useInView } from "framer-motion";
import { RotateCcw, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Rise, Section, SectionIntro } from "@/components/landing/section";
import { useStill } from "@/components/landing/use-wide";
import { useApp } from "@/components/providers/app-provider";

export function AiStory() {
  const { t, locale } = useApp();
  const [run, setRun] = useState(0);

  return (
    <div className="bg-surface/55">
      <Section id="assistant">
        <SectionIntro title={t.landing.aiStoryTitle} body={t.landing.aiStoryBody} />
        <Rise delay={0.1} className="min-w-0">
          <div className="rounded-[28px] border border-line bg-surface p-4 shadow-[var(--shadow)] sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <p className="flex min-w-0 items-center gap-2 font-medium text-ink">
                <Sparkles size={16} className="shrink-0 text-accent" aria-hidden="true" />
                <span className="truncate">{t.nav.assistant}</span>
              </p>
              <span data-demo="" className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-accent uppercase">
                {t.landing.demo}
              </span>
            </div>
            <TypingDemo key={`${locale}-${run}`} />
            <button
              type="button"
              onClick={() => setRun((value) => value + 1)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-muted hover:text-ink"
            >
              <RotateCcw size={13} aria-hidden="true" />
              <span className="text-xs font-medium">{t.landing.aiReplay}</span>
            </button>
          </div>
        </Rise>
      </Section>
    </div>
  );
}

function TypingDemo() {
  const { t } = useApp();
  const still = useStill();
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const question = t.landing.aiQuestion;
  const answer = t.landing.aiAnswer;
  const pause = 12;
  const total = question.length + pause + answer.length;
  const [typed, setTyped] = useState(0);

  useEffect(() => {
    if (!inView || still) return;
    const timer = window.setInterval(() => {
      setTyped((value) => {
        if (value >= total) {
          window.clearInterval(timer);
          return value;
        }
        return value + 1;
      });
    }, 28);
    return () => window.clearInterval(timer);
  }, [inView, still, total]);

  const count = still ? total : typed;
  const answerCount = Math.max(0, count - question.length - pause);
  const done = count >= total;

  return (
    <div ref={ref} className="grid gap-3">
      <p className="sr-only">
        {t.landing.aiYou}: {question} {t.landing.aiLeo}: {answer}
      </p>
      <div aria-hidden="true" className="grid gap-3">
        <Bubble role={t.landing.aiYou} text={question} shown={Math.min(count, question.length)} mine />
        <div className="transition-opacity duration-300" style={{ opacity: answerCount > 0 ? 1 : 0 }}>
          <Bubble role={t.landing.aiLeo} text={answer} shown={answerCount} />
        </div>
        <p
          className="w-fit rounded-full bg-accent-soft px-3 py-1 text-xs text-accent transition-opacity duration-300"
          style={{ opacity: done ? 1 : 0 }}
        >
          {t.landing.aiSourceList}
        </p>
      </div>
    </div>
  );
}

function Bubble({ role, text, shown, mine = false }: { role: string; text: string; shown: number; mine?: boolean }) {
  const typing = shown > 0 && shown < text.length;
  return (
    <div className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-6 ${mine ? "ml-auto bg-accent text-accent-ink" : "bg-bg text-ink"}`}>
      <p className="text-[11px] tracking-[0.14em] uppercase opacity-70">{role}</p>
      <p className="mt-1 grid">
        <span className="invisible [grid-area:1/1]">{text}</span>
        <span data-typed="" className="[grid-area:1/1]">
          {text.slice(0, shown)}
          {typing ? <span className="ml-0.5 inline-block h-4 w-px translate-y-0.5 bg-current" /> : null}
        </span>
      </p>
    </div>
  );
}
