"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { HonestNote } from "@/components/landing/honest-note";
import { LandingImage } from "@/components/landing/landing-image";
import { useApp } from "@/components/providers/app-provider";

export function LearningStory() {
  const { t } = useApp();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 85%", "end 30%"] });
  const photoScale = useTransform(scrollYProgress, [0, 1], [reduce ? 1 : 1.12, 1]);
  const vocabY = useTransform(scrollYProgress, [0, 1], [reduce ? 0 : 28, 0]);

  const skills = [
    [t.landing.skillIelts, "72%"],
    [t.landing.skillVocab, "18 / 24"],
    [t.landing.skillReading, "4"],
    [t.landing.skillSpeaking, "2"],
    [t.landing.skillWriting, "1"],
  ] as const;
  const features = [
    t.landing.learningFeat1,
    t.landing.learningFeat2,
    t.landing.learningFeat3,
    t.landing.learningFeat4,
    t.landing.learningFeat5,
    t.landing.learningFeat6,
  ];

  return (
    <section id="learning" ref={ref} className="landing-section relative mx-auto grid w-full max-w-6xl gap-8 px-5 py-24 lg:grid-cols-2 lg:items-center">
      <div className="relative grid gap-4 sm:grid-cols-2">
        <figure className="relative h-64 overflow-hidden rounded-[28px] sm:col-span-2">
          <motion.div className="absolute inset-0" style={{ scale: photoScale }}>
            <LandingImage src="/landing/study-table.jpg" alt="A learner studying with a laptop, open books, and notes" sizes="(max-width: 1024px) 100vw, 46vw" />
          </motion.div>
        </figure>
        <figure className="relative h-44 overflow-hidden rounded-[28px]">
          <LandingImage src="/landing/study-notes.jpg" alt="A learner writing study notes beside a cup and notebook" sizes="240px" />
        </figure>
        <figure className="relative h-44 overflow-hidden rounded-[28px]">
          <LandingImage src="/landing/lesson-notes.jpg" alt="Hands writing lesson notes during an online study session" sizes="240px" />
        </figure>
        <motion.div
          className="absolute -right-2 top-8 hidden rounded-2xl border border-line bg-surface/92 px-3 py-2 text-sm text-ink shadow-[var(--shadow)] backdrop-blur md:block"
          style={{ y: vocabY }}
        >
          {t.landing.vocabOne}
        </motion.div>
        <motion.div
          className="absolute bottom-16 left-4 hidden rounded-2xl border border-line bg-surface/92 px-3 py-2 text-sm text-ink shadow-[var(--shadow)] backdrop-blur md:block"
          style={{ y: vocabY }}
        >
          {t.landing.vocabTwo}
        </motion.div>
        <motion.div
          className="absolute bottom-4 right-8 hidden rounded-2xl border border-white/80 bg-accent px-3 py-2 text-sm text-white shadow-[var(--shadow)] md:block"
          style={{ y: vocabY }}
        >
          {t.landing.vocabThree}
        </motion.div>
      </div>
      <div>
        <p className="text-xs font-medium tracking-[0.18em] text-accent uppercase">{t.landing.featureLearn}</p>
        <h2 className="display mt-4 text-4xl text-navy md:text-6xl">{t.landing.learningStoryTitle}</h2>
        <p className="mt-5 text-lg leading-8 text-muted">{t.landing.learningStoryBody}</p>
        <div className="mt-5 flex flex-wrap gap-2">
          {features.map((item, index) => (
            <span key={item} className="rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted">
              {item}
              {index === 5 ? ` · ${t.landing.inDevelopment}` : ""}
            </span>
          ))}
        </div>
        <div className="mt-8 grid gap-3">
          {skills.map(([label, value], index) => (
            <motion.div
              key={label}
              className="rounded-2xl border border-line bg-surface px-4 py-3"
              initial={false}
              animate={{ opacity: 1, x: 0 }}
            >
              <div className="flex items-center justify-between text-sm">
                <span>{label}</span>
                <span className="text-muted">{value}</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-accent-soft">
                <motion.div
                  className="h-full rounded-full bg-accent"
                  initial={{ width: reduce ? "70%" : "0%" }}
                  whileInView={{ width: `${58 + index * 7}%` }}
                  viewport={{ once: true, amount: 0.6 }}
                  transition={{ delay: reduce ? 0 : 0.2 + index * 0.08, duration: 0.7 }}
                />
              </div>
            </motion.div>
          ))}
        </div>
        <HonestNote>{t.landing.learningHonest}</HonestNote>
      </div>
    </section>
  );
}
