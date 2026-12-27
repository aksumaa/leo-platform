"use client";

import { KeyRound, Lock, Share2 } from "lucide-react";
import { Rise, Section, SectionIntro, TiltCard } from "@/components/landing/section";
import { useApp } from "@/components/providers/app-provider";

export function PrivacyStory() {
  const { t } = useApp();
  const points = [
    { icon: Lock, text: t.landing.privacy1 },
    { icon: KeyRound, text: t.landing.privacy2 },
    { icon: Share2, text: t.landing.privacy3 },
  ];

  return (
    <Section id="privacy">
      <SectionIntro title={t.landing.privacyTitle} body={t.landing.privacyBody} />
      <div className="grid gap-3">
        {points.map(({ icon: Icon, text }, index) => (
          <Rise key={text} delay={index * 0.06}>
            <TiltCard className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-5 py-4 text-sm leading-6 text-ink">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
                <Icon size={16} aria-hidden="true" />
              </span>
              {text}
            </TiltCard>
          </Rise>
        ))}
      </div>
    </Section>
  );
}
