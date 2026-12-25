"use client";

import { Reveal } from "@/components/motion/reveal";
import { useApp } from "@/components/providers/app-provider";

export function PrivacyStory() {
  const { t } = useApp();
  const points = [t.landing.privacy1, t.landing.privacy2, t.landing.privacy3, t.landing.privacy4, t.landing.privacy5];

  return (
    <section id="privacy" className="landing-section mx-auto grid w-full max-w-6xl gap-8 px-5 py-20 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
      <Reveal>
        <p className="text-xs font-medium tracking-[0.18em] text-accent uppercase">{t.nav.about}</p>
        <h2 className="display mt-4 text-4xl text-navy md:text-6xl">{t.landing.privacyTitle}</h2>
        <p className="mt-5 text-lg leading-8 text-muted">{t.landing.privacyBody}</p>
      </Reveal>
      <div className="grid gap-3">
        {points.map((point, index) => (
          <Reveal key={point} delay={index * 0.05} className="rounded-2xl border border-line bg-surface px-5 py-4 text-sm leading-6">
            {point}
          </Reveal>
        ))}
      </div>
    </section>
  );
}
