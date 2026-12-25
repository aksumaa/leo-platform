"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { LandingImage } from "@/components/landing/landing-image";
import { StoryReveal } from "@/components/landing/story-reveal";
import { useWide } from "@/components/landing/use-wide";
import { useApp } from "@/components/providers/app-provider";

export function ThoughtsStory() {
  const { t } = useApp();
  const reduce = useReducedMotion();
  const wide = useWide();
  const pin = Boolean(wide && !reduce);
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const photoY = useTransform(scrollYProgress, [0, 1], [pin ? 36 : 0, pin ? -24 : 0]);
  const cardX = useTransform(scrollYProgress, [0.18, 0.52], [pin ? -48 : 0, 0]);
  const cardOpacity = useTransform(scrollYProgress, [0.12, 0.32], [pin ? 0 : 1, 1]);
  const collectionOpacity = useTransform(scrollYProgress, [0.42, 0.68], [pin ? 0 : 1, 1]);
  const collectionY = useTransform(scrollYProgress, [0.42, 0.7], [pin ? 28 : 0, 0]);

  const collection = [t.landing.thoughtsItem1, t.landing.thoughtsItem2, t.landing.thoughtsItem3];

  return (
    <section id="thoughts" ref={ref} className={`landing-section relative ${pin ? "lg:h-[190vh]" : ""}`}>
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-5 py-24 lg:sticky lg:top-0 lg:min-h-screen lg:grid-cols-[0.92fr_1.08fr] lg:items-center lg:py-16">
        <StoryReveal>
          <p data-story className="text-xs font-medium tracking-[0.18em] text-accent uppercase">
            {t.landing.thoughtsEyebrow}
          </p>
          <h2 data-story className="display mt-4 text-4xl text-navy md:text-6xl">
            {t.landing.thoughtsStoryTitle}
          </h2>
          <p data-story className="mt-5 max-w-lg text-lg leading-8 text-muted">
            {t.landing.thoughtsStoryBody}
          </p>
        </StoryReveal>
        <div className="relative min-h-[480px]">
          <motion.div className="absolute inset-0 overflow-hidden rounded-[32px] shadow-[var(--shadow)]" style={{ y: photoY }}>
            <LandingImage src="/landing/planner-write.jpg" alt="Hands writing a personal reflection in an open planner" sizes="(max-width: 1024px) 100vw, 52vw" />
            <div className="absolute inset-0 bg-gradient-to-t from-[color-mix(in_srgb,var(--navy)_45%,transparent)] via-transparent to-transparent" />
          </motion.div>
          <motion.article
            className="absolute left-5 top-8 w-[min(78%,18rem)] rounded-2xl border border-line bg-surface/95 p-4 text-ink shadow-[var(--shadow)]"
            style={{ x: cardX, opacity: cardOpacity }}
          >
            <p className="text-[11px] tracking-[0.14em] text-accent uppercase">{t.landing.thoughtsCapture}</p>
            <p className="mt-2 text-sm font-medium text-navy">{t.landing.thoughtsCaptureBody}</p>
          </motion.article>
          <motion.div
            className="absolute bottom-6 right-5 grid w-[min(82%,18rem)] gap-2"
            style={{ opacity: collectionOpacity, y: collectionY }}
          >
            {collection.map((item) => (
              <div key={item} className="rounded-2xl border border-line bg-surface/95 px-4 py-3 text-sm text-ink shadow-[var(--shadow-soft)]">
                {item}
              </div>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
