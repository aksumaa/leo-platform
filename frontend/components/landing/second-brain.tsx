"use client";

import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "framer-motion";
import { useRef } from "react";
import { HonestNote } from "@/components/landing/honest-note";
import { LandingImage } from "@/components/landing/landing-image";
import { useWide } from "@/components/landing/use-wide";
import { useApp } from "@/components/providers/app-provider";

const cards = [
  { key: "thought", start: { x: -18, y: -8, r: -10 }, end: { x: 0, y: 0, r: 0 } },
  { key: "document", start: { x: 22, y: -16, r: 8 }, end: { x: 0, y: 0, r: 0 } },
  { key: "photo", start: { x: -24, y: 18, r: 7 }, end: { x: 0, y: 0, r: 0 } },
  { key: "voice", start: { x: 16, y: 22, r: -6 }, end: { x: 0, y: 0, r: 0 } },
] as const;

export function SecondBrain() {
  const { t } = useApp();
  const reduce = useReducedMotion();
  const wide = useWide();
  const pin = Boolean(wide && !reduce);
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const photoScale = useTransform(scrollYProgress, [0, 1], [1.12, pin ? 1 : 1.12]);
  const organize = useTransform(scrollYProgress, [0.12, 0.62], [0, pin ? 1 : 1]);
  const systemOpacity = useTransform(scrollYProgress, [0.55, 0.82], [pin ? 0 : 1, 1]);
  const line = useTransform(scrollYProgress, [0.28, 0.7], [pin ? 0 : 1, 1]);

  const labels = {
    thought: [t.landing.brainThought, t.landing.brainThoughtBody],
    document: [t.landing.brainDocument, t.landing.brainDocumentBody],
    photo: [t.landing.brainPhoto, t.landing.brainPhotoBody],
    voice: [t.landing.brainVoice, t.landing.brainVoiceBody],
  };
  const saves = [t.landing.captureItem1, t.landing.captureItem2, t.landing.captureItem3, t.landing.captureItem4, t.landing.captureItem5, t.landing.captureItem6];
  const methods = [t.landing.captureMethodText, t.landing.captureMethodVoice, t.landing.captureMethodImage, t.landing.captureMethodDocument, t.landing.captureMethodLink];
  const steps = [t.landing.captureFlow1, t.landing.captureFlow2, t.landing.captureFlow3, t.landing.captureFlow4, t.landing.captureFlow5];

  return (
    <section id="second-brain" ref={ref} className={`landing-section relative ${pin ? "lg:h-[210vh]" : ""}`}>
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-24 lg:sticky lg:top-0 lg:min-h-screen lg:grid-cols-[0.92fr_1.08fr] lg:items-center lg:py-16">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-accent uppercase">{t.landing.featureCapture}</p>
          <h2 className="display mt-4 text-4xl text-navy md:text-6xl">{t.landing.secondBrainTitle}</h2>
          <p className="mt-5 max-w-lg text-lg leading-8 text-muted">{t.landing.secondBrainBody}</p>
          <p className="mt-6 text-sm font-medium text-navy">{t.landing.captureSaveTitle}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {saves.map((item) => (
              <span key={item} className="rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted">
                {item}
              </span>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {methods.map((item) => (
              <span key={item} className="rounded-full bg-accent-soft px-3 py-1 text-xs text-accent">
                {item}
              </span>
            ))}
          </div>
          <ol className="mt-5 grid gap-1.5 text-sm text-muted">
            {steps.map((step, index) => (
              <li key={step} className="flex items-center justify-between gap-3">
                <span>
                  {index + 1}. {step}
                </span>
                {index === 1 || index === 2 ? <span className="text-xs text-accent">{t.landing.inDevelopment}</span> : null}
              </li>
            ))}
          </ol>
          <HonestNote>{t.landing.captureHonest}</HonestNote>
        </div>
        <div key={pin ? "pin" : "flat"} className="relative min-h-[500px] overflow-hidden rounded-[32px] bg-surface shadow-[var(--shadow)]">
          <motion.div className="absolute inset-0" style={{ scale: photoScale }}>
            <LandingImage src="/landing/library-study.jpg" alt="Students studying together beside library shelves" sizes="(max-width: 1024px) 100vw, 52vw" />
          </motion.div>
          <div className="absolute inset-0 bg-[color-mix(in_srgb,var(--bg)_18%,transparent)]" />
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <motion.path
              d="M28 24 H72 M28 70 H72 M28 24 V70 M72 24 V70"
              fill="none"
              stroke="var(--accent)"
              strokeWidth="0.4"
              style={{ pathLength: line, opacity: 0.7 }}
            />
          </svg>
          <div className="absolute inset-5 grid grid-cols-2 content-between gap-4">
            {cards.map((card) => (
              <BrainCard
                key={card.key}
                meta={labels[card.key][0]}
                title={labels[card.key][1]}
                start={card.start}
                progress={organize}
                pin={pin}
              />
            ))}
          </div>
          <motion.div
            className="absolute left-1/2 top-1/2 w-[min(78%,18rem)] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-line bg-surface/95 px-4 py-3 text-center text-ink shadow-[var(--shadow)] backdrop-blur"
            style={{ opacity: systemOpacity }}
          >
            <p className="text-[11px] tracking-[0.16em] text-accent uppercase">{t.landing.brainSystem}</p>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

function BrainCard({
  meta,
  title,
  start,
  progress,
  pin,
}: {
  meta: string;
  title: string;
  start: { x: number; y: number; r: number };
  progress: MotionValue<number>;
  pin: boolean;
}) {
  const x = useTransform(progress, [0, 1], [pin ? start.x : 0, 0]);
  const y = useTransform(progress, [0, 1], [pin ? start.y : 0, 0]);
  const rotate = useTransform(progress, [0, 1], [pin ? start.r : 0, 0]);

  return (
    <motion.article
      className="w-full max-w-44 justify-self-center rounded-2xl border border-line bg-surface/95 p-3 text-ink shadow-[var(--shadow)] backdrop-blur"
      style={{ x, y, rotate, opacity: 1 }}
      initial={false}
      animate={{ opacity: 1 }}
    >
      <p className="text-[11px] tracking-[0.14em] text-accent uppercase">{meta}</p>
      <p className="mt-1 text-sm font-medium">{title}</p>
    </motion.article>
  );
}
