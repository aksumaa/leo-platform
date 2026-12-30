"use client";

import { animate, motion, useInView, useMotionValue, useTransform } from "framer-motion";
import { BookOpen } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Rise, Section, SectionIntro } from "@/components/landing/section";
import { useStill, useWide } from "@/components/landing/use-wide";
import { useApp } from "@/components/providers/app-provider";

export function BookStory() {
  const { t } = useApp();
  const still = useStill();
  const mobile = useWide("(max-width: 767px)");
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const [flipped, setFlipped] = useState(false);
  const turn = useMotionValue(0);
  const rotateY = useTransform(turn, [0, 1], [0, -180]);
  const shade = useTransform(turn, [0, 0.5, 1], [0, 0.35, 0]);

  const flipTo = useCallback(
    (next: boolean) => {
      setFlipped(next);
      if (still) turn.set(next ? 1 : 0);
      else animate(turn, next ? 1 : 0, { duration: mobile ? 0.6 : 1.1, ease: [0.45, 0.05, 0.25, 1] });
    },
    [still, turn, mobile],
  );

  useEffect(() => {
    if (!inView || still) return;
    const timer = window.setTimeout(() => flipTo(true), 400);
    return () => window.clearTimeout(timer);
  }, [inView, still, flipTo]);

  const chapters = [
    [t.landing.bookChapter1, t.landing.bookChapter1Body],
    [t.landing.bookChapter2, t.landing.bookChapter2Body],
    [t.landing.bookChapter3, t.landing.bookChapter3Body],
    [t.landing.bookChapter4, t.landing.bookChapter4Body],
  ] as const;

  return (
    <Section id="books">
      <SectionIntro title={t.landing.bookStoryTitle} body={t.landing.bookStoryBody} />
      <Rise delay={0.1} className="min-w-0">
        <div className="rounded-[28px] bg-accent-soft px-3 py-6 sm:px-8 sm:py-10">
          <p className="mb-4 text-center text-xs font-semibold tracking-[0.16em] text-accent uppercase">{t.landing.bookCover}</p>
          <div ref={ref} className="mx-auto w-full max-w-md rounded-xl bg-[#3b1a78] p-1.5 shadow-[var(--shadow)] sm:p-2">
            <div className="relative aspect-[4/3] [perspective:1400px]">
              <div className="absolute inset-y-0 left-0 w-1/2 overflow-hidden rounded-l-lg">
                <Page chapter={chapters[0]} />
              </div>
              <div className="absolute inset-y-0 right-0 w-1/2 overflow-hidden rounded-r-lg">
                <Page chapter={chapters[3]} />
              </div>
              <div className="pointer-events-none absolute inset-y-0 left-1/2 w-6 -translate-x-1/2 bg-gradient-to-r from-transparent via-[#3b1a78]/15 to-transparent" />
              <motion.div
                data-flip=""
                className="preserve-3d absolute inset-y-0 left-1/2 w-1/2 origin-left"
                style={{ rotateY, z: 1 }}
              >
                <div className="flip-face absolute inset-0 overflow-hidden rounded-r-lg">
                  <Page chapter={chapters[1]} />
                  <motion.div className="absolute inset-0 bg-[#3b1a78]" style={{ opacity: shade }} />
                </div>
                <div className="flip-face absolute inset-0 overflow-hidden rounded-l-lg [transform:rotateY(180deg)]">
                  <Page chapter={chapters[2]} />
                  <motion.div className="absolute inset-0 bg-[#3b1a78]" style={{ opacity: shade }} />
                </div>
              </motion.div>
            </div>
          </div>
          <div className="mt-5 flex justify-center">
            <button
              type="button"
              aria-pressed={flipped}
              onClick={() => flipTo(!flipped)}
              className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 text-ink"
            >
              <BookOpen size={14} aria-hidden="true" />
              <span className="text-sm font-medium">{t.landing.bookFlip}</span>
            </button>
          </div>
        </div>
      </Rise>
    </Section>
  );
}

function Page({ chapter }: { chapter: readonly [string, string] }) {
  return (
    <div className="h-full w-full bg-[#fbf7ef] p-3 sm:p-5">
      <p className="text-[10px] font-semibold tracking-[0.14em] text-[#6d28d9] uppercase sm:text-xs">{chapter[0]}</p>
      <p className="mt-2 text-xs leading-5 text-[#1e1b4b] sm:mt-3 sm:text-sm sm:leading-6">{chapter[1]}</p>
      <div className="mt-4 grid gap-2" aria-hidden="true">
        <span className="h-1 rounded-full bg-[#e6dcc8]" />
        <span className="h-1 w-4/5 rounded-full bg-[#e6dcc8]" />
        <span className="h-1 w-3/5 rounded-full bg-[#e6dcc8]" />
      </div>
    </div>
  );
}
