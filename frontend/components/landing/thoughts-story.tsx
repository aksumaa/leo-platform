"use client";

import { Check } from "lucide-react";
import { LandingImage } from "@/components/landing/landing-image";
import { Rise, Section, SectionIntro, TiltCard } from "@/components/landing/section";
import { useApp } from "@/components/providers/app-provider";

export function ThoughtsStory() {
  const { t } = useApp();
  const items = [t.landing.thoughtsItem1, t.landing.thoughtsItem2];

  return (
    <Section id="thoughts">
      <SectionIntro title={t.landing.thoughtsStoryTitle} body={t.landing.thoughtsStoryBody} className="lg:order-2" />
      <Rise delay={0.1} className="min-w-0 lg:order-1">
        <div className="relative flex min-h-[340px] flex-col justify-between gap-16 overflow-hidden rounded-[28px] p-4 shadow-[var(--shadow)] sm:min-h-[400px] sm:p-6">
          <LandingImage src="/landing/planner-write.jpg" alt="" sizes="(max-width: 1024px) 100vw, 50vw" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1e1b4b]/45 via-transparent to-transparent" />
          <TiltCard className="relative w-[min(85%,18rem)] rounded-2xl border border-line bg-surface/95 p-4 text-ink shadow-[var(--shadow)]">
            <p className="text-[11px] font-semibold tracking-[0.14em] text-accent uppercase">{t.landing.thoughtsCapture}</p>
            <p className="mt-1.5 text-sm font-medium">{t.landing.thoughtsCaptureBody}</p>
          </TiltCard>
          <div className="relative grid w-[min(85%,17rem)] gap-2 self-end">
            {items.map((item) => (
              <TiltCard key={item} className="flex items-center gap-2 rounded-2xl border border-line bg-surface/95 px-4 py-3 text-sm text-ink shadow-[var(--shadow-soft)]">
                <Check size={14} className="shrink-0 text-accent" aria-hidden="true" />
                {item}
              </TiltCard>
            ))}
          </div>
        </div>
      </Rise>
    </Section>
  );
}
