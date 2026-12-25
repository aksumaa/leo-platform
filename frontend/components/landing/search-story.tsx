"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { HonestNote } from "@/components/landing/honest-note";
import { LandingImage } from "@/components/landing/landing-image";
import { useApp } from "@/components/providers/app-provider";

export function SearchStory() {
  const { t } = useApp();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 80%", "end 35%"] });
  const queryWidth = useTransform(scrollYProgress, [0.1, 0.4], [reduce ? "100%" : "42%", "100%"]);
  const results = [t.landing.searchResult1, t.landing.searchResult2, t.landing.searchResult3];

  return (
    <section id="search" ref={ref} className="landing-section relative mx-auto grid w-full max-w-6xl gap-10 px-5 py-24 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
      <div>
        <p className="text-xs font-medium tracking-[0.18em] text-accent uppercase">{t.nav.search}</p>
        <h2 className="display mt-4 text-4xl text-navy md:text-5xl">{t.landing.searchStoryTitle}</h2>
        <p className="mt-5 text-lg leading-8 text-muted">{t.landing.searchStoryBody}</p>
        <HonestNote>{t.landing.searchHonest}</HonestNote>
      </div>
      <div className="relative min-h-[380px] overflow-hidden rounded-[32px] border border-line bg-surface p-5 shadow-[var(--shadow)]">
        <div className="absolute inset-0 opacity-20">
          <LandingImage src="/landing/reader-notes.jpg" alt="A reader reviewing notes beside a stack of books" sizes="(max-width: 1024px) 100vw, 50vw" />
        </div>
        <div className="relative grid gap-4">
          <div className="rounded-full border border-line bg-surface/90 px-4 py-3">
            <motion.p className="overflow-hidden whitespace-nowrap text-sm text-navy" style={{ width: queryWidth }}>
              {t.landing.searchQuery}
            </motion.p>
          </div>
          <div className="grid gap-3">
            {results.map((result, index) => (
              <motion.div
                key={result}
                className="rounded-2xl border border-line bg-surface px-4 py-3 shadow-[var(--shadow-soft)]"
                initial={reduce ? false : { opacity: 0, y: 10 }}
                whileInView={reduce ? undefined : { opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ delay: index * 0.08 }}
              >
                <p className="text-sm font-medium">{result}</p>
                <p className="mt-1 text-xs text-muted">{index === 0 ? t.nav.knowledge : index === 1 ? t.nav.books : t.landing.skillWriting}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
