"use client";

import Link from "next/link";
import { motion, useScroll, useTransform } from "framer-motion";
import { BookOpen, Library, Lightbulb, Sparkles, Sprout } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { LandingImage } from "@/components/landing/landing-image";
import { Rise, TiltCard } from "@/components/landing/section";
import { useDesktopMotion } from "@/components/landing/use-wide";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";

export function CinematicHero() {
  const { t } = useApp();
  const desktop = useDesktopMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const stageY = useTransform(scrollYProgress, (p) => (desktop ? p * 40 : 0));
  const words = t.landing.heroTitle.split(" ");
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setRevealed(true), 1800);
    return () => window.clearTimeout(timer);
  }, []);

  const previews = [
    { icon: Lightbulb, title: t.landing.previewThought, body: t.landing.previewThoughtBody },
    { icon: Library, title: t.landing.previewLibrary, body: t.landing.previewLibraryBody },
    { icon: BookOpen, title: t.landing.previewBook, body: t.landing.previewBookBody },
    { icon: Sprout, title: t.landing.previewLearning, body: t.landing.previewLearningBody },
  ];

  return (
    <section id="top" ref={ref} className="relative isolate overflow-hidden pt-8 pb-10 md:pt-14 md:pb-12">
      <div className="glow pointer-events-none absolute top-10 -right-20 -z-10 h-72 w-72 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--accent)_28%,transparent),transparent_68%)]" />
      <div className="pointer-events-none absolute top-24 -left-24 -z-10 h-64 w-64 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--accent-soft)_90%,transparent),transparent_70%)]" />

      <div className="relative mx-auto grid w-full max-w-6xl grid-cols-1 px-5 items-center gap-10 lg:grid-cols-2 lg:gap-14">
        <div className="grid min-w-0 gap-5">
          <h1 className="display text-[2.25rem] leading-[1.08] text-navy sm:text-5xl lg:text-[3.6rem]">
            {words.map((word, index) => (
              <Fragment key={index}>
                <span className={revealed ? undefined : "hero-word"} style={revealed ? undefined : { animationDelay: `${0.05 + index * 0.07}s` }}>
                  {word}
                </span>{" "}
              </Fragment>
            ))}
          </h1>
          <Rise delay={0.35} className="grid gap-6">
            <p className="max-w-xl text-base leading-7 text-muted sm:text-lg sm:leading-8">{t.landing.heroBody}</p>
            <div className="flex flex-wrap gap-3">
              <Link href="/signup">
                <Button>{t.landing.primaryCta}</Button>
              </Link>
              <a href="#second-brain" className="inline-flex items-center justify-center rounded-full border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink">
                {t.landing.exploreCta}
              </a>
            </div>
          </Rise>
        </div>

        <Rise delay={0.15} className="min-w-0">
          <motion.div style={{ y: stageY }} className="relative overflow-hidden rounded-[28px] p-3 shadow-[var(--shadow)] sm:rounded-[36px] sm:p-6">
            <LandingImage src="/landing/journal-hands.jpg" alt="" priority sizes="(max-width: 1024px) 100vw, 46vw" />
            <div className="absolute inset-0 bg-gradient-to-tr from-[#1e1b4b]/55 via-[#1e1b4b]/15 to-transparent" />
            <div className="relative mt-16 overflow-hidden rounded-[22px] border border-line bg-surface/95 shadow-[var(--shadow)] sm:mt-24">
              <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                <p className="text-sm font-medium text-ink">{t.landing.previewWorkspace}</p>
                <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent">{t.landing.demo}</span>
              </div>
              <div className="grid grid-cols-2 gap-2.5 p-3 sm:gap-3 sm:p-4">
                {previews.map(({ icon: Icon, title, body }) => (
                  <TiltCard key={title} className="min-w-0 rounded-2xl border border-line bg-bg p-3 sm:p-4">
                    <Icon size={16} className="text-accent" aria-hidden="true" />
                    <p className="mt-2 text-[11px] text-muted sm:text-xs">{title}</p>
                    <p className="mt-1 text-xs leading-snug font-medium text-ink sm:text-sm">{body}</p>
                  </TiltCard>
                ))}
                <div className="col-span-2 flex items-center gap-2 rounded-2xl border border-line bg-bg px-3 py-2.5 text-xs text-muted sm:text-sm">
                  <Sparkles size={14} className="shrink-0 text-accent" aria-hidden="true" />
                  <span className="truncate">{t.landing.previewAsk}</span>
                </div>
              </div>
            </div>
          </motion.div>
        </Rise>
      </div>
    </section>
  );
}
