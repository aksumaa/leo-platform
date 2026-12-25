"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { HonestNote } from "@/components/landing/honest-note";
import { LandingImage } from "@/components/landing/landing-image";
import { useWide } from "@/components/landing/use-wide";
import { useApp } from "@/components/providers/app-provider";

export function BookStory() {
  const { t } = useApp();
  const reduce = useReducedMotion();
  const wide = useWide();
  const pin = Boolean(wide && !reduce);
  const sceneKey = pin ? "pin" : "flat";
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const coverRotate = useTransform(scrollYProgress, [0.08, 0.38], [pin ? 0 : -158, -158]);
  const bookScale = useTransform(scrollYProgress, [0, 0.45], [pin ? 0.92 : 1, 1]);
  const pageLift = useTransform(scrollYProgress, [0.32, 0.58], [pin ? 28 : 0, 0]);
  const pageOpacity = useTransform(scrollYProgress, [0.28, 0.5], [pin ? 0 : 1, 1]);
  const editorY = useTransform(scrollYProgress, [0.5, 0.76], [pin ? 42 : 0, 0]);
  const editorOpacity = useTransform(scrollYProgress, [0.5, 0.72], [pin ? 0 : 1, 1]);
  const aiY = useTransform(scrollYProgress, [0.62, 0.86], [pin ? 36 : 0, 0]);
  const aiOpacity = useTransform(scrollYProgress, [0.62, 0.84], [pin ? 0 : 1, 1]);
  const photoScale = useTransform(scrollYProgress, [0, 1], [1.08, pin ? 1 : 1.08]);
  const steps = [
    t.landing.bookStep1,
    t.landing.bookStep2,
    t.landing.bookStep3,
    t.landing.bookStep4,
    t.landing.bookStep5,
    t.landing.bookStep6,
    t.landing.bookStep7,
    t.landing.bookStep8,
    t.landing.bookStep9,
  ];
  const themes = [t.landing.bookTheme1, t.landing.bookTheme2, t.landing.bookTheme3, t.landing.bookTheme4, t.landing.bookTheme5];
  const laterSteps = new Set([2, 3, 4, 7, 9]);

  return (
    <>
    <section id="books" ref={ref} className={`landing-section relative ${pin ? "lg:h-[240vh]" : ""}`}>
      <div className="grid items-center gap-10 px-5 py-20 lg:sticky lg:top-0 lg:mx-auto lg:min-h-screen lg:max-w-6xl lg:grid-cols-[0.9fr_1.1fr] lg:py-16">
        <div>
          <p className="text-xs font-medium tracking-[0.18em] text-accent uppercase">{t.nav.books}</p>
          <h2 className="display mt-4 text-4xl text-navy md:text-6xl">{t.landing.bookStoryTitle}</h2>
          <p className="mt-5 max-w-lg text-lg leading-8 text-muted">{t.landing.bookStoryBody}</p>
          <p className="mt-4 max-w-lg text-sm leading-6 text-navy">{t.landing.bookVoice}</p>
          <HonestNote>{t.landing.bookHonest}</HonestNote>
        </div>
        <div key={sceneKey} className="relative min-h-[420px] pb-4 lg:min-h-[520px] lg:pb-0">
          <div className="absolute inset-0 overflow-hidden rounded-[36px] shadow-[var(--shadow)]">
            <motion.div className="absolute inset-0" style={{ scale: photoScale }}>
              <LandingImage src="/landing/reader-notes.jpg" alt="A reader taking notes beside a stack of books in a quiet study room" sizes="(max-width: 1024px) 100vw, 50vw" />
            </motion.div>
            <div className="absolute inset-0 bg-gradient-to-br from-[color-mix(in_srgb,var(--bg)_70%,transparent)] via-[color-mix(in_srgb,var(--bg)_25%,transparent)] to-[color-mix(in_srgb,var(--navy)_28%,transparent)]" />
          </div>

          <motion.div className="relative mx-auto mt-20 h-[340px] w-[min(100%,32rem)] [perspective:1800px]" style={{ scale: bookScale }}>
            <div className="preserve-3d absolute inset-x-2 inset-y-6 rounded-[10px] bg-[#efe6d4] shadow-[var(--shadow)]">
              <div className="absolute inset-y-0 left-1/2 w-px bg-[#d9cdb6]" />
              <div className="absolute inset-y-5 left-6 right-[52%] p-3">
                <p className="text-[11px] tracking-[0.16em] text-accent">{t.landing.bookChapter1}</p>
                <p className="mt-4 text-sm leading-6 text-navy">{t.landing.bookChapter1Body}</p>
                <div className="mt-6 h-px w-16 bg-[#d9cdb6]" />
                <p className="mt-4 text-xs leading-5 text-muted">{t.landing.bookChapter2Body}</p>
              </div>
              <motion.div className="absolute inset-y-5 left-[52%] right-6 p-3" style={{ opacity: pageOpacity, y: pageLift }}>
                <p className="text-[11px] tracking-[0.16em] text-accent">{t.landing.bookChapter2}</p>
                <p className="mt-4 text-xs leading-5 text-navy">{t.landing.bookChapter2Body}</p>
              </motion.div>
              <motion.div
                className="absolute -right-8 top-10 hidden h-28 w-24 rotate-6 rounded-sm bg-[#fbf7ef] p-3 shadow-[var(--shadow)] lg:block"
                style={{ opacity: pageOpacity, y: pageLift }}
              >
                <p className="text-[10px] tracking-[0.14em] text-accent">{t.landing.bookChapter2}</p>
                <p className="mt-2 text-[11px] leading-4 text-navy">{t.landing.bookChapter2Body}</p>
              </motion.div>
            </div>
            <motion.div
              className="absolute inset-x-2 inset-y-6 origin-left rounded-[10px] bg-[#1e1b4b] px-6 py-7 text-white shadow-[var(--shadow)]"
              style={{ rotateY: coverRotate, backfaceVisibility: "hidden", transformStyle: "preserve-3d" }}
            >
              <p className="text-xs tracking-[0.2em]">LEO</p>
              <p className="mt-20 text-4xl leading-tight">{t.landing.bookCover}</p>
              <p className="mt-6 text-xs tracking-[0.16em] text-white/70">{t.tagline}</p>
            </motion.div>
          </motion.div>

          <div className="relative z-10 mt-4 grid gap-3 lg:mt-0">
            <motion.div
              className="rounded-2xl border border-line bg-surface/92 p-4 shadow-[var(--shadow)] backdrop-blur lg:absolute lg:bottom-4 lg:right-3 lg:w-52"
              style={{ y: editorY, opacity: editorOpacity }}
            >
              <p className="text-xs text-muted">{t.landing.bookEditor}</p>
              <p className="mt-2 text-sm font-medium">{t.landing.bookEditor1}</p>
              <p className="text-sm font-medium">{t.landing.bookEditor2}</p>
              <p className="text-sm font-medium">{t.landing.bookEditor3}</p>
            </motion.div>
            <motion.div
              className="rounded-2xl border border-line bg-surface/92 p-4 shadow-[var(--shadow)] backdrop-blur lg:absolute lg:-left-1 lg:top-3 lg:w-52"
              style={{ y: aiY, opacity: aiOpacity }}
            >
              <p className="text-xs text-accent">{t.landing.bookAi}</p>
              <p className="mt-2 text-sm leading-6 text-navy">{t.landing.bookAiBody}</p>
              <p className="mt-2 text-xs text-muted">{t.landing.inDevelopment}</p>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
    <section className="mx-auto grid w-full max-w-6xl gap-6 px-5 pb-20 lg:grid-cols-[1.1fr_0.9fr]">
      <ol className="grid gap-2 text-sm text-muted">
        {steps.map((step, index) => (
          <li key={step} className="flex items-start justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
            <span>
              {index + 1}. {step}
            </span>
            {laterSteps.has(index + 1) ? <span className="shrink-0 text-xs text-accent">{t.landing.inDevelopment}</span> : null}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap content-start gap-2">
        {themes.map((theme) => (
          <span key={theme} className="rounded-full bg-accent-soft px-3 py-1 text-xs text-accent">
            {theme}
          </span>
        ))}
      </div>
    </section>
    </>
  );
}
