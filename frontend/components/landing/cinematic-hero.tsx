"use client";

import Link from "next/link";
import { motion, useMotionValue, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { useRef } from "react";
import { LandingImage } from "@/components/landing/landing-image";
import { useApp } from "@/components/providers/app-provider";
import { Button } from "@/components/ui/button";

export function CinematicHero() {
  const { t } = useApp();
  const reduce = useReducedMotion();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const copyY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -72]);
  const copyOpacity = useTransform(scrollYProgress, [0, 0.75], [1, reduce ? 1 : 0.12]);
  const stageScale = useTransform(scrollYProgress, [0, 1], [1, reduce ? 1 : 1.08]);
  const stageY = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 48]);
  const waveX = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -90]);
  const photoScale = useTransform(scrollYProgress, [0, 1], [1.04, reduce ? 1.04 : 1.16]);
  const floatA = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -36]);
  const floatB = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 28]);
  const floatC = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -18]);
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const rotateY = useSpring(useTransform(pointerX, [-0.5, 0.5], [12, -12]), { stiffness: 80, damping: 18 });
  const rotateX = useSpring(useTransform(pointerY, [-0.5, 0.5], [-9, 9]), { stiffness: 80, damping: 18 });
  const lines = [t.landing.heroLine1, t.landing.heroLine2, t.landing.heroLine3];

  return (
    <section
      id="top"
      ref={ref}
      className="relative isolate overflow-hidden px-5 pb-16 pt-8 md:pb-24 md:pt-12"
      onPointerMove={(event) => {
        if (reduce || event.pointerType !== "mouse") return;
        const rect = event.currentTarget.getBoundingClientRect();
        pointerX.set((event.clientX - rect.left) / rect.width - 0.5);
        pointerY.set((event.clientY - rect.top) / rect.height - 0.5);
      }}
      onPointerLeave={() => {
        pointerX.set(0);
        pointerY.set(0);
      }}
    >
      <motion.div style={{ x: waveX }} className="pointer-events-none absolute inset-x-0 bottom-0 h-48" aria-hidden="true">
        <svg className="wave" viewBox="0 0 1440 180" fill="none">
          <path d="M0 90C180 150 360 20 540 70C720 120 900 160 1080 110C1260 60 1350 40 1440 70V180H0V90Z" fill="color-mix(in srgb, var(--accent) 16%, transparent)" />
        </svg>
      </motion.div>
      <div className="glow pointer-events-none absolute right-[-8%] top-10 h-72 w-72 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--accent)_28%,transparent),transparent_68%)]" />
      <div className="pointer-events-none absolute left-[-10%] top-24 h-64 w-64 rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--accent-soft)_90%,transparent),transparent_70%)]" />

      <div className="relative mx-auto grid w-full max-w-6xl items-center gap-12 lg:grid-cols-[0.92fr_1.08fr]">
        <motion.div style={{ y: copyY, opacity: copyOpacity }} className="grid min-w-0 gap-6">
          <motion.p
            initial={reduce ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="w-fit rounded-full border border-line bg-surface/80 px-3 py-1 text-xs font-medium tracking-[0.16em] text-accent uppercase"
          >
            {t.landing.heroBadge}
          </motion.p>
          <h1 className="display text-[2.6rem] leading-[0.94] text-navy sm:text-6xl md:text-[4.4rem]">
            {lines.map((line, index) => (
              <motion.span
                key={line}
                className="block"
                initial={reduce ? false : { opacity: 0, y: 28 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.7, delay: 0.12 + index * 0.12, ease: [0.22, 1, 0.36, 1] }}
              >
                {line}
              </motion.span>
            ))}
          </h1>
          <motion.p
            initial={reduce ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5, duration: 0.6 }}
            className="max-w-xl text-base leading-7 text-muted sm:text-lg sm:leading-8"
          >
            {t.landing.heroBody}
          </motion.p>
          <motion.p
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.58 }}
            className="max-w-xl text-sm leading-6 text-navy"
          >
            {t.landing.heroSupport}
          </motion.p>
          <motion.div
            initial={reduce ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.62 }}
            className="flex flex-wrap gap-3"
          >
            <Link href="/signup">
              <Button>{t.landing.primaryCta}</Button>
            </Link>
            <a href="#second-brain" className="inline-flex items-center justify-center rounded-full border border-line bg-surface px-4 py-2.5 text-sm font-medium text-ink">
              {t.landing.exploreCta}
            </a>
          </motion.div>
        </motion.div>

        <motion.div style={{ scale: stageScale, y: stageY }} className="relative min-h-[520px] min-w-0 lg:min-h-[620px]">
          <div className="absolute inset-3 overflow-hidden rounded-[36px] shadow-[var(--shadow)]">
            <motion.div className="absolute inset-0" style={{ scale: photoScale }}>
              <LandingImage src="/landing/journal-hands.jpg" alt="Hands writing a personal note in an open journal beside books and a laptop" priority sizes="(max-width: 1024px) 100vw, 46vw" />
            </motion.div>
            <div className="absolute inset-0 bg-gradient-to-tr from-[color-mix(in_srgb,var(--navy)_40%,transparent)] via-transparent to-white/15" />
          </div>

          <motion.div
            className="absolute left-8 top-16 hidden h-[78%] w-[78%] rounded-[28px] border border-line bg-surface/30 shadow-[var(--shadow)] backdrop-blur-md lg:block"
            style={{ rotate: -8 }}
            aria-hidden="true"
          />

          <motion.div
            className="relative mx-auto mt-12 w-[92%] lg:mt-16"
            style={reduce ? undefined : { rotateX, rotateY, transformPerspective: 1400 }}
            initial={reduce ? false : { opacity: 0, y: 48, rotateX: 14 }}
            animate={{ opacity: 1, y: 0, rotateX: 0 }}
            transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="overflow-hidden rounded-[28px] border border-line bg-surface/92 shadow-[var(--shadow)] backdrop-blur-xl">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <div>
                  <p className="wordmark text-sm">LEO</p>
                  <p className="text-xs text-muted">{t.landing.previewWorkspace}</p>
                </div>
                <span className="rounded-full bg-accent-soft px-3 py-1 text-xs text-accent">{t.landing.previewLive}</span>
              </div>
              <div className="grid gap-3 p-4 sm:grid-cols-[0.7fr_1.3fr]">
                <div className="hidden rounded-2xl bg-accent-soft p-3 sm:block">
                  <p className="text-[11px] tracking-[0.14em] text-muted uppercase">{t.nav.knowledge}</p>
                  <p className="mt-3 rounded-xl bg-surface px-3 py-2 text-sm">{t.landing.previewThoughtBody}</p>
                  <p className="mt-2 rounded-xl px-3 py-2 text-sm text-muted">{t.landing.previewMemoryBody}</p>
                  <p className="mt-2 rounded-xl px-3 py-2 text-sm text-muted">{t.landing.previewVoiceBody}</p>
                  <p className="mt-2 rounded-xl px-3 py-2 text-sm text-muted">{t.landing.brainDocumentBody}</p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <PreviewCard title={t.landing.previewThought} body={t.landing.previewThoughtBody} />
                  <PreviewCard title={t.landing.previewMemory} body={t.landing.previewMemoryBody} />
                  <PreviewCard title={t.landing.previewLibrary} body={t.landing.previewLibraryBody} />
                  <PreviewCard title={t.landing.previewBook} body={t.landing.previewBookBody} />
                  <div className="rounded-2xl bg-bg p-4 sm:col-span-2">
                    <p className="text-xs text-muted">{t.landing.previewLearning}</p>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-accent-soft">
                      <div className="h-full w-3/4 rounded-full bg-accent" />
                    </div>
                    <p className="mt-2 text-sm">{t.landing.previewLearningBody}</p>
                  </div>
                </div>
              </div>
              <div className="mx-4 mb-4 rounded-2xl border border-line bg-bg px-4 py-3 text-sm text-muted">
                {t.landing.previewAsk}
              </div>
            </div>
          </motion.div>

          <FloatCard className="left-0 top-6" y={floatA} delay={0.2} label={t.landing.previewVoice} detail={t.landing.previewVoiceBody} />
          <FloatCard className="-right-3 bottom-20" y={floatB} delay={0.45} label={t.landing.previewLibrary} detail={t.landing.libraryThoughts} />
          <FloatCard className="bottom-4 left-8" y={floatC} delay={0.7} label={t.landing.previewAi} detail={t.landing.previewAiBody} />
        </motion.div>
      </div>
    </section>
  );
}

function PreviewCard({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-2xl border border-line bg-bg p-4">
      <p className="text-xs text-muted">{title}</p>
      <p className="mt-2 text-sm font-medium">{body}</p>
    </div>
  );
}

function FloatCard({
  className,
  label,
  detail,
  delay,
  y,
}: {
  className: string;
  label: string;
  detail: string;
  delay: number;
  y: ReturnType<typeof useTransform<number, number>>;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={`absolute hidden rounded-2xl border border-line bg-surface/92 px-3 py-2 shadow-[var(--shadow)] backdrop-blur md:block ${className}`}
      style={{ y }}
      initial={reduce ? false : { opacity: 0, y: 16 }}
      animate={reduce ? undefined : { opacity: 1 }}
      transition={{ opacity: { delay, duration: 0.5 } }}
    >
      <motion.div
        animate={reduce ? undefined : { y: [0, -8, 0] }}
        transition={{ delay, duration: 6, repeat: Infinity, ease: "easeInOut" }}
      >
        <p className="text-xs text-muted">{label}</p>
        <p className="text-sm font-medium">{detail}</p>
      </motion.div>
    </motion.div>
  );
}
