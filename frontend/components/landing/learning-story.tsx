"use client";

import { motion } from "framer-motion";
import { LandingImage } from "@/components/landing/landing-image";
import { Rise, Section, SectionIntro, TiltCard } from "@/components/landing/section";
import { useApp } from "@/components/providers/app-provider";

export function LearningStory() {
  const { t } = useApp();
  const skills = [
    [t.landing.skillIelts, 0.72],
    [t.landing.skillVocab, 0.8],
    [t.landing.skillReading, 0.64],
    [t.landing.skillSpeaking, 0.58],
    [t.landing.skillWriting, 0.7],
  ] as const;

  return (
    <Section id="learning">
      <SectionIntro title={t.landing.learningStoryTitle} body={t.landing.learningStoryBody} className="lg:order-2" />
      <Rise delay={0.1} className="min-w-0 lg:order-1">
        <div className="relative overflow-hidden rounded-[28px] p-3 shadow-[var(--shadow)] sm:p-6">
          <LandingImage src="/landing/study-table.jpg" alt="" sizes="(max-width: 1024px) 100vw, 50vw" />
          <div className="absolute inset-0 bg-[#1e1b4b]/25" />
          <TiltCard className="relative mt-20 grid gap-3 rounded-[22px] border border-line bg-surface/95 p-4 sm:mt-28 sm:p-5">
            {skills.map(([label, value], index) => (
              <div key={label}>
                <div className="flex items-center justify-between text-sm text-ink">
                  <span>{label}</span>
                  <span className="text-muted">{Math.round(value * 100)}%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-accent-soft">
                  <div className="h-full" style={{ width: `${value * 100}%` }}>
                    <motion.div
                      data-rise=""
                      className="h-full origin-left rounded-full bg-accent"
                      initial={{ scaleX: 0 }}
                      whileInView={{ scaleX: 1 }}
                      viewport={{ once: true, amount: 0.6 }}
                      transition={{ delay: 0.15 + index * 0.07, duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </TiltCard>
        </div>
      </Rise>
    </Section>
  );
}
