"use client";

import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { useRef, useState } from "react";
import { HonestNote } from "@/components/landing/honest-note";
import { LandingImage } from "@/components/landing/landing-image";
import { useWide } from "@/components/landing/use-wide";
import { useApp } from "@/components/providers/app-provider";

export function AiStory() {
  const { t } = useApp();
  const reduce = useReducedMotion();
  const wide = useWide();
  const pin = Boolean(wide && !reduce);
  const ref = useRef<HTMLElement>(null);
  const [example, setExample] = useState<1 | 2>(1);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const photoY = useTransform(scrollYProgress, [0, 1], [0, pin ? -40 : 0]);
  const chatY = useTransform(scrollYProgress, [0, 1], [pin ? 28 : 0, 0]);
  const user = useTransform(scrollYProgress, [0.08, 0.22], [pin ? 0 : 1, 1]);
  const leo = useTransform(scrollYProgress, [0.22, 0.38], [pin ? 0 : 1, 1]);
  const sources = useTransform(scrollYProgress, [0.38, 0.56], [pin ? 0 : 1, 1]);
  const preview = useTransform(scrollYProgress, [0.56, 0.74], [pin ? 0 : 1, 1]);
  const cardX = useTransform(scrollYProgress, [0.3, 0.62], [pin ? 48 : 0, 0]);
  const caps = [t.landing.aiCap1, t.landing.aiCap2, t.landing.aiCap3, t.landing.aiCap4, t.landing.aiCap5, t.landing.aiCap6, t.landing.aiCap7, t.landing.aiCap8, t.landing.aiCap9];

  return (
    <section id="assistant" ref={ref} className={`landing-section relative bg-surface/55 ${pin ? "lg:h-[220vh]" : ""}`}>
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-24 lg:sticky lg:top-0 lg:min-h-screen lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:py-16">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-accent uppercase">{t.landing.featureAi}</p>
          <h2 className="display mt-4 text-4xl text-navy md:text-6xl">{t.landing.aiStoryTitle}</h2>
          <p className="mt-5 max-w-lg text-lg leading-8 text-muted">{t.landing.aiStoryBody}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {caps.map((item) => (
              <span key={item} className="rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted">
                {item}
              </span>
            ))}
          </div>
          <HonestNote>{t.landing.aiHonest}</HonestNote>
        </div>
        <div key={pin ? "pin" : "flat"} className="relative min-h-[540px] pb-8 lg:pb-12">
          <motion.div className="absolute inset-x-8 top-6 h-56 overflow-hidden rounded-[28px] shadow-[var(--shadow)] lg:h-64" style={{ y: photoY }}>
            <LandingImage src="/landing/thinking-laptop.jpg" alt="A person thinking while working at a laptop" sizes="(max-width: 1024px) 100vw, 46vw" />
            <div className="absolute inset-0 bg-[color-mix(in_srgb,var(--navy)_28%,transparent)]" />
          </motion.div>
          <motion.div
            className="relative mx-auto mt-28 w-[90%] rounded-[32px] border border-line bg-surface/94 p-5 shadow-[var(--shadow)] backdrop-blur-xl"
            style={{ y: chatY }}
          >
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">{t.nav.assistant}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className={`rounded-full px-3 py-1 text-xs ${example === 1 ? "bg-accent text-white" : "bg-accent-soft text-muted"}`}
                  onClick={() => setExample(1)}
                >
                  01
                </button>
                <button
                  type="button"
                  className={`rounded-full px-3 py-1 text-xs ${example === 2 ? "bg-accent text-white" : "bg-accent-soft text-muted"}`}
                  onClick={() => setExample(2)}
                >
                  02
                </button>
                <span className="rounded-full bg-accent-soft px-3 py-1 text-xs text-accent">{t.landing.aiPreviewNote}</span>
              </div>
            </div>
            <div className="grid gap-3">
              {example === 1 ? (
                <>
                  <ChatBubble role={t.landing.aiYou} text={t.landing.aiQuestion} mine opacity={user} />
                  <ChatBubble role={t.landing.aiLeo} text={t.landing.aiLooking} opacity={leo} />
                  <ChatBubble role={t.landing.aiSources} text={t.landing.aiSourceList} opacity={sources} />
                  <ChatBubble role={t.landing.aiPreview} text={t.landing.aiHonest} opacity={preview} />
                </>
              ) : (
                <>
                  <ChatBubble role={t.landing.aiYou} text={t.landing.aiQuestion2} mine opacity={user} />
                  <ChatBubble role={t.landing.aiLeo} text={t.landing.aiAnswer2} opacity={leo} />
                  <ChatBubble role={t.landing.aiPreview} text={t.landing.aiHonest} opacity={preview} />
                </>
              )}
            </div>
          </motion.div>
          <SourceCard className="left-2 top-8" x={cardX} opacity={sources} label={t.landing.aiSourceCard1} />
          <SourceCard className="right-2 top-8" x={cardX} opacity={leo} label={t.landing.aiSourceCard2} reverse />
          <SourceCard className="-right-2 bottom-0" x={cardX} opacity={preview} label={t.landing.aiSourceCard3} />
        </div>
      </div>
    </section>
  );
}

function ChatBubble({
  role,
  text,
  mine = false,
  opacity,
}: {
  role: string;
  text: string;
  mine?: boolean;
  opacity: MotionValue<number>;
}) {
  return (
    <motion.div
      className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm leading-6 ${mine ? "ml-auto bg-accent text-white" : "bg-bg text-ink"}`}
      style={{ opacity }}
    >
      <p className={`text-[11px] uppercase tracking-[0.14em] ${mine ? "text-white/70" : "text-muted"}`}>{role}</p>
      <p className="mt-1">{text}</p>
    </motion.div>
  );
}

function SourceCard({
  className,
  label,
  x,
  opacity,
  reverse = false,
}: {
  className: string;
  label: string;
  x: MotionValue<number>;
  opacity: MotionValue<number>;
  reverse?: boolean;
}) {
  const shift = useTransform(x, (value) => (reverse ? -value : value));
  return (
    <motion.div
      className={`absolute hidden rounded-2xl border border-line bg-surface/92 px-4 py-3 text-sm text-ink shadow-[var(--shadow)] backdrop-blur lg:block ${className}`}
      style={{ x: shift, opacity }}
    >
      {label}
    </motion.div>
  );
}
